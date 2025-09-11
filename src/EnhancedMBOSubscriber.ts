/**
 * @file EnhancedMBOSubscriber.ts
 * @brief TypeScript enhanced test subscriber with full type safety for MBO and MBP messages
 * @author Hoang Nguyen & Tan A. Pham
 * @created 2025-09-08
 */

import * as zmq from 'zeromq';
import * as fs from 'fs';
import * as process from 'process';
import {FlatBufferParser} from './parsers/flatbuffer-parser';
import {
    SubscriberConfig,
    MessageStats,
    ParsedMessage,
    Envelope,
    isOrderBookSnapshot,
    isMBOSnapshot,
    isMBPSnapshot,
    isDeltaBatch,
    getSideName,
    getKindName
} from './types/mbo-types';

export class EnhancedMBOSubscriber {
    private readonly endpoint: string;
    private readonly topics: string[];
    private readonly logFile: string;
    private readonly rawDataFile: string;
    private readonly jsonLogFile: string;
    private readonly verbose: boolean;
    private readonly statsInterval: number;

    private socket: zmq.Subscriber | null = null;
    private messageCount: number = 0;
    private messageStats: MessageStats = {
        total: 0,
        by_type: {},
        by_topic: {},
        errors: 0
    };
    private readonly startTime: number = Date.now();
    private statsTimer: NodeJS.Timeout | null = null;

    constructor(config: SubscriberConfig = {}) {
        this.endpoint = config.endpoint || 'tcp://127.0.0.1:6677';
        this.topics = config.topics || ['mbo_snapshot', 'mbo_delta'];
        this.logFile = config.logFile || 'mbo_enhanced_output.jsonl';
        this.rawDataFile = config.rawDataFile || 'mbo_mbp_raw_data.bin';
        this.jsonLogFile = config.jsonLogFile || 'parsed_data.jsonl';
        this.verbose = config.verbose || false;
        this.statsInterval = config.statsInterval || 30000; // 30 seconds
    }

    public async start(): Promise<void> {
        console.log('🚀 Enhanced MBO Test Subscriber Starting...');
        console.log(`📡 Endpoint: ${this.endpoint}`);
        console.log(`📋 Topics: ${this.topics.join(', ')}`);
        console.log(`📝 Log file: ${this.logFile}`);
        console.log(`📦 Raw data file: ${this.rawDataFile}`);
        console.log(`📋 JSON log file: ${this.jsonLogFile}`);
        console.log('');

        try {
            // Create ZMQ SUB socket
            this.socket = new zmq.Subscriber();

            // Subscribe to topics
            this.topics.forEach(topic => {
                this.socket!.subscribe(topic);
                console.log(`✅ Subscribed to: ${topic}`);
            });

            // Connect to publisher
            this.socket.connect(this.endpoint);
            console.log(`🔌 Connected to: ${this.endpoint}`);
            console.log('');
            console.log('⏳ Waiting for messages...');
            console.log('Press Ctrl+C to stop');
            console.log('');

            // Start periodic stats
            this.startStatsReporting();

            // Listen for messages
            await this.listen();

        } catch (error) {
            console.error('❌ Error starting subscriber:', error);
            process.exit(1);
        }
    }

    private async listen(): Promise<void> {
        if (!this.socket) {
            throw new Error('Socket not initialized');
        }

        for await (const frames of this.socket) {
            try {
                // Handle three-frame format: [topic][symbol][data]
                if (frames.length < 3) {
                    console.error(`❌ Expected 3 frames [topic][symbol][data], got ${frames.length} frames`);
                    this.messageStats.errors++;
                    continue;
                }

                const topicStr = frames[0].toString();
                const symbol = frames[1].toString();
                const message = frames[2];
                const timestamp = new Date().toISOString();

                this.messageCount++;
                this.messageStats.total++;
                this.messageStats.by_topic[topicStr] = (this.messageStats.by_topic[topicStr] || 0) + 1;

                console.log(`\n📨 [${timestamp}] Message #${this.messageCount}`);
                console.log(`   Topic: ${topicStr}`);
                console.log(`   Symbol: ${symbol}`);
                console.log(`   Size: ${message.length} bytes`);

                // Log raw data for all messages (MBO/MBP)
                if (topicStr.includes('mbo') || topicStr.includes('mbp') || topicStr.includes('snapshot') || topicStr.includes('delta')) {
                    const hexData = message.toString('hex');
                    console.log(`   Raw data (hex): ${hexData.substring(0, 64)}${hexData.length > 64 ? '...' : ''}`);
                    console.log(`   Full size: ${message.length} bytes`);
                    
                    // Write raw binary data directly to file (one message per line)
                    this.logRawBinaryData(message);
                }

                // Parse FlatBuffer message
                const envelope = FlatBufferParser.parseBuffer(message);

                if (envelope) {
                    const msgType = envelope.msg_type;
                    this.messageStats.by_type[msgType] = (this.messageStats.by_type[msgType] || 0) + 1;

                    console.log(`   Type: ${msgType}`);

                    // Print message-specific details
                    this.printMessageDetails(envelope, topicStr);

                    // Create parsed message object
                    const parsedMessage: ParsedMessage = {
                        timestamp,
                        topic: topicStr,
                        symbol: symbol,
                        message_count: this.messageCount,
                        size_bytes: message.length,
                        envelope
                    };

                    // Log to file
                    this.logMessage(parsedMessage);

                    // Log parsed JSON data after flatbuffer parsing
                    this.logParsedJson({
                        timestamp,
                        topic: topicStr,
                        symbol: symbol,
                        message_count: this.messageCount,
                        parsed_data: envelope.data
                    });

                    if (this.verbose) {
                        console.log('   Full JSON:');
                        console.log(JSON.stringify(envelope, null, 4));
                    }

                } else {
                    this.messageStats.errors++;
                    console.log('   ❌ Failed to parse message');

                    if (this.verbose) {
                        console.log('   Raw hex:', message.toString('hex').substring(0, 100) + '...');
                    }
                }

            } catch (error) {
                this.messageStats.errors++;
                console.error('❌ Error processing message:', error);
            }
        }
    }

    private printMessageDetails(envelope: Envelope, topicStr: string): void {
        console.log(topicStr)
        const data = envelope.data;
        if (!data) return;

        switch (envelope.msg_type) {
            case 'MBOSnapshot':
                if (isMBOSnapshot(data)) {
                    console.log(`   Symbol: ${data.symbol}`);
                    console.log(`   Sequence: ${data.seq}`);
                    console.log(`   Bid levels: ${data.bids.length}`);
                    console.log(`   Ask levels: ${data.asks.length}`);
                    console.log(`   Best bid: ${data.best_bid}`);
                    console.log(`   Best ask: ${data.best_ask}`);

                    if (data.bids.length > 0) {
                        const topBid = data.bids[0];
                        console.log(`   Top bid: ${topBid.price} (${topBid.orders.length} orders)`);

                        if (this.verbose && topBid.orders.length > 0) {
                            const totalQty = topBid.orders.reduce((sum, order) => sum + order.qty, 0);
                            console.log(`     Total qty: ${totalQty}`);
                            console.log(`     Orders: ${topBid.orders.map(o => `${o.id}:${o.qty}`).join(', ')}`);
                        }
                    }

                    if (data.asks.length > 0) {
                        const topAsk = data.asks[0];
                        console.log(`   Top ask: ${topAsk.price} (${topAsk.orders.length} orders)`);

                        if (this.verbose && topAsk.orders.length > 0) {
                            const totalQty = topAsk.orders.reduce((sum, order) => sum + order.qty, 0);
                            console.log(`     Total qty: ${totalQty}`);
                            console.log(`     Orders: ${topAsk.orders.map(o => `${o.id}:${o.qty}`).join(', ')}`);
                        }
                    }
                }
                break;

            case 'OrderBookSnapshot':
                if (isOrderBookSnapshot(data)) {
                    console.log(`   Symbol: ${data.symbol}`);
                    console.log(`   Sequence: ${data.seq}`);
                    console.log(`   Buy side levels: ${data.buy_side.length}`);
                    console.log(`   Sell side levels: ${data.sell_side.length}`);
                    console.log(`   Recent trade: ${data.recent_trade_price} x ${data.recent_trade_qty}`);
                }
                break;

            case 'DeltaBatch':
            case 'DeltaBatchMBO':
            case 'DeltaBatchMBP':
                if (isDeltaBatch(data)) {
                    console.log(`   Symbol: ${data.symbol}`);
                    console.log(`   Seq range: ${data.seq_start} -> ${data.seq_end}`);
                    console.log(`   Events: ${data.events.length}`);
                    console.log(`   Type: ${envelope.msg_type}`);

                    if (data.events.length > 0) {
                        const eventTypes: Record<string, number> = {};
                        const sideStats: Record<string, number> = {};
                        const priceChanges: { price: number, qty_change: number }[] = [];

                        data.events.forEach(event => {
                            const kind = getKindName(event.kind);
                            const side = getSideName(event.side);
                            eventTypes[kind] = (eventTypes[kind] || 0) + 1;
                            sideStats[side] = (sideStats[side] || 0) + 1;
                            
                            // Track significant price changes
                            if (event.kind === 0 || event.kind === 2) { // Add or Remove
                                const qtyChange = event.kind === 0 ? event.qty : -event.qty;
                                priceChanges.push({ price: event.price, qty_change: qtyChange });
                            }
                        });

                        console.log(`   Event types: ${JSON.stringify(eventTypes)}`);
                        console.log(`   Side stats: ${JSON.stringify(sideStats)}`);
                        
                        // Show significant changes
                        if (priceChanges.length > 0) {
                            const totalVolumeChange = priceChanges.reduce((sum, change) => sum + Math.abs(change.qty_change), 0);
                            console.log(`   Total volume change: ${totalVolumeChange}`);
                        }

                        if (this.verbose) {
                            console.log('   Sample events:');
                            data.events.slice(0, 5).forEach((event, i) => {
                                console.log(`     [${i}] ${getKindName(event.kind)} order ${event.order_id} @ ${event.price} qty=${event.qty} side=${getSideName(event.side)} seq=${event.seq}`);
                            });
                            
                            if (envelope.msg_type === 'DeltaBatchMBO') {
                                console.log('   📊 MBO Delta - Individual order changes');
                            } else if (envelope.msg_type === 'DeltaBatchMBP') {
                                console.log('   📈 MBP Delta - Price level aggregated changes');
                            }
                        }
                    }
                }
                break;

            case 'MBPSnapshot':
                if (isMBPSnapshot(data)) {
                    console.log(`   Symbol: ${data.symbol}`);
                    console.log(`   Seq range: ${data.seq_start} -> ${data.seq_end}`);
                    console.log(`   Bid levels: ${data.bids.length}`);
                    console.log(`   Ask levels: ${data.asks.length}`);
                    console.log(`   Best bid: ${data.best_bid}`);
                    console.log(`   Best ask: ${data.best_ask}`);
                    console.log(`   Time: ${data.time}`);

                    if (data.bids.length > 0) {
                        const topBid = data.bids[0];
                        console.log(`   Top bid: ${topBid.price} qty=${topBid.qty} orders=${topBid.order_count}`);
                        
                        if (this.verbose && data.bids.length > 1) {
                            console.log('   Bid ladder:');
                            data.bids.slice(0, 5).forEach((level, i) => {
                                console.log(`     [${i}] ${level.price} qty=${level.qty} orders=${level.order_count}`);
                            });
                        }
                    }

                    if (data.asks.length > 0) {
                        const topAsk = data.asks[0];
                        console.log(`   Top ask: ${topAsk.price} qty=${topAsk.qty} orders=${topAsk.order_count}`);
                        
                        if (this.verbose && data.asks.length > 1) {
                            console.log('   Ask ladder:');
                            data.asks.slice(0, 5).forEach((level, i) => {
                                console.log(`     [${i}] ${level.price} qty=${level.qty} orders=${level.order_count}`);
                            });
                        }
                    }
                }
                break;

            default:
                console.log(`   Envelope data keys: ${Object.keys(data).join(', ')}`);
        }
    }

    private logMessage(message: ParsedMessage): void {
        const logLine = JSON.stringify(message) + '\n';
        fs.appendFileSync(this.logFile, logLine, 'utf8');
    }

    private logParsedJson(data: {
        timestamp: string;
        topic: string;
        symbol: string;
        message_count: number;
        parsed_data: any;
    }): void {
        const logLine = JSON.stringify(data) + '\n';
        fs.appendFileSync(this.jsonLogFile, logLine, 'utf8');
        
        if (this.verbose) {
            console.log(`   📄 JSON logged to: ${this.jsonLogFile}`);
        }
    }

    private logRawBinaryData(rawMessage: Buffer): void {
        // Write raw binary data directly to file
        // Each message is one line (message + newline separator)
        const messageWithNewline = Buffer.concat([rawMessage, Buffer.from('\n')]);
        fs.appendFileSync(this.rawDataFile, messageWithNewline);
    }

    private startStatsReporting(): void {
        this.statsTimer = setInterval(() => {
            const uptime = Date.now() - this.startTime;
            const uptimeMin = Math.floor(uptime / 60000);
            const uptimeSec = Math.floor((uptime % 60000) / 1000);

            console.log('\n📊 === STATISTICS ===');
            console.log(`   Uptime: ${uptimeMin}m ${uptimeSec}s`);
            console.log(`   Total messages: ${this.messageStats.total}`);
            console.log(`   Errors: ${this.messageStats.errors}`);
            console.log(`   Rate: ${(this.messageStats.total / (uptime / 1000)).toFixed(2)} msg/sec`);

            console.log('   By topic:');
            Object.entries(this.messageStats.by_topic).forEach(([topic, count]) => {
                console.log(`     ${topic}: ${count}`);
            });

            console.log('   By message type:');
            Object.entries(this.messageStats.by_type).forEach(([type, count]) => {
                console.log(`     ${type}: ${count}`);
            });

            console.log(`   Log file size: ${this.getLogFileSize()} bytes`);
            console.log('=====================\n');

        }, this.statsInterval);
    }

    private getLogFileSize(): string {
        try {
            const stats = fs.statSync(this.logFile);
            return stats.size.toLocaleString();
        } catch (error) {
            return 'N/A';
        }
    }

    public async stop(): Promise<void> {
        console.log('\n🛑 Stopping Enhanced MBO Subscriber...');

        if (this.statsTimer) {
            clearInterval(this.statsTimer);
        }

        if (this.socket) {
            this.socket.close();
        }

        const uptime = Date.now() - this.startTime;
        console.log('\n📈 Final Statistics:');
        console.log(`   Total runtime: ${Math.floor(uptime / 1000)}s`);
        console.log(`   Total messages: ${this.messageStats.total}`);
        console.log(`   Average rate: ${(this.messageStats.total / (uptime / 1000)).toFixed(2)} msg/sec`);
        console.log(`   Errors: ${this.messageStats.errors}`);
        console.log(`   Error rate: ${((this.messageStats.errors / this.messageStats.total) * 100).toFixed(2)}%`);
        console.log(`   Log file: ${this.logFile}`);
        console.log('\n✅ Subscriber stopped gracefully.');
    }
}

// CLI argument parsing
function parseArgs(): SubscriberConfig {
    const args = process.argv.slice(2);
    const config: SubscriberConfig = {
        endpoint: 'tcp://127.0.0.1:6677',
        topics: ['mbo_snapshot', 'mbo_delta', 'mbp_snapshot', 'mbp_delta'],
        logFile: 'mbo_enhanced_output.jsonl',
        rawDataFile: 'mbo_mbp_raw_data.bin',
        jsonLogFile: 'parsed_data.jsonl',
        verbose: false,
        statsInterval: 30000
    };

    for (let i = 0; i < args.length; i++) {
        switch (args[i]) {
            case '--endpoint':
            case '-e':
                config.endpoint = args[++i];
                break;
            case '--topics':
            case '-t':
                config.topics = args[++i]?.split(',').map(t => t.trim());
                break;
            case '--log':
            case '-l':
                config.logFile = args[++i];
                break;
            case '--raw-data':
            case '-r':
                config.rawDataFile = args[++i];
                break;
            case '--json-log':
            case '-j':
                config.jsonLogFile = args[++i];
                break;
            case '--verbose':
            case '-v':
                config.verbose = true;
                break;
            case '--stats-interval':
            case '-s':
                config.statsInterval = parseInt(args[++i]) * 1000; // Convert seconds to ms
                break;
            case '--help':
            case '-h':
                console.log(`
Enhanced MBO/MBP Test Subscriber (TypeScript)
==============================================

Usage: npm run dev [options] OR ts-node src/enhanced_test_subscriber.ts [options]

Options:
  -e, --endpoint <url>           ZMQ endpoint (default: tcp://127.0.0.1:6677)
  -t, --topics <list>            Comma-separated topics (default: mbo_snapshot,mbo_delta,mbp_snapshot,mbp_delta)
  -l, --log <file>               Parsed messages log file (default: mbo_enhanced_output.jsonl)
  -r, --raw-data <file>          Raw binary data file (default: mbo_mbp_raw_data.bin)
  -j, --json-log <file>          Parsed JSON data log file (default: parsed_data.jsonl)
  -s, --stats-interval <sec>     Stats reporting interval in seconds (default: 30)
  -v, --verbose                  Enable verbose output with detailed message content
  -h, --help                     Show this help

Examples:
  npm run dev
  npm run dev -- --endpoint tcp://localhost:5578 --verbose
  npm run dev -- --topics mbo_snapshot,mbp_snapshot --log snapshots.jsonl
  npm run dev -- --topics mbp_delta --log deltas.jsonl --raw-data raw_deltas.bin --json-log parsed_deltas.jsonl
  npm run dev -- --raw-data full_raw_data.bin --json-log full_parsed.jsonl --verbose
  npm run dev -- -e tcp://192.168.1.100:6677 -v -s 10

Build and run:
  npm run build && npm start
  
Development mode:
  npm run dev

Note: Requires Node.js 16+ and the following packages:
      - zeromq
      - flatbuffers
      - typescript
      - ts-node
      
Install with: npm install
                `);
                process.exit(0);
                break;
        }
    }

    return config;
}

// Main execution
async function main(): Promise<void> {
    console.log('🎯 Enhanced MBO/MBP Test Subscriber v2.1 (TypeScript)');
    console.log('================================================\n');

    const config = parseArgs();
    const subscriber = new EnhancedMBOSubscriber(config);
    //
    // // Handle graceful shutdown
    // process.on('SIGINT', async () => {
    //     await subscriber.stop();
    //     process.exit(0);
    // });
    //
    // process.on('SIGTERM', async () => {
    //     await subscriber.stop();
    //     process.exit(0);
    // });

    // Start subscriber
    await subscriber.start();
}

// Run if called directly
if (require.main === module) {
    main().catch(error => {
        console.error('💥 Fatal error:', error);
        process.exit(1);
    });
}
