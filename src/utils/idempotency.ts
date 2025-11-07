import crypto from 'crypto';

export function generateClientOrderId(params: {
  symbol: string;
  side: 'BUY' | 'SELL';
  size: number;
  price?: number;
  timestamp: number;
  round?: number;
}): string {
  const data = JSON.stringify({
    symbol: params.symbol,
    side: params.side,
    size: params.size,
    price: params.price || 'MARKET',
    round: params.round || 0,
    ts: Math.floor(params.timestamp / 1000)
  });
  
  const hash = crypto.createHash('sha256').update(data).digest('hex');
  return `bot_${hash.substring(0, 16)}`;
}

export function isOrderIdempotent(orderId1: string, orderId2: string): boolean {
  return orderId1 === orderId2;
}
