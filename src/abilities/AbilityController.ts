// Команды и состояние способностей для боя, интерфейса и сохранений.

import type { AbilityId, AutoApplyId } from './abilityIds';

export type AbilityStatus = Readonly<{
  owned: boolean;
  remainingMs: number;
  durationMs: number;
}>;

export interface AbilityController {
  request(id: AbilityId): void;
  setAuto(id: AutoApplyId, on: boolean): void;
  tick(deltaMs: number, canActivate: boolean): void;
  status(id: AbilityId): AbilityStatus;
  // Загрузка партии и сброс в дебаге меняют только таймер, без запуска эффекта.
  setCooldown(id: AbilityId, ms: number): void;
  // Купленные способности в порядке слотов: первая покупка получает клавишу 1.
  ownedOrder(): readonly AbilityId[];
}
