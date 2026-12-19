// В записи v1 у каждой способности своё поле с остатком отката в целых миллисекундах.

import { ABILITY_IDS, type AbilityController, type AbilityId } from '@/abilities/Ability.definitions';
import type { SavedRun } from './CombatSave';

type AbilityCooldowns = Pick<SavedRun, `${AbilityId}CooldownMs`>;

export function captureAbilityCooldowns(abilities: AbilityController): AbilityCooldowns {
  const saved = {} as AbilityCooldowns;
  for (const id of ABILITY_IDS) {
    saved[`${id}CooldownMs`] = Math.round(abilities.status(id).remainingMs);
  }
  return saved;
}

// Покупки уже восстановлены, поэтому каждая способность знает предел своего отката.
export function restoreAbilityCooldowns(abilities: AbilityController, saved: AbilityCooldowns): void {
  for (const id of ABILITY_IDS) {
    abilities.setCooldown(id, saved[`${id}CooldownMs`]);
  }
}
