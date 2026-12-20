// Общие для боя и HUD идентификаторы и клавиши способностей.

// Перестановка иконок на ленте сохраняет назначенные клавиши.
export const ABILITY_IDS = ['artillery', 'mines', 'nuclear', 'ion', 'wall', 'bomber', 'emp', 'push', 'napalm'] as const;
export type AbilityId = typeof ABILITY_IDS[number];

// Одна цифра для верхнего ряда, цифрового блока и подсказки в окне клавиш.
export const ABILITY_DIGITS = {
  artillery: 1,
  mines: 2,
  nuclear: 3,
  ion: 4,
  wall: 5,
  bomber: 6,
  emp: 7,
  push: 8,
  napalm: 9,
} as const satisfies Record<AbilityId, 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9>;

export const AUTO_APPLY_IDS = ABILITY_IDS;
export type AutoApplyId = typeof AUTO_APPLY_IDS[number];
