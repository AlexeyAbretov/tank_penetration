// Шесть специализаций первой версии. Это не способности: слота, клавиши и отката нет.

export const SPECIALIZATION_IDS = [
  'he',
  'armorPiercing',
  'incendiary',
  'doubleShot',
  'crit',
  'cassette',
] as const;

export type SpecializationId = typeof SPECIALIZATION_IDS[number];

// В выбор входят только специализации, которые уже меняют выстрел.
export const OFFERED_SPECIALIZATION_IDS = [
  'he',
  'armorPiercing',
  'incendiary',
  'doubleShot',
  'crit',
  'cassette',
] as const satisfies readonly SpecializationId[];

export const MIN_SPECIALIZATION_RANK = 1;
export const MAX_SPECIALIZATION_RANK = 5;
export type SpecializationRank = 1 | 2 | 3 | 4 | 5;

export const SPECIALIZATION_SLOT_COUNT = 2;

// Выбор открывается после босса: 10, 20, 30 и дальше каждые десять волн.
export const SPECIALIZATION_CHOICE_EVERY = 10;
export const FIRST_SPECIALIZATION_WAVE = 10;

export function isSpecializationId(value: string): value is SpecializationId {
  return (SPECIALIZATION_IDS as readonly string[]).includes(value);
}

export function isOfferedSpecializationId(value: string): value is SpecializationId {
  return (OFFERED_SPECIALIZATION_IDS as readonly string[]).includes(value);
}

export function isSpecializationRank(value: number): value is SpecializationRank {
  return Number.isInteger(value)
    && value >= MIN_SPECIALIZATION_RANK
    && value <= MAX_SPECIALIZATION_RANK;
}
