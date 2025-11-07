export interface TierConfig {
  maxRound: number;
  amountMultiplier: number;
  drawdownMultiplier: number;
}

export interface StrategyState {
  currentRound: number;
  currentTier: number;
  entryPrices: number[];
  entrySizes: number[];
  averagePrice: number;
  totalSize: number;
  lastBuyPrice: number;
  trailingActive: boolean;
  peakPrice: number;
  cycleStartTime: number;
}

export interface TriggerResult {
  shouldTrigger: boolean;
  reason?: string;
}

export interface PositionSummary {
  hasPosition: boolean;
  size: number;
  averageEntry: number;
  currentPrice: number;
  unrealizedPnL: number;
  pnLPercent: number;
}
