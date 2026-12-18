// Ракеты и ударные дроны отсчитывают время для лазера и наведения только в полёте.

import { enemyHasteOf } from '../gameConfig';
import { EnemyShot } from './EnemyShot';

export abstract class AirShot extends EnemyShot {
  private elapsedMs?: number;

  override launch(angle: number, speed: number): this {
    this.elapsedMs = 0;
    return super.launch(angle, speed);
  }

  flownMs(): number {
    return this.elapsedMs ?? 0;
  }

  // scene.add.existing в EnemyShot включает снаряд в список обновлений Phaser.
  preUpdate(_time: number, delta: number): void {
    if (this.elapsedMs === undefined || !this.canFly()) {
      return;
    }
    // Темп ускоряет повороты и винты. Подъём ракеты и задержка лазера идут в обычных миллисекундах.
    this.elapsedMs += delta;
    this.stepFlight(delta * enemyHasteOf(this.scene.registry));
  }

  protected canFly(): boolean {
    return this.active && !this.scene.time.paused && !this.scene.physics.world.isPaused
      && this.scene.registry.get('combat') !== false;
  }

  // Прямая ракета сохраняет скорость, которую получила при пуске.
  protected stepFlight(_delta: number): void {}
}
