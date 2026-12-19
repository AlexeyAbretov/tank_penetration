// В записи v1 у каждой способности своё поле с остатком отката в целых миллисекундах.

import type { AbilityController } from '@/abilities/AbilityController';
import { ABILITY_IDS, type AbilityId } from '@/abilities/abilityIds';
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
