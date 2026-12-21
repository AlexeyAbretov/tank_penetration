// Лазер под танком. Корпус стоит на месте, башня поворачивается к ракете в момент выстрела.

import Phaser, { GameObjects } from 'phaser';
import { exhaustAt, idleShift } from '@/gfx/engine';
import { wreckHull } from '@/gfx/hullWreck';
import { paintQuiet } from '@/gfx/looks';
import { setTextureFilter } from '@/gfx/textureFilter';

export class LaserDefense extends GameObjects.Container {
  static readonly hullKey = 'laser-hull';
  static readonly turretKey = 'laser-turret';
  static readonly hullWreckKey = 'laser-hull-wreck';
  static readonly turretWreckKey = 'laser-turret-wreck';
  // Пути в public/. Строки буквальные: singlefile-сборка подменяет их на data:.
  static readonly images = {
    'laser-hull': 'assets/defenses/laser/laser-hull.png',
    'laser-turret': 'assets/defenses/laser/laser-turret.png',
    'laser-hull-wreck': 'assets/defenses/laser/laser-hull-wreck.png',
    'laser-turret-wreck': 'assets/defenses/laser/laser-turret-wreck.png',
  } as const;

  static readonly shop = {
    cost: 1000,
    fireIntervalMs: 3000,
    // Свежий пуск лазер не берёт: ракета успевает отойти от ракетчика.
    minFlightMs: 200,
  };

  // Очередь из магазина после проигрыша. Без покупок один луч, каждая покупка добавляет ещё один.
  static readonly shotMin = 1;
  static readonly shotMax = 3;
  // Пауза между лучами одной очереди. Одиночный выстрел её не ждёт.
  // Дольше вспышки луча, чтобы выстрелы не слипались в один.
  static readonly burstGap = 180;

  static get maxShotLevel(): number {
    return LaserDefense.shotMax - LaserDefense.shotMin;
  }

  static shotCount(level: number): number {
    const extra = Math.max(0, Math.round(level));
    return Math.min(LaserDefense.shotMax, LaserDefense.shotMin + extra);
  }

  // Магазин очков снимает по секунде. Короче 1 с луч не стреляет.
  static readonly minCooldownMs = 1_000;
  static readonly cooldownStepMs = 1_000;

  static get maxProgressCooldownLevel(): number {
    return (LaserDefense.shop.fireIntervalMs - LaserDefense.minCooldownMs) / LaserDefense.cooldownStepMs;
  }

  static fireIntervalFor(level: number): number {
    const cut = Math.max(0, Math.round(level)) * LaserDefense.cooldownStepMs;
    return Math.max(LaserDefense.minCooldownMs, LaserDefense.shop.fireIntervalMs - cut);
  }

  // Ось — ноль контейнера, это пятка линзы на крыше. belowBelly опускает пятку ниже днища танка.
  static readonly mount = { belowBelly: 100 };

  // Корпус: крыша картинки на пятке линзы, середина гусениц под осью.
  // Линза: ось на нижней пятке, стекло смотрит вправо, луч выходит из середины стекла.
  static readonly layout = {
    hullX: 1.5,
    hullY: 13,
    turretOriginX: 43 / 96,
    turretOriginY: 53 / 64,
    muzzleX: 19,
    muzzleY: -23,
    // Корма слева: машина смотрит вправо. Дым выходит из крыши у заднего края.
    exhaustX: -40,
    exhaustY: 6,
  };

  private readonly hull: Phaser.GameObjects.Image;
  private readonly turret: Phaser.GameObjects.Image;
  private engine?: Phaser.GameObjects.Particles.ParticleEmitter;
  // Сдвиг фазы, чтобы лазер не дрожал в тот же такт, что танк.
  private engineMs = 900;
  private readonly pivotPoint = new Phaser.Math.Vector2();
  private readonly muzzlePoint = new Phaser.Math.Vector2();
  private readonly exhaustPoint = new Phaser.Math.Vector2();

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    const layout = LaserDefense.layout;
    this.hull = scene.add.image(layout.hullX, layout.hullY, LaserDefense.hullKey);
    this.hull.setOrigin(0.5, 0.5);
    this.turret = scene.add.image(0, 0, LaserDefense.turretKey);
    this.turret.setOrigin(layout.turretOriginX, layout.turretOriginY);
    this.add([this.hull, this.turret]);

    const onIdle = (_time: number, delta: number) => this.idle(delta);
    scene.events.on(Phaser.Scenes.Events.PRE_UPDATE, onIdle);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.events.off(Phaser.Scenes.Events.PRE_UPDATE, onIdle);
      this.stopEngine();
    });
  }

  // Корпус и башня дрожат одним сдвигом. Выхлоп едет вместе с кормой.
  private idle(delta: number): void {
    if (!this.visible) {
      this.stopEngine();
      return;
    }
    this.engineMs += delta;
    const shift = idleShift(this.engineMs);
    const layout = LaserDefense.layout;
    this.hull.setPosition(layout.hullX + shift.x, layout.hullY + shift.y);
    this.turret.setPosition(shift.x, shift.y);

    this.getWorldTransformMatrix().transformPoint(layout.exhaustX + shift.x, layout.exhaustY + shift.y, this.exhaustPoint);
    const at = this.exhaustPoint;
    if (!this.engine) {
      this.engine = exhaustAt(this.scene, at.x, at.y, 0.75);
      return;
    }
    this.engine.setPosition(at.x, at.y);
  }

  private stopEngine(): void {
    this.engine?.destroy();
    this.engine = undefined;
  }

  static preload(scene: Phaser.Scene): void {
    for (const [key, path] of Object.entries(this.images)) {
      scene.load.image(key, path);
    }
  }

  // Корпус или башня. Прямоугольник чуть шире повёрнутой башни: клик по лучу не нужен.
  containsPoint(x: number, y: number): boolean {
    return this.hull.getBounds().contains(x, y) || this.turret.getBounds().contains(x, y);
  }

  // Серые корпус и башня, пока луч выключен.
  setQuiet(quiet: boolean): void {
    paintQuiet(this.hull, quiet);
    paintQuiet(this.turret, quiet);
  }

  // Гибель базы: хлопки по корпусу и остов. Скрытую в дебаге машину не трогаем.
  wreck(): void {
    if (!this.visible) {
      return;
    }
    this.stopEngine();
    wreckHull(this.scene, [
      { image: this.hull, wreckKey: LaserDefense.hullWreckKey },
      { image: this.turret, wreckKey: LaserDefense.turretWreckKey },
    ], 3);
    this.setVisible(false);
  }

  static ensureTextures(scene: Phaser.Scene): void {
    for (const key of [LaserDefense.hullKey, LaserDefense.turretKey, LaserDefense.hullWreckKey, LaserDefense.turretWreckKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
  }

  // Башня смотрит на точку, из линзы к ней тянется короткий луч.
  fireAt(x: number, y: number): void {
    const from = this.aimAt(x, y);
    this.drawBeam(from.x, from.y, x, y);
  }

  private aimAt(x: number, y: number): { x: number; y: number } {
    const pivot = this.pivotPoint;
    this.getWorldTransformMatrix().transformPoint(0, 0, pivot);
    const angle = Math.atan2(y - pivot.y, x - pivot.x);
    // Ствол остаётся в передней полусфере: в корпус танка он не разворачивается.
    this.turret.setRotation(Phaser.Math.Clamp(angle, -1.4, 1.4));

    const tip = this.muzzlePoint;
    this.turret.getWorldTransformMatrix().transformPoint(LaserDefense.layout.muzzleX, LaserDefense.layout.muzzleY, tip);
    return { x: tip.x, y: tip.y };
  }

  private drawBeam(x1: number, y1: number, x2: number, y2: number): void {
    const beam = this.scene.add.graphics().setDepth(26);
    beam.lineStyle(3, 0x3ad4ff, 0.45);
    beam.lineBetween(x1, y1, x2, y2);
    beam.lineStyle(1, 0xe8fffd, 1);
    beam.lineBetween(x1, y1, x2, y2);
    this.scene.tweens.add({
      targets: beam,
      alpha: 0,
      duration: 140,
      onComplete: () => beam.destroy(),
    });
  }
}
