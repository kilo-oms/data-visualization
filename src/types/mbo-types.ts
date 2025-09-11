/**
 * @file mbo-types.ts
 * @brief TypeScript type definitions for MBO (Market by Order) data structures
 * @author Hoang Nguyen & Tan A. Pham
 * @created 2025-09-08
 * 
 * Description:
 *   Type definitions that match the FlatBuffer schema for MBO messages,
 *   providing type safety for TypeScript development.
 */

export enum BookMessageType {
    NONE = 0,
    DeltaBatch = 1,
    DeltaBatchMBO = 2,
    DeltaBatchMBP = 3,
    OrderBookSnapshot = 4,
    MBPSnapshot = 5,
    MBOSnapshot = 6
}

export enum OrderKind {
    Add = 0,
    Modify = 1,
    Remove = 2,
    Trade = 3
}

export enum OrderSide {
    Buy = 0,
    Sell = 1
}

export interface OrderMsgOrder {
    id: number;
    qty: number;
    side: OrderSide;
}

export interface OrderMsgLevel {
    price: number;
    orders: OrderMsgOrder[];
}

export interface OrderLevel {
    price: number;
    qty: number;
    order_count: number;
}

export interface BookDeltaEvent {
    kind: OrderKind;
    order_id: number;
    price: number;
    qty: number;
    side: OrderSide;
    seq: number;
}

export interface OrderBookSnapshot {
    symbol: string;
    seq: number;
    buy_side: OrderMsgLevel[];
    sell_side: OrderMsgLevel[];
    recent_trade_price: number;
    recent_trade_qty: number;
}

export interface MBOSnapshot {
    symbol: string;
    seq: number;
    bids: OrderMsgLevel[];
    asks: OrderMsgLevel[];
    best_bid: number;
    best_ask: number;
    time: number;
}

export interface MBPSnapshot {
    symbol: string;
    seq_start: number;
    seq_end: number;
    bids: OrderLevel[];
    asks: OrderLevel[];
    best_bid: number;
    best_ask: number;
    time: number;
}

export interface DeltaBatch {
    symbol: string;
    seq_start: number;
    seq_end: number;
    events: BookDeltaEvent[];
}

export interface Envelope {
    msg_type: string;
    msg_type_id: BookMessageType;
    data: OrderBookSnapshot | MBOSnapshot | MBPSnapshot | DeltaBatch | null;
}

export interface ParsedMessage {
    timestamp: string;
    topic: string;
    symbol: string;
    message_count: number;
    size_bytes: number;
    envelope: Envelope;
}

export interface MessageStats {
    total: number;
    by_type: Record<string, number>;
    by_topic: Record<string, number>;
    errors: number;
}

export interface SubscriberConfig {
    endpoint?: string;
    topics?: string[];
    logFile?: string;
    rawDataFile?: string;
    jsonLogFile?: string;
    verbose?: boolean;
    statsInterval?: number;
}

// Utility type guards
export function isOrderBookSnapshot(data: any): data is OrderBookSnapshot {
    return data && typeof data.symbol === 'string' && typeof data.seq === 'number' && 
           Array.isArray(data.buy_side) && Array.isArray(data.sell_side);
}

export function isMBOSnapshot(data: any): data is MBOSnapshot {
    return data && typeof data.symbol === 'string' && typeof data.seq === 'number' && 
           Array.isArray(data.bids) && Array.isArray(data.asks) &&
           typeof data.best_bid === 'number' && typeof data.best_ask === 'number';
}

export function isMBPSnapshot(data: any): data is MBPSnapshot {
    return data && typeof data.symbol === 'string' && 
           typeof data.seq_start === 'number' && typeof data.seq_end === 'number' &&
           Array.isArray(data.bids) && Array.isArray(data.asks);
}

export function isDeltaBatch(data: any): data is DeltaBatch {
    return data && typeof data.symbol === 'string' && 
           typeof data.seq_start === 'number' && typeof data.seq_end === 'number' &&
           Array.isArray(data.events);
}

// Helper functions for enum conversion
export function getMessageTypeName(type: BookMessageType): string {
    const typeNames: Record<BookMessageType, string> = {
        [BookMessageType.NONE]: 'NONE',
        [BookMessageType.DeltaBatch]: 'DeltaBatch',
        [BookMessageType.DeltaBatchMBO]: 'DeltaBatchMBO',
        [BookMessageType.DeltaBatchMBP]: 'DeltaBatchMBP',
        [BookMessageType.OrderBookSnapshot]: 'OrderBookSnapshot',
        [BookMessageType.MBPSnapshot]: 'MBPSnapshot',
        [BookMessageType.MBOSnapshot]: 'MBOSnapshot'
    };
    return typeNames[type] || `Unknown(${type})`;
}

export function getKindName(kind: OrderKind): string {
    const kindNames: Record<OrderKind, string> = {
        [OrderKind.Add]: 'Add',
        [OrderKind.Modify]: 'Modify',
        [OrderKind.Remove]: 'Remove',
        [OrderKind.Trade]: 'Trade'
    };
    return kindNames[kind] || `Unknown(${kind})`;
}

export function getSideName(side: OrderSide): string {
    const sideNames: Record<OrderSide, string> = {
        [OrderSide.Buy]: 'Buy',
        [OrderSide.Sell]: 'Sell'
    };
    return sideNames[side] || `Unknown(${side})`;
}