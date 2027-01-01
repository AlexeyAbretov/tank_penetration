// Снаряд САУ. Нос картинки смотрит влево, полёт идёт по дуге.
// С нижней позиции дуга остаётся на поле. С верхней дуло уже у края: снаряд уходит за верх сцены и возвращается.
// У снаряда своё здоровье: пушка, пулемёт и лазер его снимают. ЭМИ болванку не рвёт.
// Стена гасит его на своей плоскости, в том числе когда дуга уже падает сверху.
// Сбитая болванка рвётся тем же листом, что снаряд тяжёлого танка.

import Phaser, { type Scene } from 'phaser';
import { difficultyHealth } from '@/difficulty';
import { enemyHasteOf } from '@/gameConfig';
import { shellBurstAt } from '@/gfx/shellBurst';
import { setTextureFilter } from '@/gfx/textureFilter';
import type { WorldPoint } from '@/types/WorldPoint';
import { EnemyShot } from './EnemyShot';

export class HowitzerShell extends EnemyShot {
  static readonly textureKey = 'howitzer-shell';
  static readonly imagePath = 'assets/enemies/howitzer/howitzer-shell.png';
  static readonly frame = { w: 192, h: 96 };
  // Болванка на поле крупнее снаряда тяжёлого танка: дугу должно быть видно издалека.
  static readonly scale = 0.42;
  // Хитбокс по стальному телу, без пустого поля кадра.
  static readonly bodySize = { w: 108, h: 26, x: 42, y: 35 };
  static readonly reach = 16;
  static readonly baseHp = 50;
  // Горизонтальная скорость без темпа. Дуга подбирает время полёта под это число.
  static readonly speed = 340;
  // Ускорение вниз, пиксели в секунду за секунду. Темп множит и скорость, и это число.
  static readonly gravity = 520;
  // Вершина дуги не выше этой линии, пока дуло ещё далеко от верха поля.
  static readonly peakMin = 48;
  // Если после удержания на поле дуга почти не поднимается, выстрел идёт свободной дугой за верх сцены.
  static readonly minRise = 24;

  hp: number;
  readonly maxHp: number;
  private flightVx = 0;
  private flightVy = 0;
  private elapsedMs = 0;

  constructor(scene: Scene, x: number, y: number, damage: number) {
    super(scene, x, y, damage, HowitzerShell.textureKey);
    if (scene.textures.exists(HowitzerShell.textureKey)) {
      setTextureFilter(scene.textures.get(HowitzerShell.textureKey), Phaser.Textures.FilterMode.NEAREST);
    }
    this.maxHp = difficultyHealth(HowitzerShell.baseHp);
    this.hp = this.maxHp;
    this.setScale(HowitzerShell.scale);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(HowitzerShell.bodySize.w, HowitzerShell.bodySize.h);
    body.setOffset(HowitzerShell.bodySize.x, HowitzerShell.bodySize.y);
  }

  // Дуга от дула к танку. Пока дуло низко, скорость растёт, пока вершина не опустится ниже peakMin.
  // У верхнего края такое ускорение сплющивает полёт в диагональ: тогда снаряд летит свободной дугой.
  static arc(from: WorldPoint, to: WorldPoint): { vx: number; vy: number } {
    const held = HowitzerShell.fieldArc(from, to);
    if (from.y - HowitzerShell.peakOf(from, held) >= HowitzerShell.minRise) {
      return held;
    }
    return HowitzerShell.freeArc(from, to);
  }

  private static fieldArc(from: WorldPoint, to: WorldPoint): { vx: number; vy: number } {
    const dx = to.x - from.x;
    let speed = HowitzerShell.speed;
    const g = HowitzerShell.gravity;
    for (let i = 0; i < 10; i += 1) {
      const span = Math.max(80, Math.abs(dx));
      const time = span / speed;
      const vx = dx / time;
      const vy = (to.y - from.y - 0.5 * g * time * time) / time;
      if (vy >= 0) {
        return { vx, vy };
      }
      const peakAt = -vy / g;
      const peak = from.y + vy * peakAt + 0.5 * g * peakAt * peakAt;
      if (peak >= HowitzerShell.peakMin) {
        return { vx, vy };
      }
      speed *= 1.2;
    }
    const time = Math.max(0.4, Math.abs(dx) / speed);
    return {
      vx: dx / time,
      vy: (to.y - from.y - 0.5 * g * time * time) / time,
    };
  }

  // Свободная дуга на своей скорости: вершина может уйти выше поля, к танку снаряд всё равно приходит.
  private static freeArc(from: WorldPoint, to: WorldPoint): { vx: number; vy: number } {
    const dx = to.x - from.x;
    const span = Math.max(80, Math.abs(dx));
    const time = span / HowitzerShell.speed;
    return {
      vx: dx / time,
      vy: (to.y - from.y - 0.5 * HowitzerShell.gravity * time * time) / time,
    };
  }

  private static peakOf(from: WorldPoint, flight: { vx: number; vy: number }): number {
    if (flight.vy >= 0) {
      return from.y;
    }
    const peakAt = -flight.vy / HowitzerShell.gravity;
    return from.y + flight.vy * peakAt + 0.5 * HowitzerShell.gravity * peakAt * peakAt;
  }

  launchArc(from: WorldPoint, to: WorldPoint): this {
    const flight = HowitzerShell.arc(from, to);
    this.flightVx = flight.vx;
    this.flightVy = flight.vy;
    this.elapsedMs = 0;
    this.setPosition(from.x, from.y);
    this.syncPace();
    return this;
  }

  flownMs(): number {
    return this.elapsedMs;
  }

  override bounce(angle: number): void {
    const speed = Math.hypot(this.flightVx, this.flightVy) || HowitzerShell.speed;
    this.flightVx = Math.cos(angle) * speed;
    this.flightVy = Math.sin(angle) * speed;
    super.bounce(angle);
  }

  // Снимает здоровье. true — снаряд сбит и уже уничтожен.
  hurt(amount: number): boolean {
    if (!this.active || amount <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp > 0) {
      this.setTint(0xffccaa);
      this.scene.time.delayedCall(70, () => {
        if (this.active) {
          this.clearTint();
        }
      });
      return false;
    }
    this.burst();
    return true;
  }

  // Лазер и стена сбивают болванку целиком, без остатка здоровья.
  down(): void {
    if (!this.active) {
      return;
    }
    this.hp = 0;
    this.burst();
  }

  burst(): void {
    if (!this.active) {
      return;
    }
    const x = this.x;
    const y = this.y;
    // Phaser после destroy снимает scene. Разрыв берёт сцену, пока снаряд ещё на поле.
    const scene = this.scene;
    this.destroy();
    shellBurstAt(scene, x, y);
  }

  override flightAngle(): number {
    return Math.atan2(this.flightVy, this.flightVx);
  }

  override syncPace(): void {
    if (!this.active) {
      return;
    }
    const haste = enemyHasteOf(this.scene.registry);
    this.setVelocity(this.flightVx * haste, this.flightVy * haste);
    this.setRotation(Phaser.Math.Angle.Wrap(this.flightAngle() - Math.PI));
  }

  preUpdate(_time: number, delta: number): void {
    if (!this.active || this.scene.time.paused || this.scene.physics.world.isPaused) {
      return;
    }
    if (this.scene.registry.get('combat') === false) {
      return;
    }
    this.elapsedMs += delta;
    const haste = enemyHasteOf(this.scene.registry);
    this.flightVy += HowitzerShell.gravity * (delta / 1000) * haste;
    this.syncPace();
  }

  protected override reportShot(): void {}
}
