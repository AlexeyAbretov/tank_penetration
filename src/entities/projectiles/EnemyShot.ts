// Пуля врага: маленькая картинка с физическим телом и своим уроном.

import { type GameObjects, Physics, type Scene } from 'phaser';
import { difficultyDamage } from '@/difficulty';
import { enemyHasteOf } from '@/gameConfig';
import { BULLET_FRAME, BULLET_PAINT, type BulletPaint } from '@/gfx/looks';
import { bake } from '@/gfx/bake';
import { playGunnerShot } from '@/sounds/GunnerShot';

// Image, не Sprite: у пули нет покадровой анимации, только одна текстура enemy-bullet.
export class EnemyShot extends Physics.Arcade.Image {
  // Урон этой пули. Вид задаёт своё число при создании.
  readonly damage: number;
  // Скорость без темпа. launch запоминает её, syncPace умножает на текущий множитель.
  private flightSpeed = 0;
  // Курс в радианах. Нос исходной картинки может смотреть в любую сторону.
  protected heading = 0;
  // Броня уже отвела этот выстрел. Повторное касание танка урона не наносит.
  private bounced = false;
  // Узкий хитбокс по форме пули. Попадание в танк сцена проверяет отдельно, по координате.
  static readonly bodySize = { w: 14, h: 8 };

  protected static readonly imageKey = 'enemy-bullet';

  // Короткая жёлтая пуля, 18×8. Светлый носик справа, в игре картинку ещё поворачивают по углу полёта.
  protected static ensureTextures(scene: Scene): void {
    if (scene.textures.exists(EnemyShot.imageKey)) {
      return;
    }
    bake(scene, EnemyShot.imageKey, BULLET_FRAME.w, BULLET_FRAME.h, (g) => this.render(g));
  }

  protected static render(g: GameObjects.Graphics, paint: BulletPaint = BULLET_PAINT): void {
    g.fillStyle(paint.body);
    g.fillRoundedRect(0, 1, 18, 6, 2);
    g.fillStyle(paint.tip);
    g.fillRect(12, 2, 5, 4);
  }

  constructor(scene: Scene, x: number, y: number, damage: number, texture = EnemyShot.imageKey) {
    EnemyShot.ensureTextures(scene);

    super(scene, x, y, texture);
    
    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Урон выстрела, уже со сложностью. Рикошет бьёт врагов тем же числом.
    this.damage = difficultyDamage(damage);
    // Чуть выше солдат (10) и чуть ниже снаряда танка (15), чтобы вспышки читались.
    this.setDepth(14);

    const body = this.body as Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setSize(EnemyShot.bodySize.w, EnemyShot.bodySize.h);
  }

  hasBounced(): boolean {
    return this.bounced;
  }

  // Новый курс без хлопка выстрела: патрон уже в полёте.
  bounce(angle: number): void {
    this.bounced = true;
    this.heading = angle;
    // Поверх корпуса: иначе рикошет не виден, пока картинка ещё на силуэте.
    this.setDepth(26);
    this.syncPace();
  }

  // Запускает пулю под углом angle (радианы) со скоростью speed (пиксели в секунду).
  // Возвращает this, чтобы при желании писать цепочкой: new EnemyShot(...).launch(...).
  launch(angle: number, speed: number): this {
    this.flightSpeed = speed;
    this.heading = angle;
    this.syncPace();
    this.reportShot();
    return this;
  }

  // Каждая пуля звучит отдельно. Ракета переопределяет этот метод и играет звук пуска.
  protected reportShot(): void {
    playGunnerShot(this.scene);
  }

  // Та же траектория, другая скорость. Смена темпа догоняет уже летящие пули.
  syncPace(): void {
    if (this.flightSpeed <= 0) {
      return;
    }
    const haste = enemyHasteOf(this.scene.registry);
    const angle = this.flightAngle();
    // cos даёт долю скорости по X, sin — по Y. Угол 0 — строго вправо, Math.PI — строго влево.
    this.setVelocity(Math.cos(angle) * this.flightSpeed * haste, Math.sin(angle) * this.flightSpeed * haste);
    this.face();
  }

  // Броня определяет грань входа по направлению движения.
  flightAngle(): number {
    return this.heading;
  }

  protected face(): void {
    this.setRotation(this.heading);
  }
}
