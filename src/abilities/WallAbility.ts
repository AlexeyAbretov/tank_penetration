// Автоматическая завеса ждёт выстрел, который успеет перехватить. Вручную её можно поднять заранее.

import type Phaser from 'phaser';
import { EnemyShot } from '@/entities/EnemyShot';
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
    if (this.wall.up()) {
      return;
    }
    const durationMs = EnergyWall.durationFor(this.purchases.wallDurationLevel, this.bonuses.wallDurationLevel);
    if (automatic && !this.wallCanAbsorb(durationMs)) {
      return;
    }
    this.startCooldown();
    this.wall.raise(this.centerX, durationMs);
    this.effects.laserShot.play();
  }

  // Отскочивший патрон завеса не гасит. Далёкий, который не долетит за её срок, откат не тратит.
  private wallCanAbsorb(durationMs: number): boolean {
    const face = EnergyWall.outerFace(this.centerX);
    for (const obj of this.enemyShots.getChildren()) {
      if (!(obj instanceof EnemyShot) || !obj.active || obj.hasBounced()) {
        continue;
      }
      if (this.curtainCatches(obj, face, durationMs)) {
        return true;
      }
    }
    return false;
  }

  // Уже на линии или левее неё завеса гасит выстрел сразу. Справа — только если он дойдёт, не выйдя за поле.
  private curtainCatches(shot: EnemyShot, face: number, durationMs: number): boolean {
    if (shot.x < 0 || shot.x > GAME.width || shot.y < 0 || shot.y > GAME.bannerY) {
      return false;
    }
    if (shot.x <= face) {
      return true;
    }
    const body = shot.body as Phaser.Physics.Arcade.Body | null;
    if (!body || body.velocity.x >= 0) {
      return false;
    }
    const arriveMs = ((shot.x - face) / -body.velocity.x) * 1000;
    if (arriveMs > durationMs) {
      return false;
    }
    const y = shot.y + body.velocity.y * (arriveMs / 1000);
    return y >= 0 && y <= GAME.bannerY;
  }
}
