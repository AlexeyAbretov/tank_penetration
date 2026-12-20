// Числа ЭМИ. Урона нет: вспышка только держит живых и рвёт уже летящие ракеты.
// Здесь считаем длительность оглушения и задаём пределы для общей формулы отката.

import { maxProgressCooldownLevel, maxShopCooldownLevel, type CooldownConfig } from '../cooldown';

export const empRules: CooldownConfig & {
  stunMs: number;
  stunStepMs: number;
  shopStunAddMsMax: number;
  progressStunAddMsMax: number;
  shop: { cost: number };
  maxShopCooldownLevel: () => number;
  maxProgressCooldownLevel: () => number;
  maxShopStunLevel: () => number;
  maxProgressStunLevel: () => number;
  stunFor: (shopLevel: number, progressLevel: number) => number;
} = {
  minCooldownMs: 60_000,
  cooldownStepMs: 1_000,
  shopCutMsMax: 60_000,
  progressCutMsMax: 60_000,
  cooldownMs: 3 * 60_000,

  // Без покупок пехота и техника стоят две секунды. Вместе магазины не дольше трёх.
  stunMs: 2_000,
  stunStepMs: 100,
  shopStunAddMsMax: 500,
  progressStunAddMsMax: 500,

  shop: {
    cost: 100,
  },

  maxShopCooldownLevel(): number {
    return maxShopCooldownLevel(this);
  },

  maxProgressCooldownLevel(): number {
    return maxProgressCooldownLevel(this);
  },

  maxShopStunLevel(): number {
    return empRules.shopStunAddMsMax / empRules.stunStepMs;
  },

  maxProgressStunLevel(): number {
    return empRules.progressStunAddMsMax / empRules.stunStepMs;
  },

  stunFor(shopLevel: number, progressLevel: number): number {
    const shopAdd = Math.min(
      empRules.shopStunAddMsMax,
      Math.max(0, Math.round(shopLevel)) * empRules.stunStepMs,
    );
    const progressAdd = Math.min(
      empRules.progressStunAddMsMax,
      Math.max(0, Math.round(progressLevel)) * empRules.stunStepMs,
    );
    return empRules.stunMs + shopAdd + progressAdd;
  },
};
