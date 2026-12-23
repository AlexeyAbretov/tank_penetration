// Обе витрины форматируют готовые значения улучшений на языке открытого окна.

import { language, t } from '@/locale';
import type { LevelOffer } from '@/shops/offer';
import { cooldownLabel } from '../cooldownLabel';

export type LevelFormat = 'number' | 'percent' | 'times' | 'seconds' | 'cooldown' | 'duration' | 'plus' | 'flame';

export function seconds(ms: number): string {
  return (ms / 1000).toFixed(2);
}

// Заголовок карточки: целые секунды без дроби, иначе две цифры после точки.
export function titleSeconds(ms: number): string {
  const sec = ms / 1000;
  return Number.isInteger(sec) ? String(sec) : sec.toFixed(2);
}

// Длительность напалма на карточке пишется с одной десятой: 0.5, не 0.50.
export function titleTenths(ms: number): string {
  return (ms / 1000).toFixed(1);
}

// Шаг бомбардировщика на карточке — доля минуты. Русская подпись берёт запятую.
export function titleMinutes(ms: number): string {
  const text = (ms / 60_000).toFixed(1);
  return language() === 'ru' ? text.replace('.', ',') : text;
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
