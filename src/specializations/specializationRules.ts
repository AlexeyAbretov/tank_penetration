// Правила специализаций без Phaser: ранги, запрещённые пары, сбор карточек и округление выстрела.
import {
  FIRST_SPECIALIZATION_WAVE,
  MAX_SPECIALIZATION_RANK,
  OFFERED_SPECIALIZATION_IDS,
  SPECIALIZATION_CHOICE_EVERY,
  SPECIALIZATION_IDS,
  SPECIALIZATION_SLOT_COUNT,
  isSpecializationRank,
  type SpecializationId,
  type SpecializationRank,
} from './specializationIds';

export type OwnedSpecialization = {
  id: SpecializationId;
  rank: SpecializationRank;
};

export type HeRankStats = {
  radiusMul: number;
  directHitMul: number;
};

export type ArmorPiercingRankStats = {
  radiusMul: number;
  firstPierceChance: number;
  secondPierceChance: number;
  vehicleDamageMul: number;
};

export type IncendiaryRankStats = {
  fireChance: number;
  burnMs: number;
  patchRadiusMul: number;
  reloadMul: number;
  fireShare: number;
};

export type DoubleShotRankStats = {
  secondChance: number;
  shellDamageMul: number;
  spreadDeg: number;
  reloadMul: number;
};

export type CritRankStats = {
  chance: number;
  multiplier: number;
  reloadMul: number;
  bossMultiplier: number;
};

export type CassetteRankStats = {
  splitChance: number;
  fragmentCount: number;
  burstDamageMul: number;
  fragmentDamageShare: number;
  fragmentRadius: number;
  reloadMul: number;
};

export type SpecializationRankStats = {
  he: HeRankStats;
  armorPiercing: ArmorPiercingRankStats;
  incendiary: IncendiaryRankStats;
  doubleShot: DoubleShotRankStats;
  crit: CritRankStats;
  cassette: CassetteRankStats;
};

export type NewSpecializationOffer = {
  kind: 'pick';
  ids: SpecializationId[];
};

export type UpgradeSpecializationOffer = {
  kind: 'upgrade';
  cards: { id: SpecializationId; rank: SpecializationRank; nextRank: SpecializationRank }[];
};

export type SpecializationOffer = NewSpecializationOffer | UpgradeSpecializationOffer;

// Пол радиуса новый: магазин радиус только растит. Полы перезарядки и полёта совпадают с танком.
export const MIN_SPECIALIZATION_RADIUS = 6;
export const MIN_SPECIALIZATION_RELOAD_MS = 200;
export const MIN_SPECIALIZATION_FLIGHT_MS = 400;

export const DOUBLE_SHOT_GAP_MS = 80;
export const CASSETTE_FAN_DEG = 18;
export const CASSETTE_FLIGHT_MIN_PX = 90;
export const CASSETTE_FLIGHT_MAX_PX = 130;
export const NEW_SPECIALIZATION_OFFER_COUNT = 3;

// Запреты первой версии. Пары со скорострельной пушкой и рикошетом появятся вместе с этими идентификаторами.
const FORBIDDEN_PAIRS: ReadonlyArray<readonly [SpecializationId, SpecializationId]> = [
  ['doubleShot', 'cassette'],
  ['he', 'armorPiercing'],
];

const HE_RANKS: Record<SpecializationRank, HeRankStats> = {
  1: { radiusMul: 1.05, directHitMul: 0.80 },
  2: { radiusMul: 1.11, directHitMul: 0.84 },
  3: { radiusMul: 1.18, directHitMul: 0.88 },
  4: { radiusMul: 1.24, directHitMul: 0.92 },
  5: { radiusMul: 1.30, directHitMul: 0.95 },
};

const ARMOR_PIERCING_RANKS: Record<SpecializationRank, ArmorPiercingRankStats> = {
  1: { radiusMul: 0.65, firstPierceChance: 0.20, secondPierceChance: 0, vehicleDamageMul: 1 },
  2: { radiusMul: 0.72, firstPierceChance: 0.40, secondPierceChance: 0.15, vehicleDamageMul: 1 },
  3: { radiusMul: 0.78, firstPierceChance: 0.60, secondPierceChance: 0.25, vehicleDamageMul: 1 },
  4: { radiusMul: 0.84, firstPierceChance: 0.80, secondPierceChance: 0.35, vehicleDamageMul: 1 },
  5: { radiusMul: 0.90, firstPierceChance: 1.00, secondPierceChance: 0.50, vehicleDamageMul: 1.10 },
};

const INCENDIARY_RANKS: Record<SpecializationRank, IncendiaryRankStats> = {
  1: { fireChance: 0.10, burnMs: 2000, patchRadiusMul: 0.70, reloadMul: 1.15, fireShare: 0.20 },
  2: { fireChance: 0.18, burnMs: 2500, patchRadiusMul: 0.80, reloadMul: 1.12, fireShare: 0.20 },
  3: { fireChance: 0.25, burnMs: 3000, patchRadiusMul: 0.90, reloadMul: 1.09, fireShare: 0.20 },
  4: { fireChance: 0.33, burnMs: 3500, patchRadiusMul: 1.00, reloadMul: 1.06, fireShare: 0.20 },
  5: { fireChance: 0.40, burnMs: 4000, patchRadiusMul: 1.10, reloadMul: 1.03, fireShare: 0.25 },
};

// Штраф перезарядки двойного выстрела ранги не снимают.
const DOUBLE_SHOT_RANKS: Record<SpecializationRank, DoubleShotRankStats> = {
  1: { secondChance: 0.30, shellDamageMul: 0.75, spreadDeg: 4, reloadMul: 1.80 },
  2: { secondChance: 0.40, shellDamageMul: 0.80, spreadDeg: 3, reloadMul: 1.80 },
  3: { secondChance: 0.50, shellDamageMul: 0.84, spreadDeg: 3, reloadMul: 1.80 },
  4: { secondChance: 0.60, shellDamageMul: 0.88, spreadDeg: 2, reloadMul: 1.80 },
  5: { secondChance: 0.70, shellDamageMul: 0.92, spreadDeg: 2, reloadMul: 1.80 },
};

const CRIT_RANKS: Record<SpecializationRank, CritRankStats> = {
  1: { chance: 0.20, multiplier: 2.5, reloadMul: 1.10, bossMultiplier: 2.5 },
  2: { chance: 0.24, multiplier: 2.6, reloadMul: 1.08, bossMultiplier: 2.6 },
  3: { chance: 0.28, multiplier: 2.8, reloadMul: 1.06, bossMultiplier: 2.8 },
  4: { chance: 0.32, multiplier: 3.0, reloadMul: 1.04, bossMultiplier: 3.0 },
  5: { chance: 0.36, multiplier: 3.0, reloadMul: 1.02, bossMultiplier: 3.3 },
};

// Штраф перезарядки кассеты ранги не снимают.
const CASSETTE_RANKS: Record<SpecializationRank, CassetteRankStats> = {
  1: { splitChance: 0.10, fragmentCount: 3, burstDamageMul: 0.80, fragmentDamageShare: 0.30, fragmentRadius: 6, reloadMul: 1.60 },
  2: { splitChance: 0.23, fragmentCount: 3, burstDamageMul: 0.84, fragmentDamageShare: 0.34, fragmentRadius: 6, reloadMul: 1.60 },
  3: { splitChance: 0.35, fragmentCount: 4, burstDamageMul: 0.88, fragmentDamageShare: 0.36, fragmentRadius: 7, reloadMul: 1.60 },
  4: { splitChance: 0.48, fragmentCount: 4, burstDamageMul: 0.92, fragmentDamageShare: 0.40, fragmentRadius: 7, reloadMul: 1.60 },
  5: { splitChance: 0.60, fragmentCount: 5, burstDamageMul: 0.95, fragmentDamageShare: 0.45, fragmentRadius: 8, reloadMul: 1.60 },
};

const RANK_TABLE: { [K in SpecializationId]: Record<SpecializationRank, SpecializationRankStats[K]> } = {
  he: HE_RANKS,
  armorPiercing: ARMOR_PIERCING_RANKS,
  incendiary: INCENDIARY_RANKS,
  doubleShot: DOUBLE_SHOT_RANKS,
  crit: CRIT_RANKS,
  cassette: CASSETTE_RANKS,
};

export function rankStats<K extends SpecializationId>(
  id: K,
  rank: SpecializationRank,
): SpecializationRankStats[K] {
  return RANK_TABLE[id][rank];
}

export function compatible(a: SpecializationId, b: SpecializationId): boolean {
  if (a === b) {
    return false;
  }
  return !FORBIDDEN_PAIRS.some(([left, right]) =>
    (left === a && right === b) || (left === b && right === a));
}

export function isSpecializationChoiceWave(wave: number): boolean {
  return Number.isInteger(wave)
    && wave >= FIRST_SPECIALIZATION_WAVE
    && wave % SPECIALIZATION_CHOICE_EVERY === 0;
}

// Ближайшее целое, половина вверх. Для урона без накопления остатка результат не ниже 1.
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

export function roundDamage(value: number): number {
  return Math.max(1, roundHalfUp(value));
}

// Удар специализации целый: дробный остаток переходит в следующий удар, как у напалма.
export function takeAccumulatedDamage(
  raw: number,
  remainder: number,
): { damage: number; remainder: number } {
  const total = raw + remainder;
  const damage = Math.floor(total);
  return { damage, remainder: total - damage };
}

export function applyBlastRadius(radius: number, multiplier: number): number {
  return Math.max(MIN_SPECIALIZATION_RADIUS, roundHalfUp(radius * multiplier));
}

export function applyReloadMs(delayMs: number, multiplier: number): number {
  return Math.max(MIN_SPECIALIZATION_RELOAD_MS, roundHalfUp(delayMs * multiplier));
}

export function applyFlightMs(flightMs: number, multiplier: number): number {
  return Math.max(MIN_SPECIALIZATION_FLIGHT_MS, roundHalfUp(flightMs * multiplier));
}

// Огонь в секунду: вверх от доли урона снаряда, не меньше 1.
export function incendiaryTickDamage(shellDamage: number, rank: SpecializationRank): number {
  return Math.max(1, Math.ceil(shellDamage * rankStats('incendiary', rank).fireShare));
}

// Пятно берёт долю уже посчитанного радиуса взрыва, в том числе после фугаса.
export function incendiaryPatchRadius(blastRadius: number, rank: SpecializationRank): number {
  return Math.max(1, roundHalfUp(blastRadius * rankStats('incendiary', rank).patchRadiusMul));
}

export const INCENDIARY_TICK_MS = 1000;

export function remainingCompatible(owned: readonly OwnedSpecialization[]): SpecializationId[] {
  const taken = new Set(owned.map((slot) => slot.id));
  return SPECIALIZATION_IDS.filter((id) => {
    if (taken.has(id)) {
      return false;
    }
    return owned.every((slot) => compatible(slot.id, id));
  });
}

// Карточки берутся из специализаций, которые уже меняют выстрел, а не из всего списка идентификаторов.
export function offeredCompatible(owned: readonly OwnedSpecialization[]): SpecializationId[] {
  const offered = new Set<SpecializationId>(OFFERED_SPECIALIZATION_IDS);
  return remainingCompatible(owned).filter((id) => offered.has(id));
}

export function currentOfferPool(): SpecializationId[] {
  return [...OFFERED_SPECIALIZATION_IDS];
}

export function sameOfferPool(saved: unknown): boolean {
  // Старая запись пула не писала: набор тогда сверяем только по самим карточкам.
  if (saved === undefined || saved === null) {
    return true;
  }
  if (!Array.isArray(saved) || saved.length !== OFFERED_SPECIALIZATION_IDS.length) {
    return false;
  }
  return OFFERED_SPECIALIZATION_IDS.every((id, index) => saved[index] === id);
}

export function specializationOffer(
  wave: number,
  owned: readonly OwnedSpecialization[],
  random: () => number,
): SpecializationOffer | null {
  if (!isSpecializationChoiceWave(wave)) {
    return null;
  }
  return offerForOwned(owned, random);
}

// Сцена и дебаг собирают карточки по текущей сборке, без повторной проверки номера волны.
export function offerForOwned(
  owned: readonly OwnedSpecialization[],
  random: () => number,
): SpecializationOffer | null {
  if (owned.length >= SPECIALIZATION_SLOT_COUNT) {
    return upgradeOffer(owned);
  }
  const pool = offeredCompatible(owned);
  if (pool.length === 0) {
    return null;
  }
  const ids = shuffled(pool, random).slice(0, NEW_SPECIALIZATION_OFFER_COUNT);
  return { kind: 'pick', ids };
}

function upgradeOffer(owned: readonly OwnedSpecialization[]): UpgradeSpecializationOffer | null {
  const cards = owned
    .filter((slot) => slot.rank < MAX_SPECIALIZATION_RANK)
    .map((slot) => ({
      id: slot.id,
      rank: slot.rank,
      nextRank: (slot.rank + 1) as SpecializationRank,
    }));
  // Потолок: обе специализации уже пятого ранга, выбора больше нет.
  if (cards.length === 0) {
    return null;
  }
  return { kind: 'upgrade', cards };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    const swap = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = swap;
  }
  return copy;
}

export function nextRank(rank: SpecializationRank): SpecializationRank | null {
  if (!isSpecializationRank(rank) || rank >= MAX_SPECIALIZATION_RANK) {
    return null;
  }
  return (rank + 1) as SpecializationRank;
}

// Веер кассеты смотрит по полёту: середина вперёд, соседние лучи через 18°.
export function cassetteFanAngles(count: number, flightAngle: number): number[] {
  const step = (CASSETTE_FAN_DEG * Math.PI) / 180;
  const start = -((count - 1) / 2) * step;
  return Array.from({ length: count }, (_, index) => flightAngle + start + index * step);
}
