// Откат одной способности принадлежит партии. Покупки могут сократить его прямо в магазине.

import type { AbilityStatus } from './Ability.definitions';

export abstract class BattleAbility {
  private cooldownMs = 0;

  abstract get owned(): boolean;
  protected abstract get durationMs(): number;
  protected abstract launch(automatic: boolean): void;
  abstract cancel(): void;

  status(): AbilityStatus {
    return { owned: this.owned, remainingMs: this.cooldownMs, durationMs: this.durationMs };
  }

  setCooldown(ms: number): void {
    this.cooldownMs = Math.min(this.durationMs, Math.max(0, ms));
  }

  tick(deltaMs: number, _fighting: boolean): void {
    if (this.owned) {
      this.setCooldown(this.cooldownMs - deltaMs);
    }
  }

  protected get ready(): boolean {
    return this.owned && this.cooldownMs === 0;
  }

  request(): void {
    if (this.ready) {
      this.launch(false);
    }
  }

  // Стена может ждать выстрел, а мины — свободное место. Откат начинается только при пуске.
  protected startCooldown(): void {
    this.cooldownMs = this.durationMs;
  }
}

const AUTO_APPLY_DELAY_MS = 1000;

export abstract class AutoAbility extends BattleAbility {
  private enabled = false;
  private readyMs = 0;

  setAuto(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.readyMs = 0;
    }
  }

  // Ручная команда уже обработана. Секунда готовности идёт и в магазине волны.
  tickAuto(deltaMs: number, fighting: boolean): void {
    if (!this.enabled || !this.ready) {
      this.readyMs = 0;
      return;
    }
    this.readyMs = Math.min(AUTO_APPLY_DELAY_MS, this.readyMs + deltaMs);
    if (fighting && this.readyMs >= AUTO_APPLY_DELAY_MS) {
      this.launch(true);
    }
  }

  protected override startCooldown(): void {
    this.readyMs = 0;
    super.startCooldown();
  }

  cancel(): void {
    this.readyMs = 0;
  }
}
