// Карточки выбора после босса: окно получает уже готовые имя, ранг и строки ранга.
import { t } from '@/locale';
import type { SpecializationId, SpecializationRank } from '@/specializations/specializationIds';
import {
  rankStats,
  type SpecializationOffer,
} from '@/specializations/specializationRules';

export type SpecializationChoiceCard = {
  id: SpecializationId;
  name: string;
  rank: string;
  lines: string[];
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

function rankLines(id: SpecializationId, rank: SpecializationRank): string[] {
  const copy = t().specialization;
  if (id === 'he') {
    const stats = rankStats('he', rank);
    return [
      copy.radius(signedPct(stats.radiusMul)),
      copy.directHit(signedPct(stats.directHitMul)),
    ];
  }
  if (id === 'armorPiercing') {
    const stats = rankStats('armorPiercing', rank);
    const lines = [copy.alwaysPierce, copy.radius(signedPct(stats.radiusMul))];
    if (stats.secondPierceChance > 0) {
      lines.push(copy.secondPierce(pct(stats.secondPierceChance)));
    }
    if (stats.vehicleDamageMul > 1) {
      lines.push(copy.vehicleDamage(pct(stats.vehicleDamageMul - 1)));
    }
    return lines;
  }
  if (id === 'incendiary') {
    const stats = rankStats('incendiary', rank);
    const lines = [
      copy.burn(seconds(stats.burnMs)),
      copy.patch(pct(stats.patchRadiusMul)),
      copy.reload(signedPct(stats.reloadMul)),
    ];
    if (stats.fireShare !== 0.20) {
      lines.push(copy.fireShare(pct(stats.fireShare)));
    }
    return lines;
  }
  if (id === 'doubleShot') {
    const stats = rankStats('doubleShot', rank);
    return [
      copy.secondChance(pct(stats.secondChance)),
      copy.shellDamage(signedPct(stats.shellDamageMul)),
      copy.spread(stats.spreadDeg),
      copy.reload(signedPct(stats.reloadMul)),
    ];
  }
  if (id === 'crit') {
    const stats = rankStats('crit', rank);
    const lines = [
      copy.critChance(pct(stats.chance)),
      copy.critMul(mul(stats.multiplier)),
      copy.reload(signedPct(stats.reloadMul)),
    ];
    if (stats.bossMultiplier !== stats.multiplier) {
      lines.push(copy.bossCrit(mul(stats.bossMultiplier)));
    }
    return lines;
  }
  const stats = rankStats('cassette', rank);
  return [
    copy.splitChance(pct(stats.splitChance)),
    copy.fragments(stats.fragmentCount),
    copy.burstDamage(signedPct(stats.burstDamageMul)),
    copy.fragmentDamage(pct(stats.fragmentDamageShare)),
    copy.fragmentRadius(stats.fragmentRadius),
    copy.reload(signedPct(stats.reloadMul)),
  ];
}

function rankStepLines(
  id: SpecializationId,
  rank: SpecializationRank,
  next: SpecializationRank,
): string[] {
  const copy = t().specialization;
  if (id === 'he') {
    const now = rankStats('he', rank);
    const later = rankStats('he', next);
    return [
      copy.radiusStep(signedPct(now.radiusMul), signedPct(later.radiusMul)),
      copy.directHitStep(signedPct(now.directHitMul), signedPct(later.directHitMul)),
    ];
  }
  if (id === 'armorPiercing') {
    const now = rankStats('armorPiercing', rank);
    const later = rankStats('armorPiercing', next);
    const lines = [
      copy.alwaysPierce,
      copy.radiusStep(signedPct(now.radiusMul), signedPct(later.radiusMul)),
      copy.secondPierceStep(pct(now.secondPierceChance), pct(later.secondPierceChance)),
    ];
    if (later.vehicleDamageMul > 1) {
      lines.push(copy.vehicleDamage(pct(later.vehicleDamageMul - 1)));
    }
    return lines;
  }
  if (id === 'incendiary') {
    const now = rankStats('incendiary', rank);
    const later = rankStats('incendiary', next);
    const lines = [
      copy.burnStep(seconds(now.burnMs), seconds(later.burnMs)),
      copy.patchStep(pct(now.patchRadiusMul), pct(later.patchRadiusMul)),
      copy.reloadStep(signedPct(now.reloadMul), signedPct(later.reloadMul)),
    ];
    if (later.fireShare !== now.fireShare) {
      lines.push(copy.fireShare(pct(later.fireShare)));
    }
    return lines;
  }
  if (id === 'doubleShot') {
    const now = rankStats('doubleShot', rank);
    const later = rankStats('doubleShot', next);
    return [
      copy.secondChanceStep(pct(now.secondChance), pct(later.secondChance)),
      copy.shellDamageStep(signedPct(now.shellDamageMul), signedPct(later.shellDamageMul)),
      copy.spreadStep(now.spreadDeg, later.spreadDeg),
      copy.reloadStep(signedPct(now.reloadMul), signedPct(later.reloadMul)),
    ];
  }
  if (id === 'crit') {
    const now = rankStats('crit', rank);
    const later = rankStats('crit', next);
    const lines = [
      copy.critChanceStep(pct(now.chance), pct(later.chance)),
      copy.critMulStep(mul(now.multiplier), mul(later.multiplier)),
      copy.reloadStep(signedPct(now.reloadMul), signedPct(later.reloadMul)),
    ];
    if (later.bossMultiplier !== later.multiplier) {
      lines.push(copy.bossCrit(mul(later.bossMultiplier)));
    }
    return lines;
  }
  const now = rankStats('cassette', rank);
  const later = rankStats('cassette', next);
  return [
    copy.splitChanceStep(pct(now.splitChance), pct(later.splitChance)),
    copy.fragmentsStep(now.fragmentCount, later.fragmentCount),
    copy.burstDamageStep(signedPct(now.burstDamageMul), signedPct(later.burstDamageMul)),
    copy.fragmentDamageStep(pct(now.fragmentDamageShare), pct(later.fragmentDamageShare)),
    copy.fragmentRadiusStep(now.fragmentRadius, later.fragmentRadius),
    copy.reloadStep(signedPct(now.reloadMul), signedPct(later.reloadMul)),
  ];
}

function signedPct(multiplier: number): string {
  const copy = t().specialization;
  const delta = Math.round((multiplier - 1) * 100);
  return delta >= 0 ? copy.pctPlus(delta) : copy.pctMinus(-delta);
}

function pct(share: number): number {
  return Math.round(share * 100);
}

function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

function mul(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
