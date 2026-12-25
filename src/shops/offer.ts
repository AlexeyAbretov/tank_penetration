// Карточка и повторная проверка при клике получают один расчёт с текущим балансом.

import { shopPrice } from './shopPrice';

export function onceOffer(owned: boolean, cost: number, balance: number) {
  const price = shopPrice(cost);
  return { owned, price, open: !owned, canBuy: !owned && balance + 1e-9 >= price };
}

export function levelOffer(
  level: number,
  cost: number,
  balance: number,
  effect: (level: number) => number,
  limit = Infinity,
  locked = false,
) {
  const price = shopPrice(cost);
  const current = effect(level);
  const next = effect(level + 1);
  // Общий предел двух магазинов может остановить рост раньше собственного предела кнопки.
  const maxed = !locked && (level >= limit || current === next);
  const open = !locked && !maxed;
  return { level, price, current, next, locked, maxed, open, canBuy: open && balance + 1e-9 >= price };
}

export type LevelOffer = ReturnType<typeof levelOffer>;
