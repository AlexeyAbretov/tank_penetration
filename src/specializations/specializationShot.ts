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
  shellDamageMul: number;
  burstDamageMul: number;
  firstPierceChance: number;
  secondPierceChance: number;
  vehicleDamageMul: number;
  explodeAtEdge: boolean;
  critChance: number;
  critMul: number;
  bossCritMul: number;
  secondChance: number;
  spreadDeg: number;
  fireChance: number;
  splitChance: number;
  fragmentCount: number;
  fragmentDamageShare: number;
  fragmentRadius: number;
};

const EMPTY_SHOT: SpecializationShot = {
  radiusMul: 1,
  reloadMul: 1,
  directHitMul: 1,
  shellDamageMul: 1,
  burstDamageMul: 1,
  firstPierceChance: 0,
  secondPierceChance: 0,
  vehicleDamageMul: 1,
  explodeAtEdge: false,
  critChance: 0,
  critMul: 1,
  bossCritMul: 1,
  secondChance: 0,
  spreadDeg: 0,
  fireChance: 0,
  splitChance: 0,
  fragmentCount: 0,
  fragmentDamageShare: 0,
  fragmentRadius: 0,
};

export function specializationShot(owned: readonly OwnedSpecialization[]): SpecializationShot {
  const shot = { ...EMPTY_SHOT };
  for (const slot of owned) {
    if (slot.id === 'he') {
      const stats = rankStats('he', slot.rank);
      shot.radiusMul *= stats.radiusMul;
      shot.directHitMul *= stats.directHitMul;
    } else if (slot.id === 'incendiary') {
      const stats = rankStats('incendiary', slot.rank);
      shot.reloadMul *= stats.reloadMul;
      shot.fireChance = stats.fireChance;
    } else if (slot.id === 'armorPiercing') {
      const stats = rankStats('armorPiercing', slot.rank);
      shot.radiusMul *= stats.radiusMul;
      shot.firstPierceChance = stats.firstPierceChance;
      shot.secondPierceChance = stats.secondPierceChance;
      shot.vehicleDamageMul = stats.vehicleDamageMul;
      shot.explodeAtEdge = true;
    } else if (slot.id === 'crit') {
      const stats = rankStats('crit', slot.rank);
      shot.reloadMul *= stats.reloadMul;
      shot.critChance = stats.chance;
      shot.critMul = stats.multiplier;
      shot.bossCritMul = stats.bossMultiplier;
    } else if (slot.id === 'doubleShot') {
      const stats = rankStats('doubleShot', slot.rank);
      shot.reloadMul *= stats.reloadMul;
      shot.shellDamageMul *= stats.shellDamageMul;
      shot.secondChance = stats.secondChance;
      shot.spreadDeg = stats.spreadDeg;
    } else if (slot.id === 'cassette') {
      const stats = rankStats('cassette', slot.rank);
      shot.reloadMul *= stats.reloadMul;
      shot.burstDamageMul *= stats.burstDamageMul;
      shot.splitChance = stats.splitChance;
      shot.fragmentCount = stats.fragmentCount;
      shot.fragmentDamageShare = stats.fragmentDamageShare;
      shot.fragmentRadius = stats.fragmentRadius;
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

// Над полем урон уже со штрафом двойного выстрела и кассеты. Фугас режет только прямое попадание.
export function shotShellDamage(baseDamage: number, owned: readonly OwnedSpecialization[]): number {
  const shot = specializationShot(owned);
  return baseDamage * shot.shellDamageMul * shot.burstDamageMul;
}

// Над полем пробивание бронебойного — шанс первой цели, иначе остаётся шанс магазина.
export function shotPierceChance(baseChance: number, owned: readonly OwnedSpecialization[]): number {
  const chance = specializationShot(owned).firstPierceChance;
  return chance > 0 ? Math.round(chance * 100) : baseChance;
}

export function critMultiplier(shot: SpecializationShot, boss: boolean): number {
  return boss ? shot.bossCritMul : shot.critMul;
}

export function rollChance(chance: number, random: () => number = Math.random): boolean {
  return chance > 0 && random() < chance;
}

// Отклонение второго снаряда равномерно внутри ±spreadDeg.
export function spreadOffset(spreadDeg: number, random: () => number = Math.random): number {
  return ((random() * 2) - 1) * spreadDeg * (Math.PI / 180);
}

// Сколько целей снаряд ещё прошьёт. Бронебойный берёт первую по шансу ранга, купленный шанс может взять вторую.
export function pierceLeftForShot(
  shot: SpecializationShot,
  boughtPierce: boolean,
  random: () => number = Math.random,
): number {
  if (shot.firstPierceChance > 0) {
    const first = boughtPierce || rollChance(shot.firstPierceChance, random);
    if (!first) {
      return 0;
    }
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
  let raw = baseDamage * shot.shellDamageMul * shot.burstDamageMul;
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

// Осколок кассеты берёт долю урона снаряда. Штраф основного разрыва на него не действует.
export function fragmentHitRaw(
  baseDamage: number,
  shot: SpecializationShot,
  hit: { vehicle: boolean; boss: boolean; crit: boolean },
): number {
  let raw = baseDamage * shot.fragmentDamageShare;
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
