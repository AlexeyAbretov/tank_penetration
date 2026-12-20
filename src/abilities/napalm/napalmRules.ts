// Каждый магазин даёт свою часть времени горения и сокращения отката.
import { maxProgressCooldownLevel, maxShopCooldownLevel } from '../cooldown';

export const napalmRules = {
  shop: { cost: 500, damage: 10 },
  cooldownMs: 90_000,
  minCooldownMs: 30_000,
  cooldownStepMs: 1000,
  shopCutMsMax: 30_000,
  progressCutMsMax: 30_000,
  maxShopCooldownLevel(): number { return maxShopCooldownLevel(this); },
  maxProgressCooldownLevel(): number { return maxProgressCooldownLevel(this); },

  maxShopDurationLevel: 8,
  maxProgressDurationLevel: 6,
  durationFor(shop: number, progress: number): number {
    const levels = Math.min(shop, this.maxShopDurationLevel) + Math.min(progress, this.maxProgressDurationLevel);
    return 3000 + 500 * levels;
  },

  widthShare: 0.2,
  tickMs: 500,
  burnMs: 3000,
  burnShare: 0.5,
  scorchMs: 5000,
};
