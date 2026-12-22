// Готовые числа выстрела из сборки. Танк считает базу, этот модуль даёт множители ранга.
import {
  applyBlastRadius,
  applyReloadMs,
  rankStats,
  takeAccumulatedDamage,
  type OwnedSpecialization,
} from './specializationRules';

export type SpecializationShot = {
  radiusMul: number;
  reloadMul: number;
  directHitMul: number;
  alwaysFirstPierce: boolean;
  secondPierceChance: number;
  vehicleDamageMul: number;
  explodeAtEdge: boolean;
  critChance: number;
  critMul: number;
  bossCritMul: number;
};

const EMPTY_SHOT: SpecializationShot = {
  radiusMul: 1,
  reloadMul: 1,
  directHitMul: 1,
  alwaysFirstPierce: false,
  secondPierceChance: 0,
  vehicleDamageMul: 1,
  explodeAtEdge: false,
  critChance: 0,
  critMul: 1,
  bossCritMul: 1,
};

// Пока в бою только фугас, бронебойный и крит. Остальные слоты множители выстрела не меняют.
export function specializationShot(owned: readonly OwnedSpecialization[]): SpecializationShot {
  const shot = { ...EMPTY_SHOT };
  for (const slot of owned) {
    if (slot.id === 'he') {
      const stats = rankStats('he', slot.rank);
      shot.radiusMul *= stats.radiusMul;
      shot.directHitMul *= stats.directHitMul;
    } else if (slot.id === 'armorPiercing') {
      const stats = rankStats('armorPiercing', slot.rank);
      shot.radiusMul *= stats.radiusMul;
      shot.alwaysFirstPierce = true;
      shot.secondPierceChance = stats.secondPierceChance;
      shot.vehicleDamageMul = stats.vehicleDamageMul;
      shot.explodeAtEdge = true;
    } else if (slot.id === 'crit') {
      const stats = rankStats('crit', slot.rank);
      shot.reloadMul *= stats.reloadMul;
      shot.critChance = stats.chance;
      shot.critMul = stats.multiplier;
      shot.bossCritMul = stats.bossMultiplier;
    }
  }
  return shot;
}

export function shotBlastRadius(baseRadius: number, owned: readonly OwnedSpecialization[]): number {
  return applyBlastRadius(baseRadius, specializationShot(owned).radiusMul);
}

export function shotReloadMs(baseDelayMs: number, owned: readonly OwnedSpecialization[]): number {
  return applyReloadMs(baseDelayMs, specializationShot(owned).reloadMul);
}

// Над полем пробивание бронебойного — первая цель всегда, иначе остаётся шанс магазина.
export function shotPierceChance(baseChance: number, owned: readonly OwnedSpecialization[]): number {
  return specializationShot(owned).alwaysFirstPierce ? 100 : baseChance;
}

export function critMultiplier(shot: SpecializationShot, boss: boolean): number {
  return boss ? shot.bossCritMul : shot.critMul;
}

export function rollChance(chance: number, random: () => number = Math.random): boolean {
  return chance > 0 && random() < chance;
}

// Сколько целей снаряд ещё прошьёт. Бронебойный всегда берёт первую, купленный шанс может взять вторую.
export function pierceLeftForShot(
  shot: SpecializationShot,
  boughtPierce: boolean,
  random: () => number = Math.random,
): number {
  if (shot.alwaysFirstPierce) {
    const second = boughtPierce || rollChance(shot.secondPierceChance, random);
    return second ? 2 : 1;
  }
  return boughtPierce ? 1 : 0;
}

export function shellHitRaw(
  baseDamage: number,
  shot: SpecializationShot,
  hit: { direct: boolean; vehicle: boolean; boss: boolean; crit: boolean },
): number {
  let raw = baseDamage;
  if (hit.direct) {
    raw *= shot.directHitMul;
  }
  if (hit.vehicle) {
    raw *= shot.vehicleDamageMul;
  }
  if (hit.crit) {
    raw *= critMultiplier(shot, hit.boss);
  }
  return raw;
}

export function takeShellDamage(
  raw: number,
  remainder: number,
): { damage: number; remainder: number } {
  return takeAccumulatedDamage(raw, remainder);
}
