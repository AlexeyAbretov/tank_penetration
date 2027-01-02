// Горящие цели одного боя. За каждый полный период цель получает один удар.

import Phaser from 'phaser';
import { FlameTank } from '@/entities/FlameTank';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { BurnEffect } from '@/gfx/BurnEffect';

type Burn = {
  unit: EnemyUnit;
  leftMs: number;
  pendingMs: number;
  effect: BurnEffect;
};

export class BurnSystem {
  private readonly burns: Burn[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    // При restart сцена та же, а список целей и подписка у каждого боя свои.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.clear, this);
  }

  isBurning(unit: EnemyUnit): boolean {
    return this.burns.some((burn) => burn.unit === unit);
  }

  ignite(unit: EnemyUnit): void {
    const existing = this.burns.find((burn) => burn.unit === unit);
    const leftMs = FlameTank.shop.burnMs;
    if (existing) {
      // Повторная струя продлевает горение, сохраняя время до ближайшего урона.
      existing.leftMs = leftMs;
      return;
    }
    const effect = new BurnEffect(this.scene, unit);
    this.burns.push({ unit, leftMs, pendingMs: 0, effect });
    effect.follow(leftMs);
  }

  tick(delta: number): EnemyUnit[] {
    const step = Math.max(1, FlameTank.shop.burnTickMs);
    const due: EnemyUnit[] = [];
    for (let i = this.burns.length - 1; i >= 0; i -= 1) {
      const burn = this.burns[i];
      if (burn.unit.active) {
        const lived = Math.min(delta, burn.leftMs);
        burn.leftMs -= lived;
        burn.pendingMs += lived;
        // Длинный кадр может захватить несколько ударов, включая последний при угасании.
        while (burn.pendingMs >= step) {
          burn.pendingMs -= step;
          due.push(burn.unit);
        }
      }
      if (!burn.unit.active || burn.leftMs <= 0) {
        burn.effect.destroy();
        this.burns.splice(i, 1);
      } else {
        burn.effect.follow(burn.leftMs);
      }
    }
    return due;
  }

  clear(): void {
    for (const burn of this.burns) {
      burn.effect.destroy();
    }
    this.burns.length = 0;
  }
}
