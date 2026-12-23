// Багги с блоком ракет. Выезжает справа и встаёт у дальнего от танка края.
// Залп растёт с номером волны, как урон остальных врагов: +1 каждые 10 волн, потолок 8.
// Ракеты выходят по очереди из разных трубок и сходятся к танку разными дугами.
// Огонь пуска — сзади своей трубки. Колёса крутятся, пока машина едет: метка на ступице это показывает.
// Сгоревший корпус остаётся на поле. Взрыв разнимает его пополам, ионный столб режет вдоль луча.

import Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { bake } from '@/gfx/bake';
import { setTextureFilter } from '@/gfx/textureFilter';
import { cutWreck, type WreckCut } from '@/gfx/cutWreck';
import { spawnWreckDebris } from '@/gfx/wreckDebris';
import { vehicleDeathBlast } from '@/gfx/vehicleBlast';
import { wreckSmokeAt } from '@/gfx/wreckSmoke';
import type { WorldPoint } from '@/types/WorldPoint';
import { RangedEnemy } from './RangedEnemy';
import { GuidedRocket } from '../projectiles/GuidedRocket';

type Axle = { key: string; cx: number; cy: number };

type Wheel = { image: Phaser.GameObjects.Image; cx: number; cy: number };

export class RocketBuggy extends RangedEnemy {
  static readonly debutWave = 30;

  // Корпус толще штурмовика этой волны на волну дебюта.
  // Иначе первая живая машина, на 31-й, выходила бы с рангом 2.
  static hpForWave(wave: number): number {
    return this.waveHp(wave) + this.debutWave;
  }
  static readonly coinReward = 3;
  readonly coinReward = RocketBuggy.coinReward;
  // Холст картинки. Низ шин почти на последней строке.
  static readonly frame = { w: 160, h: 90 };
  static readonly placed = {
    scale: 1,
    originX: 0.5,
    originY: 1,
    bodyW: 140,
    bodyH: 66,
    bodyX: 16,
    bodyY: 22,
  };
  // Ось блока на кадре: носики слева и выше, казённик правее и ниже. Огонь пуска идёт вдоль неё, не по изгибу ракеты.
  static readonly pod = {
    nose: { x: 127, y: 29 },
    back: { x: 144, y: 35 },
  };
  // Носик слева, казённик правее. Сверху вниз: каждая следующая ракета берёт свой изгиб.
  // spread в радианах: минус выше линии на танк, плюс ниже. Лишние ракеты залпа идут по трубкам по кругу.
  static readonly tubes = [
    { nose: { x: 125, y: 25 }, back: { x: 146, y: 30 }, spread: -0.42 },
    { nose: { x: 126, y: 30 }, back: { x: 145, y: 34 }, spread: -0.14 },
    { nose: { x: 127, y: 34 }, back: { x: 144, y: 37 }, spread: 0.14 },
    { nose: { x: 128, y: 37 }, back: { x: 143, y: 40 }, spread: 0.42 },
  ] as const;
  // Центр шины на кадре. Круг забирает покрышку вместе с диском, иначе диск крутится внутри шины на кузове.
  static readonly wheelRadius = 18;
  static readonly axles: readonly Axle[] = [
    { key: 'buggy-wheel-0', cx: 42, cy: 71 },
    { key: 'buggy-wheel-1', cx: 133, cy: 71 },
  ];
  static readonly bodyKey = 'buggy-body';
  static readonly corpseKey = 'buggy-wreck';
  static readonly flameKey = 'buggy-flame';
  static readonly imagePath = 'assets/enemies/buggy/buggy-0.png';
  static readonly wreckPath = 'assets/enemies/buggy/buggy-wreck.png';
  // Две ракеты, пока номер волны меньше 10. Дальше +1 за каждые 10, не больше восьми.
  static readonly rocketMin = 2;
  static readonly rocketEvery = 10;
  static readonly rocketMax = 8;
  // Пауза после последней ракеты залпа. Между ракетами хватает, чтобы каждая вышла отдельно.
  static readonly shotInterval = 3000;
  static readonly burstGap = 400;
  // Чуть быстрее ракеты ракетчика: залп из нескольких не должен висеть на полполя.
  static readonly shotSpeed = 340;
  static readonly flashPop = { scale: 1.5, ms: 160 };
  // Капот и кабина на кадре. Та же вспышка, что у пикапа: два клуба на корпусе, не у колёс.
  static readonly blast = [
    { x: 42, y: 41 },
    { x: 95, y: 44 },
  ] as const;
  // Пламя на капоте остова. Отсюда поднимается дым, и он остаётся на носовой половине.
  static readonly hoodFlame = { x: 43, y: 43 };
  // Шов за кабиной: блок ракет остаётся на корме. Шины на остове круглые, как у живой машины.
  private static readonly apart = {
    splitX: 108,
    hingeY: 50,
  };

  override readonly hitRadius = 72;
  // Струя огнемёта сажает огонь на капот, а не на блок ракет.
  readonly flameSeat = 'hood' as const;
  // Носики ракет, блок, кабина, подъём капота, кузов, днище между колёсами и квадраты шин.
  // Один прямоугольник оставлял воздух над капотом. Квадрат шины не крутится вместе с колесом.
  static readonly hitParts = [
    { bodyX: 119, bodyY: 4, bodyW: 9, bodyH: 18 },
    { bodyX: 118, bodyY: 21, bodyW: 40, bodyH: 23 },
    { bodyX: 69, bodyY: 21, bodyW: 51, bodyH: 23 },
    { bodyX: 57, bodyY: 42, bodyW: 16, bodyH: 3 },
    { bodyX: 14, bodyY: 44, bodyW: 143, bodyH: 28 },
    { bodyX: 66, bodyY: 72, bodyW: 45, bodyH: 2 },
    { bodyX: 24, bodyY: 53, bodyW: 37, bodyH: 36 },
    { bodyX: 115, bodyY: 53, bodyW: 37, bodyH: 36 },
  ] as const;

  // Габарит составной фигуры: ширина для напалма и мин, центр для прицела.
  override hitRect(): { left: number; top: number; right: number; bottom: number } {
    return RocketBuggy.unionRects(this.hitRects());
  }

  override hitRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    return RocketBuggy.hitParts.map((part) => this.rectFromFit(RocketBuggy.frame, part));
  }

  override ionSole(): number {
    const rect = this.hitRect();
    return (rect.right - rect.left) / 2;
  }

  // Корма на несколько пикселей внутри текущего правого края. Нос смотрит влево, к танку.
  // Край читается каждый кадр: сузившееся окно не оставляет машину за кадром.
  protected get holdX(): number {
    return GAME.width - RocketBuggy.frame.w * (1 - RocketBuggy.placed.originX) * RocketBuggy.placed.scale - 6;
  }
  protected readonly fireDelay = RocketBuggy.shotInterval;
  protected override readonly burstGap = RocketBuggy.burstGap;
  protected readonly bulletSpeed = RocketBuggy.shotSpeed;
  protected readonly shotDamage = 2;
  protected readonly idleTexture = RocketBuggy.bodyKey;
  // Дуло считает shotPose по трубкам. Это поле родитель требует, выстрел его не читает.
  protected readonly muzzle = { x: 0, y: 0 };

  private readonly wheels: Wheel[] = [];
  // Какая трубка стреляет следующей. Залп длиннее четырёх труб идёт по ним по второму кругу.
  private tubeCursor = 0;
  private firedTube: (typeof RocketBuggy.tubes)[number] = RocketBuggy.tubes[0];
  private smoke?: Phaser.GameObjects.Particles.ParticleEmitter;
  // Столб снял спрайт, а дым остался на половине капота и гаснет вместе с ней.
  private smokeFollows = false;

  static salvoFor(wave: number): number {
    const extra = Math.floor(Math.max(0, wave) / RocketBuggy.rocketEvery);
    return Math.min(RocketBuggy.rocketMax, RocketBuggy.rocketMin + extra);
  }

  static preload(scene: Phaser.Scene): void {
    scene.load.image('buggy-0', RocketBuggy.imagePath);
    scene.load.image(RocketBuggy.corpseKey, RocketBuggy.wreckPath);
  }

  static ensureTextures(scene: Phaser.Scene): void {
    RocketBuggy.splitWheels(scene);
    if (!scene.textures.exists(RocketBuggy.flameKey)) {
      bake(scene, RocketBuggy.flameKey, 28, 16, (g) => RocketBuggy.renderFlame(g));
    }
    for (const key of [RocketBuggy.bodyKey, RocketBuggy.corpseKey, ...RocketBuggy.axles.map((axle) => axle.key), RocketBuggy.flameKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
    if (scene.anims.exists('buggy-drive')) {
      scene.anims.remove('buggy-drive');
    }
    if (scene.textures.exists(RocketBuggy.bodyKey)) {
      scene.anims.create({
        key: 'buggy-drive',
        frames: [{ key: RocketBuggy.bodyKey }],
        frameRate: 1,
        repeat: -1,
      });
    }
  }

  // Длина залпа на всю жизнь этого тела. Фабрика зовёт и при выходе, и при загрузке.
  override setDamageWave(wave: number): void {
    super.setDamageWave(wave);
    this.burstCount = RocketBuggy.salvoFor(wave);
  }

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    hp: number,
    shots: Phaser.Physics.Arcade.Group,
    fireTarget: WorldPoint,
  ) {
    super(scene, x, y, hp, RocketBuggy.bodyKey, 'buggy-drive', 0xd06028, shots, fireTarget);
    const placed = RocketBuggy.placed;
    this.setScale(placed.scale);
    this.setOrigin(placed.originX, placed.originY);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(placed.bodyW, placed.bodyH);
    body.setOffset(placed.bodyX, placed.bodyY);
    this.hpBarWidth = 54;
    for (const axle of RocketBuggy.axles) {
      if (!scene.textures.exists(axle.key)) {
        continue;
      }
      const image = scene.add.image(x, y, axle.key);
      image.setOrigin(0.5, 0.5);
      this.wheels.push({ image, cx: axle.cx, cy: axle.cy });
    }
    this.once('destroy', () => {
      this.dropWheels();
      if (!this.smokeFollows) {
        this.smoke?.destroy();
      }
    });
    this.poseWheels(0);
  }

  override mechanical(): boolean {
    return true;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.poseWheels(delta);
  }

  override march(): void {
    const speed = 82 + this.paceRank * 2 + Phaser.Math.Between(0, 8);
    this.marchAt(speed);
  }

  // Носик очередной трубки. Угол — ось блока плюс свой изгиб, поэтому ракеты не ложатся на одну линию.
  protected override shotPose(): { x: number; y: number; angle: number } {
    const tube = RocketBuggy.tubes[this.tubeCursor % RocketBuggy.tubes.length];
    this.tubeCursor += 1;
    this.firedTube = tube;
    const nose = this.framePoint(tube.nose.x, tube.nose.y);
    const back = this.framePoint(tube.back.x, tube.back.y);
    const along = Math.atan2(nose.y - back.y, nose.x - back.x);
    return {
      x: nose.x,
      y: nose.y,
      angle: along + tube.spread,
    };
  }

  protected override spawnShot(x: number, y: number, angle: number): void {
    const rocket = new GuidedRocket(this.scene, x, y, this.shotHit(), this.fireTarget, this.firedTube.spread);
    this.shots.add(rocket);
    rocket.launch(angle, this.bulletSpeed);
  }

  // Язык растёт из казённика этой трубки назад вдоль блока. Изгиб ракеты огонь не поворачивает.
  protected override onFire(_x: number, _y: number, _angle: number): void {
    const back = this.framePoint(this.firedTube.back.x, this.firedTube.back.y);
    const nose = this.framePoint(RocketBuggy.pod.nose.x, RocketBuggy.pod.nose.y);
    const tail = this.framePoint(RocketBuggy.pod.back.x, RocketBuggy.pod.back.y);
    const along = Math.atan2(nose.y - tail.y, nose.x - tail.x);
    const flame = this.scene.add.image(back.x, back.y, RocketBuggy.flameKey);
    flame.setOrigin(1, 0.5);
    flame.setRotation(along);
    flame.setBlendMode(Phaser.BlendModes.ADD);
    flame.setDepth(this.depth + 1);
    this.scene.tweens.add({
      targets: flame,
      alpha: 0,
      scale: RocketBuggy.flashPop.scale,
      duration: RocketBuggy.flashPop.ms,
      onComplete: () => flame.destroy(),
    });
  }

  // Столб режет сгоревший кадр. Живые колёса на нём уже нарисованы, отдельные круги не режем.
  protected override prepareSever(): void {
    this.setTexture(RocketBuggy.corpseKey);
    this.setOrigin(RocketBuggy.placed.originX, RocketBuggy.placed.originY);
  }

  protected override severGear(): readonly Phaser.GameObjects.Image[] {
    return [];
  }

  // Остов уже лежит на колёсах. Столб только режет его, набок машина не валится.
  protected override severGround(): number | null {
    return null;
  }

  // Дым из щели капота едет с той половиной, на которой щель осталась.
  protected override rideSever(
    angle: number,
    halves: readonly [Phaser.GameObjects.Image, Phaser.GameObjects.Image],
  ): void {
    const smoke = this.smoke;
    const hood = halves[this.hoodSide(angle) >= 0 ? 0 : 1];
    if (!smoke || !hood) {
      return;
    }
    this.smokeFollows = true;
    const scene = this.scene;
    const place = () => {
      if (!smoke.scene || !hood.active) {
        return;
      }
      const ox = hood.originX * RocketBuggy.frame.w;
      const oy = hood.originY * RocketBuggy.frame.h;
      const flame = RocketBuggy.hoodFlame;
      const lx = (flame.x - ox) * hood.scaleX;
      const ly = (flame.y - oy) * hood.scaleY;
      const cos = Math.cos(hood.rotation);
      const sin = Math.sin(hood.rotation);
      smoke.setPosition(hood.x + lx * cos - ly * sin, hood.y + lx * sin + ly * cos);
    };
    const follow = () => {
      if (!smoke.scene || !hood.active) {
        scene.events.off(Phaser.Scenes.Events.UPDATE, follow);
        return;
      }
      place();
    };
    place();
    scene.events.on(Phaser.Scenes.Events.UPDATE, follow);
    hood.once('destroy', () => {
      scene.events.off(Phaser.Scenes.Events.UPDATE, follow);
      if (smoke.scene) {
        smoke.destroy();
      }
    });
  }

  private hoodSide(angle: number): number {
    const ox = this.originX * RocketBuggy.frame.w;
    const oy = this.originY * RocketBuggy.frame.h;
    const flame = RocketBuggy.hoodFlame;
    const lx = (flame.x - ox) * this.scaleX;
    const ly = (flame.y - oy) * this.scaleY;
    const cos = Math.cos(this.rotation);
    const sin = Math.sin(this.rotation);
    const wx = lx * cos - ly * sin;
    const wy = lx * sin + ly * cos;
    return wx * -Math.sin(angle) + wy * Math.cos(angle);
  }

  protected override corpseTexture(): string | null {
    return RocketBuggy.corpseKey;
  }

  // Вспышка и дым в момент гибели. Живые круги колёс снимаются: на остове шины уже нарисованы.
  protected override onDie(slain: boolean): void {
    this.dropWheels();
    if (!slain) {
      return;
    }
    const [front, rear] = RocketBuggy.blast;
    vehicleDeathBlast(this.scene, this.framePoint(front.x, front.y), this.framePoint(rear.x, rear.y));
    const at = this.framePoint(RocketBuggy.hoodFlame.x, RocketBuggy.hoodFlame.y);
    this.smoke = wreckSmokeAt(this.scene, at.x, at.y, this.scaleX);
  }

  // Мина, артиллерия, залп и авиабомба передают центр разрыва. От них кузов расходится по шву,
  // колёса выкатываются. Столб ионной пушки режет тот же сгоревший кадр вдоль луча.
  // Пуля и огонь этот центр не передают: остаётся целый остов.
  override kill(blastAt?: WorldPoint): void {
    if (this.outOfCombat || this.hp > 0 || !blastAt) {
      super.kill(blastAt);
      return;
    }
    const cut = RocketBuggy.cutApart(this.scene);
    super.kill();
    if (!cut) {
      return;
    }
    this.setVisible(false);
    this.spawnApart(cut);
  }

  // Едет влево: верх покрышки уходит влево, это отрицательный угол при vx < 0.
  private poseWheels(delta: number): void {
    const scale = this.scaleX;
    const live =
      !this.outOfCombat && !this.scene.time.paused && this.scene.registry.get('combat') !== false;
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    const vx = live && body?.enable ? body.velocity.x : 0;
    for (const wheel of this.wheels) {
      if (!wheel.image.active) {
        continue;
      }
      const at = this.framePoint(wheel.cx, wheel.cy);
      wheel.image.setPosition(at.x, at.y);
      wheel.image.setScale(scale);
      wheel.image.setDepth(this.depth);
      if (Math.abs(vx) > 1) {
        wheel.image.rotation += (vx / (RocketBuggy.wheelRadius * scale)) * (delta / 1000);
      }
    }
  }

  private framePoint(px: number, py: number): { x: number; y: number } {
    const frame = RocketBuggy.frame;
    return {
      x: this.x + (px - this.originX * frame.w) * this.scaleX,
      y: this.y + (py - this.originY * frame.h) * this.scaleY,
    };
  }

  // Кузов без шин и два круга: покрышка и диск одной картинкой. Метка на диске уезжает вместе с кругом.
  private static splitWheels(scene: Phaser.Scene): void {
    if (scene.textures.exists(RocketBuggy.bodyKey) || !scene.textures.exists('buggy-0')) {
      return;
    }
    const source = scene.textures.get('buggy-0').getSourceImage() as CanvasImageSource;
    const { w, h } = RocketBuggy.frame;
    const body = document.createElement('canvas');
    body.width = w;
    body.height = h;
    const ctx = body.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.drawImage(source, 0, 0);
    const radius = RocketBuggy.wheelRadius;
    const size = radius * 2;
    for (const axle of RocketBuggy.axles) {
      const wheel = document.createElement('canvas');
      wheel.width = size;
      wheel.height = size;
      const wheelCtx = wheel.getContext('2d');
      if (!wheelCtx) {
        return;
      }
      wheelCtx.save();
      wheelCtx.beginPath();
      wheelCtx.arc(radius, radius, radius, 0, Math.PI * 2);
      wheelCtx.clip();
      wheelCtx.drawImage(source, axle.cx - radius, axle.cy - radius, size, size, 0, 0, size, size);
      wheelCtx.restore();
      if (!RocketBuggy.publish(scene, axle.key, wheel)) {
        return;
      }
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(axle.cx, axle.cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    RocketBuggy.publish(scene, RocketBuggy.bodyKey, body);
  }

  private static publish(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): boolean {
    if (scene.textures.exists(key)) {
      return true;
    }
    const added = scene.textures.addCanvas(key, canvas);
    if (!added) {
      return false;
    }
    setTextureFilter(added, Phaser.Textures.FilterMode.NEAREST);
    return true;
  }

  // Правый край — срез трубы, языки растут влево. Поворот кладёт их назад вдоль блока.
  private static renderFlame(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0xff6a18, 1);
    g.fillTriangle(2, 8, 26, 2, 26, 14);
    g.fillStyle(0xffee66, 1);
    g.fillTriangle(10, 8, 26, 5, 26, 11);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(22, 8, 2);
  }

  private dropWheels(): void {
    for (const wheel of this.wheels) {
      if (wheel.image.active) {
        wheel.image.destroy();
      }
    }
  }

  private spawnApart(cut: WreckCut): void {
    spawnWreckDebris(
      this, cut, RocketBuggy.frame, RocketBuggy.apart.hingeY,
      (x, y) => this.framePoint(x, y), RocketBuggy.hoodFlame, this.smoke,
    );
  }

  private static cutApart(scene: Phaser.Scene): WreckCut | null {
    const radius = RocketBuggy.wheelRadius;
    return cutWreck(scene, RocketBuggy.corpseKey, RocketBuggy.frame, {
      splitX: RocketBuggy.apart.splitX,
      wheels: RocketBuggy.axles.map(({ cx, cy }) => ({
        x0: cx - radius, y0: cy - radius, x1: cx + radius, y1: cy + radius,
      })),
      wheelSlot: RocketBuggy.wheelSlot,
    });
  }

  private static wheelSlot(x: number, y: number): number {
    const radius = RocketBuggy.wheelRadius;
    for (let i = 0; i < RocketBuggy.axles.length; i += 1) {
      const axle = RocketBuggy.axles[i];
      if (!axle) {
        continue;
      }
      if (Math.hypot(x - axle.cx, y - axle.cy) <= radius) {
        return i;
      }
    }
    return -1;
  }

  private static unionRects(
    parts: readonly { left: number; top: number; right: number; bottom: number }[],
  ): { left: number; top: number; right: number; bottom: number } {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const part of parts) {
      left = Math.min(left, part.left);
      top = Math.min(top, part.top);
      right = Math.max(right, part.right);
      bottom = Math.max(bottom, part.bottom);
    }
    return { left, top, right, bottom };
  }
}
