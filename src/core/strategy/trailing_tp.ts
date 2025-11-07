import type { Logger } from 'pino';
import type { StrategyState, TriggerResult } from './types.js';
import type { StrategyConfig } from '../../sheets/types.js';

export class TrailingTakeProfit {
  constructor(
    private readonly config: StrategyConfig,
    _logger: Logger
  ) {}

  shouldActivateTrailing(
    state: StrategyState,
    currentPrice: number
  ): TriggerResult {
    if (!this.config.trailingProfitActive) {
      return { shouldTrigger: false, reason: 'Trailing TP not enabled' };
    }

    if (state.trailingActive) {
      return { shouldTrigger: false, reason: 'Trailing already active' };
    }

    if (state.averagePrice === 0) {
      return { shouldTrigger: false, reason: 'No average price' };
    }

    const tpThreshold = state.averagePrice * (1 + this.config.takeProfitPercent / 100);

    if (currentPrice >= tpThreshold) {
      return { 
        shouldTrigger: true, 
        reason: `Price ${currentPrice} >= TP threshold ${tpThreshold}` 
      };
    }

    return { 
      shouldTrigger: false, 
      reason: `Price ${currentPrice} < TP threshold ${tpThreshold}` 
    };
  }

  shouldExecuteFixedTP(
    state: StrategyState,
    currentPrice: number
  ): TriggerResult {
    if (this.config.trailingProfitActive) {
      return { shouldTrigger: false, reason: 'Trailing TP is active' };
    }

    if (state.averagePrice === 0) {
      return { shouldTrigger: false, reason: 'No average price' };
    }

    const tpThreshold = state.averagePrice * (1 + this.config.takeProfitPercent / 100);

    if (currentPrice >= tpThreshold) {
      return { 
        shouldTrigger: true, 
        reason: `Price ${currentPrice} >= fixed TP ${tpThreshold}` 
      };
    }

    return { 
      shouldTrigger: false, 
      reason: `Price ${currentPrice} < fixed TP ${tpThreshold}` 
    };
  }

  shouldExecuteTrailingStop(
    state: StrategyState,
    currentPrice: number
  ): TriggerResult {
    if (!state.trailingActive) {
      return { shouldTrigger: false, reason: 'Trailing not active' };
    }

    if (state.peakPrice === 0) {
      return { shouldTrigger: false, reason: 'No peak price recorded' };
    }

    const tpThreshold = state.averagePrice * (1 + this.config.takeProfitPercent / 100);
    const trailingFloor = Math.max(
      tpThreshold,
      state.peakPrice * (1 - this.config.trailingDropPercent / 100)
    );

    if (currentPrice <= trailingFloor) {
      return { 
        shouldTrigger: true, 
        reason: `Price ${currentPrice} <= trailing floor ${trailingFloor}` 
      };
    }

    return { 
      shouldTrigger: false, 
      reason: `Price ${currentPrice} > trailing floor ${trailingFloor}` 
    };
  }

  updatePeakPrice(state: StrategyState, currentPrice: number): StrategyState {
    if (!state.trailingActive) {
      return state;
    }

    if (currentPrice > state.peakPrice) {
      return {
        ...state,
        peakPrice: currentPrice,
      };
    }

    return state;
  }

  activateTrailing(state: StrategyState, currentPrice: number): StrategyState {
    return {
      ...state,
      trailingActive: true,
      peakPrice: currentPrice,
    };
  }
}
