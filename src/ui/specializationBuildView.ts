// Карточка сборки: имена, проценты ранга и строка «сейчас» уже с покупками магазина.
import { t } from '@/locale';
import type { OwnedSpecialization } from '@/specializations/specializationRules';
import { incendiaryPatchRadius, incendiaryTickDamage, rankStats } from '@/specializations/specializationRules';
import {
  shotBlastRadius,
  shotReloadMs,
  shotShellDamage,
} from '@/specializations/specializationShot';
import { mul, pct, rankLines, seconds, type SpecializationChoiceLine } from './specializationChoiceView';

export type TankShotBase = {
  damage: number;
  blastRadius: number;
  pierceChance: number;
  fireDelayMs: number;
};

export type SpecializationBuildSlotView = {
  id: OwnedSpecialization['id'];
  name: string;
  rank: string;
  lines: SpecializationChoiceLine[];
  now: string;
};

export type SpecializationBuildView = {
  title: string;
  slots: SpecializationBuildSlotView[];
};

export function specializationBuildView(
  owned: readonly OwnedSpecialization[],
  base: TankShotBase,
): SpecializationBuildView {
  const copy = t().specialization;
  return {
    title: t().hud.build,
    slots: owned.map((slot) => ({
      id: slot.id,
      name: copy.names[slot.id],
      rank: copy.rank(slot.rank),
      lines: rankLines(slot.id, slot.rank),
      now: copy.now(nowLine(slot, owned, base)),
    })),
  };
}

function nowLine(
  slot: OwnedSpecialization,
  owned: readonly OwnedSpecialization[],
  base: TankShotBase,
): string {
  const copy = t().specialization;
  const blast = shotBlastRadius(base.blastRadius, owned);
  const reload = (shotReloadMs(base.fireDelayMs, owned) / 1000).toFixed(2);
  const shell = shownDamage(shotShellDamage(base.damage, owned));
  if (slot.id === 'he') {
    const direct = shownDamage(shotShellDamage(base.damage, owned) * rankStats('he', slot.rank).directHitMul);
    return copy.nowHe(blast, direct);
  }
  if (slot.id === 'armorPiercing') {
    return copy.nowArmor(blast, pct(rankStats('armorPiercing', slot.rank).firstPierceChance));
  }
  if (slot.id === 'incendiary') {
    const stats = rankStats('incendiary', slot.rank);
    return copy.nowIncendiary(
      pct(stats.fireChance),
      seconds(stats.burnMs),
      incendiaryPatchRadius(blast, slot.rank),
      shownDamage(incendiaryTickDamage(shotShellDamage(base.damage, owned), slot.rank)),
    );
  }
  if (slot.id === 'doubleShot') {
    return copy.nowDouble(shell, reload);
  }
  if (slot.id === 'crit') {
    const stats = rankStats('crit', slot.rank);
    return copy.nowCrit(pct(stats.chance), mul(stats.multiplier), reload);
  }
  return copy.nowCassette(shell, reload);
}

// Подпись урона: до сотых, без хвоста двоичной дроби вроде 13.600000000000001.
export function shownDamage(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}
