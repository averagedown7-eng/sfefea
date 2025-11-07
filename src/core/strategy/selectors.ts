import type { TierConfig } from './types.js';

export function getCurrentTier(
  round: number,
  tier1MaxRound: number,
  tier2MaxRound: number,
  tier3MaxRound: number
): number {
  if (round <= tier1MaxRound) return 1;
  if (round <= tier2MaxRound) return 2;
  if (round <= tier3MaxRound) return 3;
  return 4;
}

export function getTierConfig(
  tier: number,
  configs: {
    tier1: TierConfig;
    tier2: TierConfig;
    tier3: TierConfig;
    tier4: TierConfig;
  }
): TierConfig {
  switch (tier) {
    case 1:
      return configs.tier1;
    case 2:
      return configs.tier2;
    case 3:
      return configs.tier3;
    case 4:
      return configs.tier4;
    default:
      return configs.tier1;
  }
}

export function calculateNextRoundSize(
  lastSize: number,
  tierConfig: TierConfig
): number {
  return lastSize * tierConfig.amountMultiplier;
}

export function calculateDrawdownThreshold(
  lastPrice: number,
  baseDrawdownPercent: number,
  tierConfig: TierConfig
): number {
  const adjustedDrawdown = baseDrawdownPercent * tierConfig.drawdownMultiplier;
  return lastPrice * (1 - adjustedDrawdown / 100);
}
