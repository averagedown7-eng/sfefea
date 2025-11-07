export interface OrderRequest {
  market: string;
  side: 'BUY' | 'SELL';
  type: 'MARKET' | 'LIMIT';
  size: string;
  price?: string;
  client_order_id: string;
  time_in_force?: 'GTC' | 'IOC' | 'FOK';
  post_only?: boolean;
  reduce_only?: boolean;
}

export interface OrderResponse {
  id: string;
  client_order_id: string;
  market: string;
  side: 'BUY' | 'SELL';
  type: 'MARKET' | 'LIMIT';
  size: string;
  price?: string;
  status: 'OPEN' | 'FILLED' | 'CANCELLED' | 'REJECTED';
  filled_size: string;
  remaining_size: string;
  timestamp: number;
}

export interface Position {
  market: string;
  side: 'LONG' | 'SHORT' | 'NONE';
  size: string;
  entry_price: string;
  mark_price: string;
  unrealized_pnl: string;
  liquidation_price?: string;
}

export interface BBOData {
  market: string;
  best_bid: string;
  best_ask: string;
  timestamp: number;
}

export interface AccountBalance {
  asset: string;
  available: string;
  total: string;
  locked: string;
}
