// Попадания отскочившего чужого выстрела. Урон и награду начисляет бой.
// Каждый враг на пути получает исходный урон ровно один раз, пока этот выстрел летит.

import Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { EnemyShot } from '@/entities/projectiles/EnemyShot';
import { Rocket } from '@/entities/projectiles/Rocket';
import type { BattleEffects } from '@/sounds/BattleEffects';
import { hitAlong, projectileStep } from './unitHit';

export class RicochetHits {
  // Кого отскочивший выстрел уже ранил. Пока он летит сквозь фигуру, удар не повторяется.
  private readonly struck = new Map<EnemyShot, Set<EnemyUnit>>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: Phaser.Physics.Arcade.Group,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly effects: BattleEffects,
    private readonly hurt: (unit: EnemyUnit, damage: number) => void,
  ) {}

  // Рикошет наносит исходный урон каждому врагу на пути ровно один раз, в том числе в воздухе.
  // Стрелявший ничем не выделен: фигура попадания та же, что у пули пулемёта.
  resolve(): void {
    const units = [...this.enemies.getChildren()] as EnemyUnit[];
    const live = new Set<EnemyShot>();
    for (const obj of [...this.enemyShots.getChildren()]) {
      const shot = obj as EnemyShot;
      if (!shot.active || !shot.hasBounced()) {
        continue;
      }
      live.add(shot);
      const step = projectileStep(shot);
      let struck = this.struck.get(shot);
      if (!struck) {
        struck = new Set();
        this.struck.set(shot, struck);
      }
      const rocket = shot instanceof Rocket;
      for (const unit of units) {
        if (!unit.active || unit.outOfCombat || struck.has(unit)) {
          continue;
        }
        if (hitAlong(step, unit, unit.shellRadius()) === null) {
          continue;
        }
        struck.add(unit);
        if (rocket) {
          const center = unit.hitCenter();
          Rocket.burstAt(this.scene, center.x, center.y);
          this.effects.rocketSounds.playHit();
        } else {
          this.effects.impacts.play();
        }
        this.hurt(unit, shot.damage);
      }
    }
    for (const shot of this.struck.keys()) {
      if (!live.has(shot)) {
        this.struck.delete(shot);
      }
    }
  }
}
