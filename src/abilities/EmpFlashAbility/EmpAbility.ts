// ЭМИ одного боя. Откат начинается при пуске, оглушение — когда гаснет купол.

import type Phaser from 'phaser';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import type { WavePurchases } from '@/shops/WavePurchases';
import type { AbilityStatus } from '../Ability.definitions';
import { cooldownFor } from '../Ability.utils';
import { EmpFlash } from './EmpFlash';
import { EmpFlashAbilityConfig } from './EmpFlashAbilityConfig';

type EmpPurchases = Readonly<Pick<WavePurchases, 'empOwned' | 'empCooldownLevel' | 'empStunLevel'>>;
type EmpBonuses = Pick<CombatBonuses, 'empCooldownLevel' | 'empStunLevel'>;

export class EmpAbility {
  private cooldownMs = 0;
  private flash?: EmpFlash;
  private elapsedMs = 0;
  private spreadPlayed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: EmpPurchases,
    private readonly bonuses: EmpBonuses,
    private readonly effects: Pick<BattleEffects, 'descent' | 'empSpread'>,
    private readonly onPulse: (stunMs: number) => void,
  ) {}

  private get durationMs(): number {
    return cooldownFor(this.purchases.empCooldownLevel, this.bonuses.empCooldownLevel, EmpFlashAbilityConfig);
  }

  status(): AbilityStatus {
    return { owned: this.purchases.empOwned, remainingMs: this.cooldownMs, durationMs: this.durationMs };
  }

  setCooldown(ms: number): void {
    this.cooldownMs = Math.min(this.durationMs, Math.max(0, ms));
  }

  tick(deltaMs: number): void {
    if (!this.purchases.empOwned) {
      this.cancel();
      return;
    }
    // Улучшение в магазине сразу ограничивает остаток новой длительностью.
    this.setCooldown(this.cooldownMs - deltaMs);
    const flash = this.flash;
    if (!flash) {
      return;
    }
    flash.place();
    const frame = flash.frameIndex;
    // Без листа кадров звук и импульс ждут столько же игрового времени.
    this.elapsedMs += deltaMs;
    const spreading = frame === undefined ? this.elapsedMs >= EmpFlash.spreadMs : frame >= EmpFlash.spreadFrame;
    if (spreading && !this.spreadPlayed) {
      this.spreadPlayed = true;
      this.effects.empSpread.play();
    }
    if (frame === undefined && this.elapsedMs >= EmpFlash.playMs) {
      this.finish(flash);
    }
  }

  activate(canActivate: boolean): void {
    if (!canActivate || !this.purchases.empOwned || this.cooldownMs > 0 || this.flash) {
      return;
    }
    this.cooldownMs = this.durationMs;
    this.elapsedMs = 0;
    this.spreadPlayed = false;
    const flash = new EmpFlash(this.scene);
    this.flash = flash;
    flash.start(() => this.finish(flash));
    this.effects.descent.play();
  }

  cancel(): void {
    this.flash?.cancel();
    this.flash = undefined;
  }

  private finish(flash: EmpFlash): void {
    if (this.flash !== flash) {
      return;
    }
    this.cancel();
    // Пока шла вспышка, игрок мог купить оглушение в магазине волны.
    this.onPulse(EmpFlashAbilityConfig.stunFor(this.purchases.empStunLevel, this.bonuses.empStunLevel));
  }
}
