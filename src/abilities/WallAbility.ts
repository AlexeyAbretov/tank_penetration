// Автоматическая завеса встаёт при касании её края. Вручную её можно поднять заранее.

import type Phaser from 'phaser';
import { EnemyShot } from '@/entities/projectiles/EnemyShot';
import { EnergyWall } from '@/entities/EnergyWall';
import { GAME } from '@/gameConfig';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { AutoAbility } from './BattleAbility';

export class WallAbility extends AutoAbility {
  constructor(
    private readonly wall: EnergyWall,
    private readonly purchases: Readonly<Pick<WavePurchases, 'wallOwned' | 'wallCooldownLevel' | 'wallDurationLevel'>>,
    private readonly bonuses: Pick<CombatBonuses, 'wallCooldownLevel' | 'wallDurationLevel'>,
    private readonly centerX: number,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly effects: Pick<BattleEffects, 'laserShot'>,
  ) { super(); }

  get owned(): boolean {
    return this.purchases.wallOwned;
  }

  protected get durationMs(): number {
    return EnergyWall.cooldownFor(this.purchases.wallCooldownLevel, this.bonuses.wallCooldownLevel);
  }

  override tick(deltaMs: number, fighting: boolean): void {
    this.wall.tick(deltaMs);
    super.tick(deltaMs, fighting);
  }

  override cancel(): void {
    super.cancel();
    this.wall.drop();
  }

  protected launch(automatic: boolean): void {
    if (this.wall.up() || (automatic && !this.wallCanAbsorb())) {
      return;
    }
    const durationMs = EnergyWall.durationFor(this.purchases.wallDurationLevel, this.bonuses.wallDurationLevel);
    this.startCooldown();
    this.wall.raise(this.centerX, durationMs);
    this.effects.laserShot.play();
  }

  // Ракета багги меняет курс в полёте. Ждём, пока ProjectileSystem сможет погасить выстрел в этом же кадре.
  private wallCanAbsorb(): boolean {
    const face = EnergyWall.outerFace(this.centerX);
    return this.enemyShots.getChildren().some(shot =>
      shot instanceof EnemyShot && shot.active && !shot.hasBounced()
      && shot.x >= 0 && shot.x <= face && shot.y >= 0 && shot.y <= GAME.bannerY,
    );
  }
}
