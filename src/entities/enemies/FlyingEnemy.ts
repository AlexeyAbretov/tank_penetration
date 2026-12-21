// Перелёт между точками зависания. Каждый вид задаёт свою зону, скорость и атаку.

import Phaser from 'phaser';
import { enemyHasteOf, GAME } from '@/gameConfig';
import { EnemyUnit } from './EnemyUnit';

export type { Strike } from './EnemyUnit';

export abstract class FlyingEnemy extends EnemyUnit {
  protected phase: 'fly' | 'hover' = 'fly';
  private destX = 0;
  private destY = 0;

  protected abstract get flightSpeed(): number;
  protected abstract roam(): { left: number; right: number; top: number; bottom: number };
  protected abstract beginHover(): void;
  protected abstract tickHover(step: number): void;

  // В полёте корпус выше наземных объектов, но ниже проволоки и снарядов.
  protected override liveDepth(y: number): number {
    return 12.8 + Phaser.Math.Clamp(y / GAME.height, 0, 1) * 0.1;
  }

  override march(): void {
    this.pickDest();
    this.phase = 'fly';
    this.steer();
  }

  protected override resumeAfterWavePush(): void {
    this.march();
  }

  // Темп меняет скорость перелёта сразу. На зависании тело и так стоит.
  override syncPace(): void {
    if (!this.outOfCombat) {
      this.steerIfFlying();
    }
  }

  protected steerIfFlying(): void {
    if (this.phase === 'fly') {
      this.steer();
    }
  }

  protected override act(delta: number): void {
    if (this.phase === 'hover') {
      this.body?.stop();
      this.tickHover(delta * enemyHasteOf(this.scene.registry));
      return;
    }
    if (this.arrived(delta)) {
      this.body?.stop();
      this.phase = 'hover';
      this.beginHover();
      return;
    }
    this.steer();
  }

  private steer(): void {
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (!body?.enable) {
      return;
    }
    this.seatDest();
    const haste = enemyHasteOf(this.scene.registry);
    const angle = Phaser.Math.Angle.Between(this.x, this.y, this.destX, this.destY);
    const speed = this.cruise() * haste;
    body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
  }

  private arrived(delta: number): boolean {
    const dist = Phaser.Math.Distance.Between(this.x, this.y, this.destX, this.destY);
    const step = this.cruise() * enemyHasteOf(this.scene.registry) * (delta / 1000);
    return dist <= Math.max(14, step + 2);
  }

  private cruise(): number {
    return this.flightSpeed + this.paceRank * 2;
  }

  // Точка перелёта за новым краем остаётся на той же доле ширины, что и корпус.
  override followWidth(previous: number): void {
    if (this.active && previous > GAME.width && this.destX > GAME.width) {
      this.destX *= GAME.width / previous;
    }
    super.followWidth(previous);
  }

  // Старая точка дальней четверти после сужения окна остаётся за краем. Сажаем её в текущий прямоугольник.
  private seatDest(): void {
    const box = this.roam();
    if (this.destX > box.right || this.destX < box.left) {
      this.destX = Phaser.Math.Clamp(this.destX, box.left, box.right);
    }
  }

  // Если все восемь точек слишком близко, летим в дальний угол.
  private pickDest(): void {
    const box = this.roam();
    for (let i = 0; i < 8; i += 1) {
      const x = Phaser.Math.Between(box.left, box.right);
      const y = Phaser.Math.Between(box.top, box.bottom);
      if (Phaser.Math.Distance.Between(this.x, this.y, x, y) >= 120) {
        this.destX = x;
        this.destY = y;
        return;
      }
    }
    const midX = (box.left + box.right) / 2;
    const midY = (box.top + box.bottom) / 2;
    this.destX = this.x < midX ? box.right : box.left;
    this.destY = this.y < midY ? box.bottom : box.top;
  }
}
