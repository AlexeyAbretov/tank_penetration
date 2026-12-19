// Обе витрины форматируют готовые значения улучшений на языке открытого окна.

import { cooldownLabel } from '@/abilities/Ability.utils';
import { t } from '@/locale';
import type { LevelOffer } from '@/shops/offer';

export type LevelFormat = 'number' | 'percent' | 'times' | 'seconds' | 'cooldown' | 'duration' | 'plus' | 'flame';

export function seconds(ms: number): string {
  return (ms / 1000).toFixed(2);
}

// Длительность оглушения и стены всегда показываем с десятыми долями секунды.
export function durationLabel(ms: number): string {
  return t().time.seconds((ms / 1000).toFixed(1));
}

export function levelLabel(offer: LevelOffer, format: LevelFormat): string {
  const { level, current, next, maxed } = offer;
  const { line, phrase } = t();
  switch (format) {
    case 'plus':
      return line.plus(level, current, next);
    case 'flame':
      return phrase.flameBoth(level, current, next);
    case 'percent':
      return maxed ? line.pct(level, current) : line.pctStep(level, current, next);
    case 'times':
      return maxed ? line.times(level, current.toFixed(1)) : line.timesStep(level, current.toFixed(1), next.toFixed(1));
    default: {
      const label = { number: String, seconds, cooldown: cooldownLabel, duration: durationLabel }[format];
      return maxed ? line.now(level, label(current)) : line.step(level, label(current), label(next));
    }
  }
}
