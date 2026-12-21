// Общие для боя и HUD идентификаторы и слоты клавиш способностей.

// Перестановка этого списка меняет приоритет автоприменения, а не клавиши.
export const ABILITY_IDS = ['artillery', 'mines', 'nuclear', 'ion', 'wall', 'bomber', 'emp', 'push', 'napalm'] as const;
export type AbilityId = typeof ABILITY_IDS[number];

// Слоты покупки: первая способность — 1, дальше до 9, десятая — 0.
export const ABILITY_SLOT_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;
export type AbilitySlotDigit = typeof ABILITY_SLOT_DIGITS[number];

export function abilitySlotDigit(slot: number): AbilitySlotDigit | undefined {
  return ABILITY_SLOT_DIGITS[slot];
}

// Записанный порядок покупок, затем недостающие купленные в порядке ABILITY_IDS.
export function ownedAbilityOrder(
  owned: (id: AbilityId) => boolean,
  recorded: readonly AbilityId[] = [],
): AbilityId[] {
  const order: AbilityId[] = [];
  for (const id of recorded) {
    if (owned(id) && !order.includes(id) && (ABILITY_IDS as readonly string[]).includes(id)) {
      order.push(id);
    }
  }
  for (const id of ABILITY_IDS) {
    if (owned(id) && !order.includes(id)) {
      order.push(id);
    }
  }
  return order;
}

export const AUTO_APPLY_IDS = ABILITY_IDS;
export type AutoApplyId = typeof AUTO_APPLY_IDS[number];
