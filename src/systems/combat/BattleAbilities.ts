// Клик и обе клавиши одной способности дают одну команду на текущий кадр.

import Phaser from 'phaser';
import {
  ABILITY_DIGITS, ABILITY_IDS, type AbilityController, type AbilityId, type AbilityStatus,
} from '@/abilities/Ability.definitions';

type AbilityHandler = {
  tick(deltaMs: number, canActivate: boolean, requested: boolean): void;
  status(): AbilityStatus;
  setCooldown(ms: number): void;
};

export class BattleAbilities implements AbilityController {
  private readonly pending = new Set<AbilityId>();
  private readonly keys = new Map<AbilityId, Phaser.Input.Keyboard.Key[]>();

  constructor(
    keyboard: Phaser.Input.Keyboard.KeyboardPlugin | null,
    private readonly handlers: Record<AbilityId, AbilityHandler>,
  ) {
    if (!keyboard) {
      return;
    }
    const codes = Phaser.Input.Keyboard.KeyCodes;
    for (const id of ABILITY_IDS) {
      const digit = ABILITY_DIGITS[id];
      this.keys.set(id, [
        keyboard.addKey(codes.ZERO + digit),
        keyboard.addKey(codes.NUMPAD_ZERO + digit),
      ]);
    }
  }

  request(id: AbilityId): void {
    this.pending.add(id);
  }

  tick(deltaMs: number, canActivate: boolean): void {
    for (const id of ABILITY_IDS) {
      this.tickOne(id, deltaMs, canActivate);
    }
  }

  private tickOne(id: AbilityId, deltaMs: number, canActivate: boolean): void {
    // JustDown снимает нажатие. Даже при клике читаем обе клавиши, иначе в дебаге
    // оставшаяся команда на следующем кадре сбросит только что начавшийся откат.
    for (const key of this.keys.get(id) ?? []) {
      if (Phaser.Input.Keyboard.JustDown(key)) {
        this.request(id);
      }
    }
    const requested = this.pending.delete(id);
    this.handlers[id].tick(deltaMs, canActivate, requested);
  }

  status(id: AbilityId): AbilityStatus {
    return this.handlers[id].status();
  }

  setCooldown(id: AbilityId, ms: number): void {
    this.handlers[id].setCooldown(ms);
  }

  clearRequests(): void {
    this.pending.clear();
  }
}
