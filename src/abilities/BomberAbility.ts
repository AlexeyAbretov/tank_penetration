// Бомбардировщик заходит на одну высоту. Магазин ждёт последней вспышки на поле.

import type Phaser from 'phaser';
import { BomberStrike, type BomberFlight } from '@/entities/BomberStrike';
import { bombBoom } from '@/gfx/bombBoom';
import type { WavePurchases } from '@/shops/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { AutoAbility } from './BattleAbility';

export class BomberAbility extends AutoAbility {
  private flight?: BomberFlight;
  private blastUntil = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: Readonly<Pick<WavePurchases, 'bomberOwned' | 'bomberCooldownLevel'>>,
    private readonly bonuses: Pick<CombatBonuses, 'bomberCooldownLevel'>,
    private readonly pastX: number,
    private readonly height: () => number,
    private readonly onBlast: (x: number, y: number) => void,
  ) { super(); }

  get owned(): boolean {
    return this.purchases.bomberOwned;
  }

  protected get durationMs(): number {
    return BomberStrike.cooldownFor(this.purchases.bomberCooldownLevel, this.bonuses.bomberCooldownLevel);
  }

  blastLeft(): number {
    return Math.max(0, this.blastUntil - this.scene.time.now);
  }

  protected launch(): void {
    this.startCooldown();
    this.flight?.cancel();
    const points = BomberStrike.impacts(this.pastX, this.height());
    this.flight = BomberStrike.pass(this.scene, points, (x, y) => {
      BomberStrike.boom(this.scene, x, y);
      this.blastUntil = Math.max(this.blastUntil, this.scene.time.now + bombBoom.goneMs);
      this.onBlast(x, y);
    });
  }

  override cancel(): void {
    super.cancel();
    this.flight?.cancel();
    this.flight = undefined;
  }
}
