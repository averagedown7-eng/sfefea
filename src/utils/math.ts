export function calculateAverage(prices: number[], sizes: number[]): number {
  if (prices.length === 0 || prices.length !== sizes.length) {
    return 0;
  }
  
  const totalValue = prices.reduce((sum, price, idx) => sum + price * sizes[idx], 0);
  const totalSize = sizes.reduce((sum, size) => sum + size, 0);
  
  return totalSize > 0 ? totalValue / totalSize : 0;
}

export function calculatePnL(avgEntry: number, currentPrice: number, size: number): number {
  return (currentPrice - avgEntry) * size;
}

export function calculatePnLPercentage(avgEntry: number, currentPrice: number): number {
  if (avgEntry === 0) return 0;
  return ((currentPrice - avgEntry) / avgEntry) * 100;
}

export function roundToDecimals(value: number, decimals: number): number {
  const multiplier = Math.pow(10, decimals);
  return Math.round(value * multiplier) / multiplier;
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function exponentialBackoff(attempt: number, baseMs: number, capMs: number, jitter = true): number {
  const exponential = Math.min(baseMs * Math.pow(2, attempt), capMs);
  return jitter ? exponential * (0.5 + Math.random() * 0.5) : exponential;
}
