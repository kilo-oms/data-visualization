/**
 * @file flatbuffer-parser.ts
 * @brief TypeScript FlatBuffer parser for MBO messages using generated FlatBuffers classes
 * @author Hoang Nguyen & Tan A. Pham
 * @created 2025-09-08
 * @updated 2025-09-09 - Replaced manual parsing with generated FlatBuffers classes
 */

import * as flatbuffers from 'flatbuffers';
import { Envelope as FBEnvelope } from '../generated/md/envelope';
import { BookMsg } from '../generated/md/book-msg';
import { Kind } from '../generated/md/kind';
import { Side } from '../generated/md/side';
import { OrderBookSnapshot as FBOrderBookSnapshot } from '../generated/md/order-book-snapshot';
import { MBOSnapshot as FBMBOSnapshot } from '../generated/md/mbosnapshot';
import { MBPSnapshot as FBMBPSnapshot } from '../generated/md/mbpsnapshot';
import { DeltaBatch as FBDeltaBatch } from '../generated/md/delta-batch';
import { DeltaBatchMBO as FBDeltaBatchMBO } from '../generated/md/delta-batch-mbo';
import { DeltaBatchMBP as FBDeltaBatchMBP } from '../generated/md/delta-batch-mbp';
import {
    Envelope,
    OrderBookSnapshot,
    MBOSnapshot,
    MBPSnapshot,
    DeltaBatch,
    OrderMsgLevel,
    OrderMsgOrder,
    OrderLevel,
    BookDeltaEvent,
    OrderKind,
    OrderSide,
} from '../types/mbo-types';

export class FlatBufferParser {
    
    public static parseBuffer(buffer: Buffer): Envelope | null {
        try {
            const bb = new flatbuffers.ByteBuffer(new Uint8Array(buffer));
            return this.parseEnvelope(bb);
        } catch (error) {
            console.error('Error parsing FlatBuffer:', error);
            return null;
        }
    }

    private static parseEnvelope(bb: flatbuffers.ByteBuffer): Envelope | null {
        try {
            // Use the generated FlatBuffers class
            const fbEnvelope = FBEnvelope.getRootAsEnvelope(bb);
            
            const msgType = fbEnvelope.msgType();
            let messageData: OrderBookSnapshot | MBOSnapshot | MBPSnapshot | DeltaBatch | null = null;
            
            // Parse the union message using generated classes
            switch (msgType) {
                case BookMsg.OrderBookSnapshot: {
                    const fbSnapshot = fbEnvelope.msg(new FBOrderBookSnapshot());
                    if (fbSnapshot) {
                        messageData = this.convertOrderBookSnapshot(fbSnapshot);
                    }
                    break;
                }
                case BookMsg.MBOSnapshot: {
                    const fbSnapshot = fbEnvelope.msg(new FBMBOSnapshot());
                    if (fbSnapshot) {
                        messageData = this.convertMBOSnapshot(fbSnapshot);
                    }
                    break;
                }
                case BookMsg.MBPSnapshot: {
                    const fbSnapshot = fbEnvelope.msg(new FBMBPSnapshot());
                    if (fbSnapshot) {
                        messageData = this.convertMBPSnapshot(fbSnapshot);
                    }
                    break;
                }
                case BookMsg.DeltaBatch: {
                    const fbDelta = fbEnvelope.msg(new FBDeltaBatch());
                    if (fbDelta) {
                        messageData = this.convertDeltaBatch(fbDelta);
                    }
                    break;
                }
                case BookMsg.DeltaBatchMBO: {
                    const fbDelta = fbEnvelope.msg(new FBDeltaBatchMBO());
                    if (fbDelta) {
                        messageData = this.convertDeltaBatchMBO(fbDelta);
                    }
                    break;
                }
                case BookMsg.DeltaBatchMBP: {
                    const fbDelta = fbEnvelope.msg(new FBDeltaBatchMBP());
                    if (fbDelta) {
                        messageData = this.convertDeltaBatchMBP(fbDelta);
                    }
                    break;
                }
                default:
                    console.log(`Unknown message type: ${msgType}`);
                    messageData = null;
            }

            return {
                msg_type: this.getBookMsgTypeName(msgType),
                msg_type_id: this.mapBookMsgToBookMessageType(msgType),
                data: messageData
            };
        } catch (error) {
            console.error('Error parsing envelope:', error);
            return null;
        }
    }

    private static convertOrderBookSnapshot(fbSnapshot: FBOrderBookSnapshot): OrderBookSnapshot {
        return {
            symbol: fbSnapshot.symbol() || '',
            seq: this.convertLongToNumber(fbSnapshot.seq()),
            buy_side: this.convertOrderMsgLevels(fbSnapshot, 'buySide'),
            sell_side: this.convertOrderMsgLevels(fbSnapshot, 'sellSide'),
            recent_trade_price: this.convertLongToNumber(fbSnapshot.recentTradePrice()),
            recent_trade_qty: this.convertLongToNumber(fbSnapshot.recentTradeQty())
        };
    }

    private static convertMBOSnapshot(fbSnapshot: FBMBOSnapshot): MBOSnapshot {
        return {
            symbol: fbSnapshot.symbol() || '',
            seq: this.convertLongToNumber(fbSnapshot.seq()),
            bids: this.convertMBOOrderMsgLevels(fbSnapshot, 'bids'),
            asks: this.convertMBOOrderMsgLevels(fbSnapshot, 'asks'),
            best_bid: this.convertLongToNumber(fbSnapshot.bestBid()),
            best_ask: this.convertLongToNumber(fbSnapshot.bestAsk()),
            time: this.convertLongToNumber(fbSnapshot.time())
        };
    }

    private static convertMBPSnapshot(fbSnapshot: FBMBPSnapshot): MBPSnapshot {
        return {
            symbol: fbSnapshot.symbol() || '',
            seq_start: this.convertLongToNumber(fbSnapshot.seqStart()),
            seq_end: this.convertLongToNumber(fbSnapshot.seqEnd()),
            bids: this.convertOrderLevels(fbSnapshot, 'bids'),
            asks: this.convertOrderLevels(fbSnapshot, 'asks'),
            best_bid: this.convertLongToNumber(fbSnapshot.bestBid()),
            best_ask: this.convertLongToNumber(fbSnapshot.bestAsk()),
            time: this.convertLongToNumber(fbSnapshot.time())
        };
    }

    private static convertDeltaBatch(fbDelta: FBDeltaBatch): DeltaBatch {
        return {
            symbol: fbDelta.symbol() || '',
            seq_start: this.convertLongToNumber(fbDelta.seqStart()),
            seq_end: this.convertLongToNumber(fbDelta.seqEnd()),
            events: this.convertDeltaEvents(fbDelta)
        };
    }

    private static convertDeltaBatchMBO(fbDelta: FBDeltaBatchMBO): DeltaBatch {
        // MBO delta batch has bids/asks structure instead of events
        const events: BookDeltaEvent[] = [];
        
        // Convert bids to delta events
        const bidsLength = fbDelta.bidsLength();
        for (let i = 0; i < bidsLength; i++) {
            const bidLevel = fbDelta.bids(i);
            if (bidLevel) {
                // Convert order message level to delta events
                const orders = this.convertOrderMsgOrders(bidLevel);
                orders.forEach(order => {
                    events.push({
                        kind: OrderKind.Add, // Default to Add for MBO snapshot-style data
                        order_id: order.id,
                        price: this.convertLongToNumber(bidLevel.price()),
                        qty: order.qty,
                        side: OrderSide.Buy,
                        seq: this.convertLongToNumber(fbDelta.seqStart())
                    });
                });
            }
        }
        
        // Convert asks to delta events
        const asksLength = fbDelta.asksLength();
        for (let i = 0; i < asksLength; i++) {
            const askLevel = fbDelta.asks(i);
            if (askLevel) {
                const orders = this.convertOrderMsgOrders(askLevel);
                orders.forEach(order => {
                    events.push({
                        kind: OrderKind.Add,
                        order_id: order.id,
                        price: this.convertLongToNumber(askLevel.price()),
                        qty: order.qty,
                        side: OrderSide.Sell,
                        seq: this.convertLongToNumber(fbDelta.seqStart())
                    });
                });
            }
        }
        
        return {
            symbol: fbDelta.symbol() || '',
            seq_start: this.convertLongToNumber(fbDelta.seqStart()),
            seq_end: this.convertLongToNumber(fbDelta.seqEnd()),
            events: events
        };
    }

    private static convertDeltaBatchMBP(fbDelta: FBDeltaBatchMBP): DeltaBatch {
        // Similar structure to MBO - has bids/asks instead of events
        const events: BookDeltaEvent[] = [];
        
        // For MBP, we need to convert price levels to events
        // This is a simplified conversion
        return {
            symbol: fbDelta.symbol() || '',
            seq_start: this.convertLongToNumber(fbDelta.seqStart()),
            seq_end: this.convertLongToNumber(fbDelta.seqEnd()),
            events: events // Empty for now, as MBP structure is different
        };
    }

    // Helper methods for using generated FlatBuffers classes
    
    private static convertLongToNumber(value: any): number {
        if (typeof value === 'number') {
            return value;
        }
        if (value && typeof value.toNumber === 'function') {
            return value.toNumber();
        }
        if (value && typeof value.low === 'number' && typeof value.high === 'number') {
            // Handle Long.js format
            return value.low + value.high * 0x100000000;
        }
        return Number(value) || 0;
    }

    private static getBookMsgTypeName(msgType: BookMsg): string {
        switch (msgType) {
            case BookMsg.OrderBookSnapshot: return 'OrderBookSnapshot';
            case BookMsg.MBOSnapshot: return 'MBOSnapshot';
            case BookMsg.MBPSnapshot: return 'MBPSnapshot';
            case BookMsg.DeltaBatch: return 'DeltaBatch';
            case BookMsg.DeltaBatchMBO: return 'DeltaBatchMBO';
            case BookMsg.DeltaBatchMBP: return 'DeltaBatchMBP';
            default: return 'NONE';
        }
    }

    private static mapBookMsgToBookMessageType(msgType: BookMsg): number {
        // Map generated BookMsg enum to the custom BookMessageType enum
        return msgType;
    }

    private static mapKindToOrderKind(kind: Kind): OrderKind {
        switch (kind) {
            case Kind.Add: return OrderKind.Add;
            case Kind.Modify: return OrderKind.Modify;
            case Kind.Remove: return OrderKind.Remove;
            case Kind.Trade: return OrderKind.Trade;
            default: return OrderKind.Add;
        }
    }

    private static mapSideToOrderSide(side: Side): OrderSide {
        switch (side) {
            case Side.Buy: return OrderSide.Buy;
            case Side.Sell: return OrderSide.Sell;
            default: return OrderSide.Buy;
        }
    }

    private static convertOrderMsgLevels(fbSnapshot: FBOrderBookSnapshot, field: 'buySide' | 'sellSide'): OrderMsgLevel[] {
        const levels: OrderMsgLevel[] = [];
        const length = field === 'buySide' ? fbSnapshot.buySideLength() : fbSnapshot.sellSideLength();
        
        for (let i = 0; i < length; i++) {
            const fbLevel = field === 'buySide' ? fbSnapshot.buySide(i) : fbSnapshot.sellSide(i);
            if (fbLevel) {
                levels.push({
                    price: this.convertLongToNumber(fbLevel.price()),
                    orders: this.convertOrderMsgOrders(fbLevel)
                });
            }
        }
        
        return levels;
    }

    private static convertMBOOrderMsgLevels(fbSnapshot: FBMBOSnapshot, field: 'bids' | 'asks'): OrderMsgLevel[] {
        const levels: OrderMsgLevel[] = [];
        const length = field === 'bids' ? fbSnapshot.bidsLength() : fbSnapshot.asksLength();
        
        for (let i = 0; i < length; i++) {
            const fbLevel = field === 'bids' ? fbSnapshot.bids(i) : fbSnapshot.asks(i);
            if (fbLevel) {
                levels.push({
                    price: this.convertLongToNumber(fbLevel.price()),
                    orders: this.convertOrderMsgOrders(fbLevel)
                });
            }
        }
        
        return levels;
    }

    private static convertOrderMsgOrders(fbLevel: any): OrderMsgOrder[] {
        const orders: OrderMsgOrder[] = [];
        const length = fbLevel.ordersLength ? fbLevel.ordersLength() : 0;
        
        for (let i = 0; i < length; i++) {
            const fbOrder = fbLevel.orders(i);
            if (fbOrder) {
                orders.push({
                    id: this.convertLongToNumber(fbOrder.id()),
                    qty: this.convertLongToNumber(fbOrder.qty()),
                    side: this.mapSideToOrderSide(fbOrder.side())
                });
            }
        }
        
        return orders;
    }

    private static convertOrderLevels(fbSnapshot: FBMBPSnapshot, field: 'bids' | 'asks'): OrderLevel[] {
        const levels: OrderLevel[] = [];
        const length = field === 'bids' ? fbSnapshot.bidsLength() : fbSnapshot.asksLength();
        
        for (let i = 0; i < length; i++) {
            const fbLevel = field === 'bids' ? fbSnapshot.bids(i) : fbSnapshot.asks(i);
            if (fbLevel) {
                levels.push({
                    price: this.convertLongToNumber(fbLevel.price()),
                    qty: this.convertLongToNumber(fbLevel.qty()),
                    order_count: this.convertLongToNumber(fbLevel.orderCount())
                });
            }
        }
        
        return levels;
    }

    private static convertDeltaEvents(fbDelta: FBDeltaBatch): BookDeltaEvent[] {
        const events: BookDeltaEvent[] = [];
        const length = fbDelta.eventsLength();
        
        for (let i = 0; i < length; i++) {
            const fbEvent = fbDelta.events(i);
            if (fbEvent) {
                events.push({
                    kind: this.mapKindToOrderKind(fbEvent.kind()),
                    order_id: this.convertLongToNumber(fbEvent.orderId()),
                    price: this.convertLongToNumber(fbEvent.price()),
                    qty: this.convertLongToNumber(fbEvent.qty()),
                    side: this.mapSideToOrderSide(fbEvent.side()),
                    seq: this.convertLongToNumber(fbEvent.seq())
                });
            }
        }
        
        return events;
    }

}