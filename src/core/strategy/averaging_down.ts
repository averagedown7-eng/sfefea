import type { Logger } from 'pino';
import { calculateAverage } from '../../utils/math.js';
import { getCurrentTier, getTierConfig, calculateNextRoundSize, calculateDrawdownThreshold } from './selectors.js';
import type { StrategyState, TriggerResult } from './types.js';
import type { StrategyConfig } from '../../sheets/types.js';

export class AveragingDownStrategy {
  constructor(
    private readonly config: StrategyConfig,
    _logger: Logger
  ) {}

  shouldExecuteRound0(hasPosition: boolean, availableCapital: number): TriggerResult {
    if (hasPosition) {
      return { shouldTrigger: false, reason: 'Already has open position' };
    }

    if (availableCapital <= 0) {
      return { shouldTrigger: false, reason: 'No available capital' };
    }

    return { shouldTrigger: true };
  }

  calculateRound0Size(availableCapital: number): number {
    const amount = availableCapital * (this.config.initialCapitalPercent / 100) * this.config.leverage;
    return amount;
  }

  shouldExecuteAveragingRound(
    state: StrategyState,
    currentPrice: number
  ): TriggerResult {
    if (state.currentRound === 0 || state.entryPrices.length === 0) {
      return { shouldTrigger: false, reason: 'No previous entries' };
    }

    const tierConfigs = this.getTierConfigs();
    const tierConfig = getTierConfig(state.currentTier, tierConfigs);
    
    const drawdownThreshold = calculateDrawdownThreshold(
      state.lastBuyPrice,
      this.config.drawdownPercent,
      tierConfig
    );

    if (currentPrice <= drawdownThreshold) {
      return { 
        shouldTrigger: true, 
        reason: `Price ${currentPrice} <= threshold ${drawdownThreshold}` 
      };
    }

    return { 
      shouldTrigger: false, 
      reason: `Price ${currentPrice} > threshold ${drawdownThreshold}` 
    };
  }

  calculateNextRoundSize(state: StrategyState): number {
    const tierConfigs = this.getTierConfigs();
    const tierConfig = getTierConfig(state.currentTier, tierConfigs);
    
    const lastSize = state.entrySizes[state.entrySizes.length - 1] || 0;
    return calculateNextRoundSize(lastSize, tierConfig);
  }

  updateStateAfterBuy(
    state: StrategyState,
    price: number,
    size: number
  ): StrategyState {
    const newEntryPrices = [...state.entryPrices, price];
    const newEntrySizes = [...state.entrySizes, size];
    const newAveragePrice = calculateAverage(newEntryPrices, newEntrySizes);
    const newTotalSize = newEntrySizes.reduce((sum, s) => sum + s, 0);
    const newRound = state.currentRound + 1;
    const newTier = getCurrentTier(
      newRound,
      this.config.tier1MaxRound,
      this.config.tier2MaxRound,
      this.config.tier3MaxRound
    );

    return {
      ...state,
      currentRound: newRound,
      currentTier: newTier,
      entryPrices: newEntryPrices,
      entrySizes: newEntrySizes,
      averagePrice: newAveragePrice,
      totalSize: newTotalSize,
      lastBuyPrice: price,
    };
  }

  resetState(): StrategyState {
    return {
      currentRound: 0,
      currentTier: 1,
      entryPrices: [],
      entrySizes: [],
      averagePrice: 0,
      totalSize: 0,
      lastBuyPrice: 0,
      trailingActive: false,
      peakPrice: 0,
      cycleStartTime: Date.now(),
    };
  }

  private getTierConfigs() {
    return {
      tier1: {
        maxRound: this.config.tier1MaxRound,
        amountMultiplier: this.config.tier1AmountMultiplier,
        drawdownMultiplier: this.config.tier1DrawdownMultiplier,
      },
      tier2: {
        maxRound: this.config.tier2MaxRound,
        amountMultiplier: this.config.tier2AmountMultiplier,
        drawdownMultiplier: this.config.tier2DrawdownMultiplier,
      },
      tier3: {
        maxRound: this.config.tier3MaxRound,
        amountMultiplier: this.config.tier3AmountMultiplier,
        drawdownMultiplier: this.config.tier3DrawdownMultiplier,
      },
      tier4: {
        maxRound: Infinity,
        amountMultiplier: this.config.tier4AmountMultiplier,
        drawdownMultiplier: this.config.tier4DrawdownMultiplier,
      },
    };
  }
}
