// Цена и длительность оглушения ЭМИ на карточке и в момент покупки.

import { EmpFlashAbilityConfig as emp } from '@/abilities/EmpFlashAbility/EmpFlashAbilityConfig';
import { shopPrice } from '@/shopPrice';

// Постоянная прибавка меняет длительность, но не цену и предел покупок партии.
export function waveEmpStunOffer(
  shop: Readonly<{ empOwned: boolean; empStunLevel: number }>,
  progressLevel: number,
  coins: number,
) {
  const level = shop.empStunLevel;
  const price = shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  const currentMs = emp.stunFor(level, progressLevel);
  const nextMs = emp.stunFor(level + 1, progressLevel);
  const locked = !shop.empOwned;
  const maxed = !locked && (level >= emp.maxShopStunLevel() || nextMs <= currentMs);
  const open = !locked && !maxed;
  return { level, price, currentMs, nextMs, locked, maxed, open, canBuy: open && coins >= price };
}

// После поражения карточка показывает оглушение на старте следующей партии.
export function progressEmpStunOffer(progress: Readonly<{ empStun: number; score: number }>) {
  const level = progress.empStun;
  const price = shopPrice(500 + Math.max(0, level) * 500);
  const currentMs = emp.stunFor(0, level);
  const nextMs = emp.stunFor(0, level + 1);
  const maxed = level >= emp.maxProgressStunLevel() || nextMs <= currentMs;
  return { level, price, currentMs, nextMs, maxed, open: !maxed, canBuy: !maxed && progress.score >= price };
}
