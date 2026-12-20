// Атомный взрыв ждёт падения бомбы. Магазин волны открывается после исчезновения облака.

import type Phaser from 'phaser';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { NuclearStrike, type NuclearFlight } from './NuclearStrike';
import { AutoAbility } from '../BattleAbility';

export class NuclearAbility extends AutoAbility {
  private nuclearFlight?: NuclearFlight;
  // Сброс отменяет бомбу, которая ещё падает.
  private nuclearToken = 0;
  // Момент, когда гриб атомного удара уже погас. 0 — облака на поле нет.
  private nuclearCloudUntil = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: Readonly<Pick<WavePurchases, 'nuclearOwned' | 'nuclearCooldownLevel'>>,
    private readonly bonuses: Pick<CombatBonuses, 'nuclearCooldownLevel'>,
    private readonly onImpact: () => void,
    private readonly shouldAutoLaunch: () => boolean,
  ) { super(); }

  get owned(): boolean {
    return this.purchases.nuclearOwned;
  }

  protected get durationMs(): number {
    return NuclearStrike.cooldownFor(this.purchases.nuclearCooldownLevel, this.bonuses.nuclearCooldownLevel);
  }

  cloudLeft(): number {
    return Math.max(0, this.nuclearCloudUntil - this.scene.time.now);
  }

  get falling(): boolean {
    return this.nuclearFlight !== undefined;
  }

  protected launch(automatic: boolean): void {
    if (automatic && !this.shouldAutoLaunch()) {
      return;
    }
    this.startCooldown();
    const token = this.nuclearToken;
    this.nuclearFlight = NuclearStrike.drop(this.scene, () => {
      if (token !== this.nuclearToken) {
        return;
      }
      this.nuclearFlight = undefined;
      NuclearStrike.boom(this.scene);
      this.nuclearCloudUntil = this.scene.time.now + NuclearStrike.cloudMs;
      this.onImpact();
    });
  }

  override cancel(): void {
    super.cancel();
    this.nuclearToken += 1;
    this.nuclearFlight?.cancel();
    this.nuclearFlight = undefined;
  }
}
