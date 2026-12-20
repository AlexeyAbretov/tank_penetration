// Покупка импульса, улучшения перезарядки и проход фронта по полю.

import { maxProgressCooldownLevel, maxShopCooldownLevel } from '../cooldown';

export const pushRules = {
  shop: { cost: 500 },
  cooldownMs: 180_000,
  minCooldownMs: 120_000,
  cooldownStepMs: 1_000,
  shopCutMsMax: 60_000,
  progressCutMsMax: 30_000,
  maxShopCooldownLevel(progressLevel: number): number {
    return maxShopCooldownLevel(this, progressLevel);
  },
  maxProgressCooldownLevel(): number {
    return maxProgressCooldownLevel(this);
  },
  autoHalf: 5,
  autoQuarter: 3,
  sweepMs: 420,
  pushMs: 240,
};
