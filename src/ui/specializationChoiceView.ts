// Карточки выбора после босса: окно получает уже готовые имя, ранг и столбцы чисел.
import { t } from '@/locale';
import type { SpecializationId, SpecializationRank } from '@/specializations/specializationIds';
import {
  rankStats,
  type SpecializationOffer,
} from '@/specializations/specializationRules';

export type SpecializationChoiceLine = {
  label: string;
  now: string;
  next?: string;
};

export type SpecializationChoiceCard = {
  id: SpecializationId;
  name: string;
  rank: string;
  lines: SpecializationChoiceLine[];
};

export type SpecializationChoiceView = {
  title: string;
  decline: string;
  cards: SpecializationChoiceCard[];
};

export function specializationChoiceView(offer: SpecializationOffer): SpecializationChoiceView {
  const copy = t().specialization;
  if (offer.kind === 'pick') {
    return {
      title: copy.title,
      decline: copy.decline,
      cards: offer.ids.map((id) => ({
        id,
        name: copy.names[id],
        rank: copy.rank(1),
        lines: rankLines(id, 1),
      })),
    };
  }
  return {
    title: copy.upgradeTitle,
    decline: copy.decline,
    cards: offer.cards.map((card) => ({
      id: card.id,
      name: copy.names[card.id],
      rank: copy.rankStep(card.rank, card.nextRank),
      lines: rankStepLines(card.id, card.rank, card.nextRank),
    })),
  };
}

export function rankLines(id: SpecializationId, rank: SpecializationRank): SpecializationChoiceLine[] {
  const copy = t().specialization;
  const stat = copy.stat;
  if (id === 'he') {
    const stats = rankStats('he', rank);
    return [
      { label: stat.radius, now: signedPct(stats.radiusMul) },
      { label: stat.directHit, now: signedPct(stats.directHitMul) },
    ];
  }
  if (id === 'armorPiercing') {
    const stats = rankStats('armorPiercing', rank);
    const lines: SpecializationChoiceLine[] = [
      { label: stat.pierce, now: copy.share(pct(stats.firstPierceChance)) },
      { label: stat.radius, now: signedPct(stats.radiusMul) },
    ];
    if (stats.secondPierceChance > 0) {
      lines.push({ label: stat.secondPierce, now: copy.share(pct(stats.secondPierceChance)) });
    }
    if (stats.vehicleDamageMul > 1) {
      lines.push({ label: stat.vehicleDamage, now: copy.pctPlus(pct(stats.vehicleDamageMul - 1)) });
    }
    return lines;
  }
  if (id === 'incendiary') {
    const stats = rankStats('incendiary', rank);
    return [
      { label: stat.fireChance, now: copy.share(pct(stats.fireChance)) },
      { label: stat.fireShare, now: copy.share(pct(stats.fireShare)) },
      { label: stat.burn, now: copy.seconds(seconds(stats.burnMs)) },
      { label: stat.patch, now: copy.share(pct(stats.patchRadiusMul)) },
      { label: stat.reload, now: signedPct(stats.reloadMul) },
    ];
  }
  if (id === 'doubleShot') {
    const stats = rankStats('doubleShot', rank);
    return [
      { label: stat.secondChance, now: copy.share(pct(stats.secondChance)) },
      { label: stat.shellDamage, now: signedPct(stats.shellDamageMul) },
      { label: stat.spread, now: copy.spreadDeg(stats.spreadDeg) },
      { label: stat.reload, now: signedPct(stats.reloadMul) },
    ];
  }
  if (id === 'crit') {
    const stats = rankStats('crit', rank);
    const lines: SpecializationChoiceLine[] = [
      { label: stat.critChance, now: copy.share(pct(stats.chance)) },
      { label: stat.critMul, now: copy.times(mul(stats.multiplier)) },
      { label: stat.reload, now: signedPct(stats.reloadMul) },
    ];
    if (stats.bossMultiplier !== stats.multiplier) {
      lines.push({ label: stat.bossCrit, now: copy.times(mul(stats.bossMultiplier)) });
    }
    return lines;
  }
  const stats = rankStats('cassette', rank);
  return [
    { label: stat.splitChance, now: copy.share(pct(stats.splitChance)) },
    { label: stat.fragments, now: String(stats.fragmentCount) },
    { label: stat.burstDamage, now: signedPct(stats.burstDamageMul) },
    { label: stat.fragmentDamage, now: copy.share(pct(stats.fragmentDamageShare)) },
    { label: stat.fragmentRadius, now: String(stats.fragmentRadius) },
    { label: stat.reload, now: signedPct(stats.reloadMul) },
  ];
}

function rankStepLines(
  id: SpecializationId,
  rank: SpecializationRank,
  next: SpecializationRank,
): SpecializationChoiceLine[] {
  const now = rankLines(id, rank);
  const later = rankLines(id, next);
  const labels = new Set([...now.map((line) => line.label), ...later.map((line) => line.label)]);
  return [...labels].map((label) => {
    const left = now.find((line) => line.label === label);
    const right = later.find((line) => line.label === label);
    return {
      label,
      now: left?.now ?? '—',
      next: right?.now ?? '—',
    };
  });
}

export function signedPct(multiplier: number): string {
  const copy = t().specialization;
  const delta = Math.round((multiplier - 1) * 100);
  return delta >= 0 ? copy.pctPlus(delta) : copy.pctMinus(-delta);
}

export function pct(share: number): number {
  return Math.round(share * 100);
}

export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

export function mul(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
