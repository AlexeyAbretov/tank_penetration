// Клик и обе клавиши слота дают одну команду на текущий кадр.
// Успешный пуск считается, когда откат только начался: стена и мины могут отказать.

import Phaser from 'phaser';
import type { AbilityController, AbilityStatus } from '@/abilities/AbilityController';
import { ABILITY_IDS, ABILITY_SLOT_DIGITS, type AbilityId, type AutoApplyId } from '@/abilities/abilityIds';
import type { AutoAbility } from '@/abilities/BattleAbility';

type Handlers = Record<AbilityId, AutoAbility>;

export class BattleAbilities implements AbilityController {
  private readonly pending = new Set<AbilityId>();
  private readonly slotKeys: Phaser.Input.Keyboard.Key[][] = [];

  constructor(
    keyboard: Phaser.Input.Keyboard.KeyboardPlugin | null,
    private readonly handlers: Handlers,
    private readonly ownedOrderOf: () => readonly AbilityId[],
    private readonly acceptRequest: (id: AbilityId) => boolean,
    private readonly onLaunch?: (id: AbilityId) => void,
  ) {
    if (!keyboard) {
      return;
    }
    const codes = Phaser.Input.Keyboard.KeyCodes;
    for (const digit of ABILITY_SLOT_DIGITS) {
      this.slotKeys.push([
        keyboard.addKey(codes.ZERO + digit),
        keyboard.addKey(codes.NUMPAD_ZERO + digit),
      ]);
    }
  }

  request(id: AbilityId): void {
    this.pending.add(id);
  }

  setAuto(id: AutoApplyId, on: boolean): void {
    this.handlers[id].setAuto(on);
  }

  ownedOrder(): readonly AbilityId[] {
    return this.ownedOrderOf();
  }

  tick(deltaMs: number, canActivate: boolean): void {
    this.readSlotKeys();
    for (const id of ABILITY_IDS) {
      this.tickOne(id, deltaMs, canActivate);
    }
  }

  private readSlotKeys(): void {
    const order = this.ownedOrder();
    for (let slot = 0; slot < this.slotKeys.length; slot++) {
      let pressed = false;
      // JustDown снимает нажатие. Даже при клике читаем обе клавиши, иначе в дебаге
      // оставшаяся команда на следующем кадре сбросит только что начавшийся откат.
      for (const key of this.slotKeys[slot]) {
        if (Phaser.Input.Keyboard.JustDown(key)) {
          pressed = true;
        }
      }
      const id = order[slot];
      if (pressed && id) {
        this.request(id);
      }
    }
  }

  private tickOne(id: AbilityId, deltaMs: number, canActivate: boolean): void {
    const requested = this.pending.delete(id);
    const ability = this.handlers[id];
    ability.tick(deltaMs, canActivate);
    const before = ability.status().remainingMs;
    // Повторное нажатие оценивается после шага отката, в том числе в магазине.
    if (requested && ability.owned && this.acceptRequest(id) && canActivate) {
      ability.request();
    }
    if (canActivate) {
      ability.tickAuto();
    }
    // Откат начинается только при успешном пуске: стена и мины могут отказать.
    if (before === 0 && ability.status().remainingMs > 0) {
      this.onLaunch?.(id);
    }
  }

  status(id: AbilityId): AbilityStatus {
    return this.handlers[id].status();
  }

  setCooldown(id: AbilityId, ms: number): void {
    this.handlers[id].setCooldown(ms);
  }

  clear(): void {
    this.pending.clear();
    for (const id of ABILITY_IDS) {
      this.handlers[id].cancel();
    }
  }
}
