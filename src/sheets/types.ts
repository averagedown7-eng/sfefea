export interface StrategyConfig {
  symbol: string;
  initialCapitalPercent: number;
  leverage: number;
  drawdownPercent: number;
  takeProfitPercent: number;
  trailingProfitActive: boolean;
  trailingDropPercent: number;
  tier1MaxRound: number;
  tier1AmountMultiplier: number;
  tier1DrawdownMultiplier: number;
  tier2MaxRound: number;
  tier2AmountMultiplier: number;
  tier2DrawdownMultiplier: number;
  tier3MaxRound: number;
  tier3AmountMultiplier: number;
  tier3DrawdownMultiplier: number;
  tier4AmountMultiplier: number;
  tier4DrawdownMultiplier: number;
}

export interface CycleState {
  currentRound: number;
  currentTier: number;
  averagePrice: number;
  totalSize: number;
  unrealizedPnL: number;
  lastBuyPrice: number;
  trailingActive: boolean;
  peakPrice: number;
  lastUpdate: string;
  entryPrices: string;
  entrySizes: string;
}

export interface BackupState {
  hasOpenPosition: boolean;
  cycleRound: number;
  totalInvested: number;
  totalQuantity: number;
  lastBuyPrice: number;
  trailingActivated: boolean;
  highestPrice: number;
  currentPrice: number;
  unrealizedPnL: number;
  pnLPercentage: number;
  timestamp: string;
}

export interface TradeHistory {
  timestamp: string;
  symbol: string;
  action: string;
  roundsCompleted: number;
  totalSize: number;
  avgEntryPrice: number;
  exitPrice: number;
  pnLUsd: number;
  pnLPercentage: number;
  durationMinutes: number;
  capitalUsed: number;
}
