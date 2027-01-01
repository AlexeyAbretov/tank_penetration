// Эффекты и пределы улучшений танка для обоих магазинов, боя и HUD.
import { shellCrossPx } from './tankGeometry';

// Базовый урон передаёт вызывающий код, чтобы танк не зависел от класса врага.
export function shellDamageFor(base: number, shopLevel: number, progressLevel: number): number {
  return base + shopLevel + progressLevel;
}

const baseFireDelay = 1000;
const minFireDelay = 200;
// Прогресс-магазин снимает перезарядку только до 0.50 с.
const minProgressFireDelay = 500;
const fireRateStep = 20;
// Постоянная скорость из магазина между проигрышами: −0.01 с за уровень.
const progressSpeedStepMs = 10;

export const maxProgressSpeedLevel = (baseFireDelay - minProgressFireDelay) / progressSpeedStepMs;

// Прогресс не уводит перезарядку ниже 0.50 с, даже если в сохранении уровень выше нового потолка.
function progressCutMs(progressSpeed: number): number {
  const cut = Math.max(0, Math.round(progressSpeed)) * progressSpeedStepMs;
  return Math.min(cut, baseFireDelay - minProgressFireDelay);
}

// Магазин между волнами добивает остаток до 0.20 с. Прогресс сам останавливается на 0.50 с.
export function maxFireRateLevel(progressLevel: number): number {
  const room = baseFireDelay - progressCutMs(progressLevel) - minFireDelay;
  return Math.max(0, Math.floor(room / fireRateStep));
}

export function fireDelayFor(level: number, progressSpeed: number): number {
  const progressCut = progressCutMs(progressSpeed);
  const maxShop = maxFireRateLevel(progressSpeed);
  const capped = Math.min(Math.max(0, Math.round(level)), maxShop);
  // Шаг партии 0,02 с, шаг прогресса 0,01 с. На потолке остаток короче шага
  // всё равно добирается до 0,20 с, иначе кнопка пишет «максимум» на 0,21 с.
  if (maxShop > 0 && capped >= maxShop) {
    return minFireDelay;
  }
  return Math.max(minFireDelay, baseFireDelay - capped * fireRateStep - progressCut);
}

// Полёт до правого края поля 1280 при ровном стволе. Без покупок это 2 с.
const baseFlightMs = 2000;
// Магазин партии добивает полёт до 0,40 с. Прогресс сам останавливается на 0,60 с.
const minFlightMs = 400;
const minProgressFlightMs = 600;
// Оба магазина снимают по 0,10 с за уровень.
const flightStepMs = 100;

export const maxProgressFlightLevel = (baseFlightMs - minProgressFlightMs) / flightStepMs;

// Прогресс не уводит полёт ниже 0,60 с, даже если в сохранении уровень выше нового потолка.
function progressFlightCutMs(progressLevel: number): number {
  const cut = Math.max(0, Math.round(progressLevel)) * flightStepMs;
  return Math.min(cut, baseFlightMs - minProgressFlightMs);
}

// Магазин между волнами добивает остаток до 0,40 с. Прогресс сам останавливается на 0,60 с.
export function maxShopFlightLevel(progressLevel: number): number {
  const room = baseFlightMs - progressFlightCutMs(progressLevel) - minFlightMs;
  return Math.max(0, Math.floor(room / flightStepMs));
}

export function flightMsFor(level: number, progressLevel: number): number {
  const progressCut = progressFlightCutMs(progressLevel);
  const maxShop = maxShopFlightLevel(progressLevel);
  const capped = Math.min(Math.max(0, Math.round(level)), maxShop);
  return Math.max(minFlightMs, baseFlightMs - capped * flightStepMs - progressCut);
}

// Пиксели в секунду за тот же отрезок, что shellCrossPx, за время flightMsFor.
export function shellSpeedFor(level: number, progressLevel: number): number {
  return (shellCrossPx() * 1000) / flightMsFor(level, progressLevel);
}

// Радиус взрыва снаряда без покупок. Уровень магазина и прогресса прибавляет blastRadiusPerLevel.
export const baseBlastRadius = 10;
const blastRadiusPerLevel = 2;
// Сумма уровней магазина и прогресса не выше 27: радиус тогда 64. Прогресс сам не выше 16.
export const maxBlastLevel = 27;
export const maxProgressBlastLevel = 16;

// Магазин между волнами добивает остаток до общего потолка.
export function maxShopBlastLevel(progressLevel: number): number {
  return Math.max(0, maxBlastLevel - progressLevel);
}

export function blastRadiusFor(shopLevel: number, progressLevel = 0): number {
  const capped = Math.min(Math.max(0, Math.round(shopLevel + progressLevel)), maxBlastLevel);
  return baseBlastRadius + capped * blastRadiusPerLevel;
}

// Снаряд без покупок врагов не толкает. Магазин волны даёт +3 px за уровень, прогресс — +1.
// Сумма не выше 100. Прогресс сам не выше 50.
const shopKnockbackPerLevel = 3;
const progressKnockbackPerLevel = 1;
const maxKnockbackPx = 100;
export const maxProgressKnockbackLevel = 50;

// Магазин между волнами добивает остаток до общего потолка шагами по 3 px.
export function maxShopKnockbackLevel(progressLevel: number): number {
  const room = maxKnockbackPx - progressLevel * progressKnockbackPerLevel;
  return Math.max(0, Math.floor(room / shopKnockbackPerLevel));
}

export function knockbackPxFor(shopLevel: number, progressLevel: number): number {
  const shop = Math.max(0, Math.round(shopLevel)) * shopKnockbackPerLevel;
  const progress = Math.max(0, Math.round(progressLevel)) * progressKnockbackPerLevel;
  return Math.min(maxKnockbackPx, shop + progress);
}

// Шанс поглотить чужой патрон или снаряд, в процентах. 0 — каждый наносит урон.
// Один уровень — один процент, выше 30 прогресс не ставит.
// Очередь не делит один бросок: шанс кидают на каждый выстрел отдельно.
export const maxAbsorbChance = 30;

export function absorbChanceFor(level: number): number {
  return Math.min(maxAbsorbChance, Math.max(0, Math.round(level)));
}

// Башня без покупок. Мышь и автонаведение берут одну скорость.
export const aimSpeedDeg = 5;
// Магазин волны прибавляет 1°/с и добивает до 60.
const aimSpeedShopStep = 1;
const maxAimSpeedDeg = 60;
// Магазин очков прибавляет 1°/с и сам останавливается на 25.
const aimSpeedProgressStep = 1;
const maxProgressAimSpeedDeg = 25;

export const maxProgressAimSpeedLevel = (maxProgressAimSpeedDeg - aimSpeedDeg) / aimSpeedProgressStep;

// Прогресс не поднимает поворот выше 25°/с, даже если в сохранении уровень больше.
function progressAimAdd(progressLevel: number): number {
  const level = Number.isFinite(progressLevel) ? progressLevel : 0;
  const add = Math.max(0, Math.round(level)) * aimSpeedProgressStep;
  return Math.min(add, maxProgressAimSpeedDeg - aimSpeedDeg);
}

// Магазин волны добивает остаток до 60°/с. Прогресс сам останавливается на 25°/с.
export function maxShopAimSpeedLevel(progressLevel: number): number {
  const room = maxAimSpeedDeg - aimSpeedDeg - progressAimAdd(progressLevel);
  return Math.max(0, Math.ceil(room / aimSpeedShopStep));
}

export function aimSpeedFor(shopLevel: number, progressLevel: number): number {
  const progressAdd = progressAimAdd(progressLevel);
  const maxShop = maxShopAimSpeedLevel(progressLevel);
  const shop = Number.isFinite(shopLevel) ? shopLevel : 0;
  const capped = Math.min(Math.max(0, Math.round(shop)), maxShop);
  const room = maxAimSpeedDeg - aimSpeedDeg - progressAdd;
  const shopAdd = maxShop > 0 && capped >= maxShop ? room : capped * aimSpeedShopStep;
  return aimSpeedDeg + progressAdd + shopAdd;
}
