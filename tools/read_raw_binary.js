#!/usr/bin/env node

/**
 * Utility to read and analyze raw binary data file
 * Usage: node tools/read_raw_binary.js <filename> [options]
 */

const fs = require('fs');
const path = require('path');

function readRawBinaryFile(filename) {
    if (!fs.existsSync(filename)) {
        console.error(`File not found: ${filename}`);
        process.exit(1);
    }

    const data = fs.readFileSync(filename);
    const messages = data.toString('binary').split('\n').filter(line => line.length > 0);
    
    console.log(`📊 Binary File Analysis: ${filename}`);
    console.log(`📦 File size: ${data.length} bytes`);
    console.log(`📨 Total messages: ${messages.length}`);
    console.log('');

    // Statistics
    const sizes = messages.map(msg => Buffer.from(msg, 'binary').length);
    const avgSize = sizes.reduce((a, b) => a + b, 0) / sizes.length;
    const minSize = Math.min(...sizes);
    const maxSize = Math.max(...sizes);

    console.log(`📏 Message sizes:`);
    console.log(`   Average: ${avgSize.toFixed(1)} bytes`);
    console.log(`   Min: ${minSize} bytes`);
    console.log(`   Max: ${maxSize} bytes`);
    console.log('');

    return messages.map(msg => Buffer.from(msg, 'binary'));
}

function analyzeMessage(buffer, index) {
    console.log(`\n🔍 Message #${index + 1}:`);
    console.log(`   Size: ${buffer.length} bytes`);
    console.log(`   Hex preview: ${buffer.subarray(0, 32).toString('hex')}`);
    
    // Try to detect FlatBuffer header
    if (buffer.length >= 8) {
        const rootTableOffset = buffer.readUInt32LE(buffer.length - 4);
        console.log(`   FlatBuffer root offset: ${rootTableOffset}`);
        
        if (rootTableOffset < buffer.length) {
            const vtableOffset = buffer.readInt16LE(rootTableOffset);
            console.log(`   VTable offset: ${vtableOffset}`);
        }
    }
}

function extractMessages(messages, outputDir) {
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    messages.forEach((msg, i) => {
        const filename = path.join(outputDir, `message_${(i + 1).toString().padStart(4, '0')}.bin`);
        fs.writeFileSync(filename, msg);
    });

    console.log(`💾 Extracted ${messages.length} messages to ${outputDir}/`);
}

function main() {
    const args = process.argv.slice(2);
    
    if (args.length === 0) {
        console.log(`Usage: node tools/read_raw_binary.js <binary_file> [options]
        
Options:
  --extract <dir>    Extract individual messages to directory
  --analyze <n>      Analyze first n messages in detail (default: 3)
  --hex              Show full hex dump of first message

Examples:
  node tools/read_raw_binary.js mbo_mbp_raw_data.bin
  node tools/read_raw_binary.js data.bin --extract ./messages
  node tools/read_raw_binary.js data.bin --analyze 5
        `);
        process.exit(1);
    }

    const filename = args[0];
    const messages = readRawBinaryFile(filename);

    // Parse options
    let extractDir = null;
    let analyzeCount = 3;
    let showHex = false;

    for (let i = 1; i < args.length; i++) {
        switch (args[i]) {
            case '--extract':
                extractDir = args[++i];
                break;
            case '--analyze':
                analyzeCount = parseInt(args[++i]) || 3;
                break;
            case '--hex':
                showHex = true;
                break;
        }
    }

    // Analyze messages
    console.log(`\n🔬 Analyzing first ${Math.min(analyzeCount, messages.length)} messages:`);
    for (let i = 0; i < Math.min(analyzeCount, messages.length); i++) {
        analyzeMessage(messages[i], i);
    }

    // Show hex dump
    if (showHex && messages.length > 0) {
        console.log(`\n📋 Full hex dump of first message:`);
        const hex = messages[0].toString('hex');
        for (let i = 0; i < hex.length; i += 32) {
            const chunk = hex.slice(i, i + 32);
            const offset = (i / 2).toString(16).padStart(8, '0');
            console.log(`${offset}: ${chunk}`);
        }
    }

    // Extract if requested
    if (extractDir) {
        extractMessages(messages, extractDir);
    }
}

if (require.main === module) {
    main();
}