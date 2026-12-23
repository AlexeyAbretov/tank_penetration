// Откат одной способности принадлежит партии. Покупки могут сократить его прямо в магазине.

import type { AbilityStatus } from './AbilityController';

export abstract class BattleAbility {
  protected cooldownMs = 0;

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

  tick(deltaMs: number, fighting: boolean): void {
    if (this.owned) {
      this.setCooldown(this.cooldownMs - (fighting ? deltaMs : 0));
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

export const AUTO_APPLY_DELAY_MS = 1000;

export abstract class AutoAbility extends BattleAbility {
  private enabled = false;
  private readyMs = 0;

  setAuto(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.readyMs = 0;
    }
  }

  override tick(deltaMs: number, fighting: boolean): void {
    // Если откат закончился посреди кадра, в секунду ожидания входит только остаток кадра.
    const readyDelta = Math.max(0, deltaMs - this.cooldownMs);
    super.tick(deltaMs, fighting);
    if (!this.enabled || !this.ready) {
      this.readyMs = 0;
    } else if (fighting) {
      this.readyMs = Math.min(AUTO_APPLY_DELAY_MS, this.readyMs + readyDelta);
    }
  }

  tickAuto(): void {
    if (this.enabled && this.ready && this.readyMs >= AUTO_APPLY_DELAY_MS) {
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
