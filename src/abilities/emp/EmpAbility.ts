// ЭМИ одного боя. Откат начинается при пуске, оглушение — когда гаснет купол.

import type Phaser from 'phaser';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import { AutoAbility } from '../BattleAbility';
import { cooldownFor } from '../cooldown';
import { EmpFlash } from './EmpFlash';
import { empRules } from './empRules';

type EmpPurchases = Readonly<Pick<WavePurchases, 'empOwned' | 'empCooldownLevel' | 'empStunLevel'>>;
type EmpBonuses = Pick<CombatBonuses, 'empCooldownLevel' | 'empStunLevel'>;

export class EmpAbility extends AutoAbility {
  private flash?: EmpFlash;
  private elapsedMs = 0;
  private spreadPlayed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: EmpPurchases,
    private readonly bonuses: EmpBonuses,
    private readonly effects: Pick<BattleEffects, 'descent' | 'forceField'>,
    private readonly onPulse: (stunMs: number) => void,
    private readonly shouldAutoLaunch: () => boolean,
  ) { super(); }

  get flashing(): boolean {
    return !!this.flash;
  }

  get owned(): boolean {
    return this.purchases.empOwned;
  }

  protected get durationMs(): number {
    return cooldownFor(this.purchases.empCooldownLevel, this.bonuses.empCooldownLevel, empRules);
  }

  override tick(deltaMs: number, fighting: boolean): void {
    if (!this.owned) {
      this.cancel();
      return;
    }
    super.tick(deltaMs, fighting);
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
      this.effects.forceField.play();
    }
    if (frame === undefined && this.elapsedMs >= EmpFlash.playMs) {
      this.finish(flash);
    }
  }

  protected launch(automatic: boolean): void {
    if (this.flash || (automatic && !this.shouldAutoLaunch())) {
      return;
    }
    this.startCooldown();
    this.elapsedMs = 0;
    this.spreadPlayed = false;
    const flash = new EmpFlash(this.scene);
    this.flash = flash;
    flash.start(() => this.finish(flash));
    this.effects.descent.play();
  }

  override cancel(): void {
    super.cancel();
    this.flash?.cancel();
    this.flash = undefined;
  }

  private finish(flash: EmpFlash): void {
    if (this.flash !== flash) {
      return;
    }
    this.cancel();
    // Пока шла вспышка, игрок мог купить оглушение в магазине волны.
    this.onPulse(empRules.stunFor(this.purchases.empStunLevel, this.bonuses.empStunLevel));
  }
}
