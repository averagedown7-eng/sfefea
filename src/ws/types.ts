export interface BBOMessage {
  channel: string;
  type: 'snapshot' | 'update';
  data: {
    market: string;
    best_bid: string;
    best_ask: string;
    timestamp: number;
  };
}

export interface FillMessage {
  channel: string;
  type: 'snapshot' | 'update';
  data: {
    id: string;
    market: string;
    side: 'BUY' | 'SELL';
    size: string;
    price: string;
    timestamp: number;
    order_id: string;
  };
}

export interface PositionMessage {
  channel: string;
  type: 'snapshot' | 'update';
  data: {
    market: string;
    side: 'LONG' | 'SHORT' | 'NONE';
    size: string;
    entry_price: string;
    unrealized_pnl: string;
    timestamp: number;
  };
}

export interface OrderMessage {
  channel: string;
  type: 'snapshot' | 'update';
  data: {
    id: string;
    client_order_id: string;
    market: string;
    side: 'BUY' | 'SELL';
    type: 'MARKET' | 'LIMIT';
    size: string;
    price?: string;
    status: 'OPEN' | 'FILLED' | 'CANCELLED' | 'REJECTED';
    filled_size: string;
    timestamp: number;
  };
}

export type WebSocketMessage = BBOMessage | FillMessage | PositionMessage | OrderMessage;

export interface SubscribeMessage {
  method: 'subscribe';
  params: {
    channel: string;
  };
}

export interface UnsubscribeMessage {
  method: 'unsubscribe';
  params: {
    channel: string;
  };
}

export interface PingMessage {
  method: 'ping';
}

export interface PongMessage {
  method: 'pong';
}
