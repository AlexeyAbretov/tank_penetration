// Ракетчик: на марше труба уже в кадре шага.
// На рубеже садится на колено без рук, а руки с РПГ — одна картинка.
// Она крутится вокруг плеча и отъезжает при пуске.

import Phaser, { type Scene } from 'phaser';
import { activeDifficulty } from '@/difficulty';
import { enemyHasteOf, GAME } from '@/gameConfig';
import { frameBits, imageBit, type GibCut } from '@/gfx/gibs';
import { LAUNCHER_FRAME, ROCKET_FLASH_FRAME } from '@/gfx/looks';
import { bake } from '@/gfx/bake';
import { setTextureFilter } from '@/gfx/textureFilter';
import { smokePuffKey } from '@/gfx/smokePuff';
import { weaponOffset } from '@/gfx/weaponOffset';
import type { EnemySave } from '@/types/EnemySave';
import type { WorldPoint } from '@/types/WorldPoint';
import { RangedEnemy } from './RangedEnemy';
import { Rocket } from '../projectiles/Rocket';

type ShiftPhase = 'approach' | 'aim' | 'recoil' | 'seek' | 'move';

export class RocketInfantry extends RangedEnemy {
  static readonly debutWave = 20;
  // Тот же цикл, что у штурмовика: контакт, подъём, пронос и то же другой ногой.
  static readonly walkFps = 9;
  static readonly corpseKey = 'rocketman-corpse';
  static readonly aimKey = 'rocketman-aim';
  static readonly launcherKey = 'rocketman-launcher';
  // Шесть кадров шага, 52×60. Подошва на строке 58, опора сразу под ней.
  static readonly frame = { w: 52, h: 60 };
  static readonly fit = {
    originX: 24 / 52,
    originY: 59 / 60,
    bodyW: 18,
    bodyH: 40,
    bodyX: 15,
    bodyY: 18,
  };
  // Габарит объединения кадров шага: каска, труба, ноги. Ширина для напалма и мин.
  static readonly hit = {
    bodyX: 2,
    bodyY: 1,
    bodyW: 49,
    bodyH: 58,
  };
  // Каска, труба с грудью, ноги. Один прямоугольник оставлял воздух над трубой и под ней.
  // На шаге труба торчит влево и выдвигает средний прямоугольник вперёд.
  static readonly hitParts = [
    { bodyX: 14, bodyY: 1, bodyW: 17, bodyH: 6 },
    { bodyX: 2, bodyY: 6, bodyW: 49, bodyH: 14 },
    { bodyX: 11, bodyY: 19, bodyW: 26, bodyH: 40 },
  ] as const;
  // Стойка на колене без рук, 40×61. Подошва на строке 59.
  static readonly aimFrame = { w: 40, h: 61 };
  static readonly aimFit = {
    originX: 20 / 40,
    originY: 60 / 61,
    bodyW: 32,
    bodyH: 44,
    bodyX: 4,
    bodyY: 16,
  };
  // Тело стойки на колене. Труба почти не выходит за этот прямоугольник.
  static readonly aimHit = {
    bodyX: 1,
    bodyY: 1,
    bodyW: 38,
    bodyH: 59,
  };
  // Каска, труба на плече, торс и ноги кадра rocketman-0. Труба шире каски и лежит отдельным куском.
  static readonly walkCuts: readonly GibCut[] = [
    { x: 15, y: 2, w: 16, h: 7 },
    { x: 8, y: 6, w: 38, h: 14 },
    { x: 14, y: 19, w: 20, h: 22 },
    { x: 12, y: 40, w: 21, h: 19 },
  ];
  // Стойка на колене. Руки с трубой в этот кадр не входят.
  static readonly aimCuts: readonly GibCut[] = [
    { x: 8, y: 1, w: 18, h: 16 },
    { x: 10, y: 16, w: 19, h: 23 },
    { x: 1, y: 38, w: 38, h: 22 },
  ];
  // Лежащее тело длиннее роста. 87 px длины к 57 px роста стоящего кадра.
  static readonly corpseFrame = { w: 89, h: 47 };
  static readonly corpseFit = {
    originX: 0.5,
    originY: 1,
    scale: RangedEnemy.placed.scale * (57 / 87),
  };
  // Середина среза относительно точки ног, труба строго влево.
  static get muzzleOffset(): { x: number; y: number } {
    const point = RocketInfantry.muzzleAt(0, 0, RocketInfantry.placed.scale, 0);
    return { x: point.x, y: point.y };
  }
  // Плечо на кадре стойки. Солдат смотрит влево, спина правее подбородка.
  // 27 — на 4 пикселя ближе к спине, чем первая посадка: труба не закрывала лицо.
  // 21 — на 4 пикселя ниже: кисть закрывает обрубок плеча.
  static readonly breech = { x: 30, y: 21 };
  // Вырез рук нарисован в том же масштабе, что тело. 1 не меняет толщину рукава.
  static readonly armsFit = 1;
  // Нос в пикселях стойки. Сдвиг (1, 7) − (31, 12) картинки рук.
  static readonly muzzleTip = {
    x: 30 + (1 - 31) * RocketInfantry.armsFit,
    y: 21 + (7 - 12) * RocketInfantry.armsFit,
  };
  // Плечо внутри картинки рук: верх рукава, под трубой.
  static readonly armsPivot = { x: 31, y: 12 };
  // От носа до среза раструба, в пикселях картинки рук. Струя выходит отсюда назад.
  static readonly tubeSpan = 47;
  // Отдача сильнее винтовки: труба тяжелее, удар читается дольше.
  static readonly recoilKick = { x: 8, climb: 0.06, ms: 160 };
  // Струя за раструбом: чуть шире трубы, держится дольше вспышки винтовки.
  static readonly flashPop = { x: 1, y: 0.9, ms: 180 };
  // Реже стрелка и пикапа. Три секунды — пауза между пусками.
  static readonly shotInterval = 3000;
  // Пауза поведения после пуска. Труба к этому моменту уже вернулась: её откат 160 мс.
  static readonly recoilHoldMs = 500;
  // Запас на остановку и посадку. Бой по нему режет доступный путь.
  static readonly sitMs = 350;
  // Дальше этого назад от рубежа ветеран и кошмар не отходят.
  static readonly maxBack = 40;
  // Медленнее пули, чтобы за ракетой успевал прочитаться дым.
  static readonly shotSpeed = 300;

  static readonly coinReward = 3;
  readonly coinReward = RocketInfantry.coinReward;
  // Три четверти текущей ширины. Стрелок встаёт на середине, этот дальше от танка.
  // Число не запоминается при выходе: иначе после сужения окна рубеж остаётся за правым краем.
  protected get holdX(): number {
    return (GAME.width * 3) / 4;
  }
  protected readonly fireDelay = RocketInfantry.shotInterval;
  protected readonly bulletSpeed = RocketInfantry.shotSpeed;
  // База ракеты. Прибавку волны добавляет предок.
  protected readonly shotDamage = 3;
  // Стойка пуска: тело без трубы. Пока идёт, в кадрах шага труба уже нарисована.
  protected readonly idleTexture = RocketInfantry.aimKey;
  protected readonly muzzle = RocketInfantry.muzzleOffset;

  // Руки с трубой поверх тела. Крутятся вокруг плеча.
  private launcher!: Phaser.GameObjects.Image;
  private readonly recoil = { x: 0, climb: 0 };
  private aim = 0;
  // approach — ещё идёт к рубежу. Дальше цикл после посадки.
  private phase: ShiftPhase = 'approach';
  private recoilLeft = 0;
  private destX = 0;
  private destY = 0;
  // Недавние высоты стойки: следующая точка не садится рядом с ними и не качается вверх-вниз.
  private recentY: number[] = [];
  private shotsSinceLong = 0;
  // Бой уже дал точку или отказ. Пока нет, seek ждёт.
  private postReady = false;

  // Шесть кадров бега с трубой, стойка без рук, руки с трубой поверх. Труп — последняя картинка.
  // Пути в public/. Строки буквальные: singlefile-сборка подменяет их на data:.
  static readonly images = {
    'rocketman-0': 'assets/enemies/rocketman/rocketman-0.png',
    'rocketman-1': 'assets/enemies/rocketman/rocketman-1.png',
    'rocketman-2': 'assets/enemies/rocketman/rocketman-2.png',
    'rocketman-3': 'assets/enemies/rocketman/rocketman-3.png',
    'rocketman-4': 'assets/enemies/rocketman/rocketman-4.png',
    'rocketman-5': 'assets/enemies/rocketman/rocketman-5.png',
    [RocketInfantry.aimKey]: 'assets/enemies/rocketman/rocketman-aim.png',
    [RocketInfantry.launcherKey]: 'assets/enemies/rocketman/rocketman-launcher.png',
    [RocketInfantry.corpseKey]: 'assets/enemies/rocketman/rocketman-corpse.png',
  } as const;

  static readonly frameKeys = (
    ['rocketman-0', 'rocketman-1', 'rocketman-2', 'rocketman-3', 'rocketman-4', 'rocketman-5'] as const
  );

  static preload(scene: Phaser.Scene): void {
    for (const [key, path] of Object.entries(this.images)) {
      scene.load.image(key, path);
    }
  }

  // Кадры и труба — файлы. Выхлоп за казёнником файла не имеет.
  static ensureTextures(scene: Scene): void {
    if (!scene.textures.exists('rocketman-flash')) {
      bake(scene, 'rocketman-flash', ROCKET_FLASH_FRAME.w, ROCKET_FLASH_FRAME.h, (g) =>
        this.renderFlash(g),
      );
    }
    const frames = this.frameKeys.filter((key) => scene.textures.exists(key));
    for (const key of [...frames, this.aimKey, this.corpseKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
    // Руки крутятся на любой угол. Ближний фильтр на повороте рвёт трубу, поэтому здесь сглаживание.
    for (const key of [this.launcherKey, 'rocketman-flash']) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.LINEAR);
      }
    }
    if (scene.anims.exists('rocketman-walk')) {
      scene.anims.remove('rocketman-walk');
    }
    scene.anims.create({
      key: 'rocketman-walk',
      frames: frames.map((key) => ({ key })),
      frameRate: this.walkFps,
      repeat: -1,
    });
  }

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    hp: number,
    shots: Phaser.Physics.Arcade.Group,
    fireTarget: WorldPoint,
  ) {
    // Оранжевая полоска: не красный штурмовик, не синий стрелок, не жёлтый пикап.
    super(scene, x, y, hp, RocketInfantry.frameKeys[0], 'rocketman-walk', 0xe07020, shots, fireTarget);
    this.launcher = scene.add.image(x, y, RocketInfantry.launcherKey);
    this.launcher.setOrigin(
      RocketInfantry.armsPivot.x / LAUNCHER_FRAME.w,
      RocketInfantry.armsPivot.y / LAUNCHER_FRAME.h,
    );
    this.launcher.setDepth(this.depth);
    const fit = RocketInfantry.fit;
    this.setOrigin(fit.originX, fit.originY);
    this.applyFit(fit);
    this.once('destroy', () => {
      this.scene.tweens.killTweensOf(this.recoil);
      this.launcher.destroy();
    });
    this.syncLauncher();
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.texture.key === RocketInfantry.aimKey) {
      this.setOrigin(RocketInfantry.aimFit.originX, RocketInfantry.aimFit.originY);
      this.applyFit(RocketInfantry.aimFit);
    } else if (this.texture.key === RocketInfantry.corpseKey) {
      this.setOrigin(RocketInfantry.corpseFit.originX, RocketInfantry.corpseFit.originY);
    } else {
      this.setOrigin(RocketInfantry.fit.originX, RocketInfantry.fit.originY);
      this.applyFit(RocketInfantry.fit);
    }
    this.syncLauncher();
  }

  override hitRect(): { left: number; top: number; right: number; bottom: number } {
    if (this.texture?.key === RocketInfantry.aimKey) {
      return this.rectFromFit(RocketInfantry.aimFrame, RocketInfantry.aimHit);
    }
    return this.rectFromFit(RocketInfantry.frame, RocketInfantry.hit);
  }

  override hitRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    // На колене труба — отдельная картинка и почти не выходит за стойку. На шаге она в кадре и тянет фигуру вперёд.
    if (this.texture?.key === RocketInfantry.aimKey) {
      return [this.hitRect()];
    }
    return RocketInfantry.hitParts.map((part) => this.rectFromFit(RocketInfantry.frame, part));
  }

  private applyFit(fit: { bodyW: number; bodyH: number; bodyX: number; bodyY: number }): void {
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (!body?.enable) {
      return;
    }
    body.setSize(fit.bodyW, fit.bodyH);
    body.setOffset(fit.bodyX, fit.bodyY);
  }

  protected override corpseTexture(): string | null {
    return RocketInfantry.corpseKey;
  }

  // На марше труба нарисована в кадре шага. На рубеже тело стоит на колене, а труба — отдельная картинка.
  protected override blastBits() {
    const aiming = this.texture.key === RocketInfantry.aimKey;
    const frame = aiming ? RocketInfantry.aimFrame : RocketInfantry.frame;
    const fit = aiming ? RocketInfantry.aimFit : RocketInfantry.fit;
    const bits = frameBits(this.scene, {
      key: aiming ? RocketInfantry.aimKey : RocketInfantry.frameKeys[0],
      cuts: aiming ? RocketInfantry.aimCuts : RocketInfantry.walkCuts,
      frameW: frame.w,
      frameH: frame.h,
      originX: fit.originX,
      originY: fit.originY,
      scale: this.scaleX,
      x: this.x,
      y: this.y,
    });
    if (!bits) {
      return null;
    }
    if (aiming && this.launcher.active) {
      bits.push(imageBit(this.launcher));
    }
    return bits;
  }

  stanceSave(): Pick<EnemySave, 'shift' | 'wait' | 'pause' | 'postX' | 'postY' | 'shots'> {
    if (this.phase === 'approach') {
      return {};
    }
    const saved: Pick<EnemySave, 'shift' | 'wait' | 'pause' | 'postX' | 'postY' | 'shots'> = {
      shift: this.phase === 'aim' ? 'aim' : this.phase,
      wait: Math.max(0, Math.round(this.fireCooldown)),
    };
    if (this.phase === 'recoil') {
      saved.pause = Math.max(0, Math.round(this.recoilLeft));
    }
    if (this.phase === 'move') {
      saved.postX = this.destX;
      saved.postY = this.destY;
    }
    if (this.shotsSinceLong > 0) {
      saved.shots = this.shotsSinceLong;
    }
    return saved;
  }

  restoreStance(saved: Pick<EnemySave, 'shift' | 'wait' | 'pause' | 'postX' | 'postY' | 'shots'>): void {
    if (saved.wait !== undefined) {
      this.fireCooldown = saved.wait;
    }
    if (saved.shots !== undefined) {
      this.shotsSinceLong = saved.shots;
    }
    // Старая запись без фазы: на рубеже садится, как раньше, и после первой ракеты входит в новый цикл.
    if (!saved.shift) {
      if (this.x <= this.holdX) {
        this.plant();
      }
      return;
    }
    if (saved.shift === 'move' && saved.postX !== undefined && saved.postY !== undefined) {
      this.destX = saved.postX;
      this.destY = saved.postY;
      this.phase = 'move';
      this.shooting = true;
      this.walkToPost();
      return;
    }
    this.plant();
    if (saved.shift === 'recoil') {
      this.phase = 'recoil';
      this.recoilLeft = saved.pause ?? RocketInfantry.recoilHoldMs;
      return;
    }
    if (saved.shift === 'seek') {
      this.phase = 'seek';
      this.postReady = false;
    }
  }

  get needsPost(): boolean {
    return this.phase === 'seek' && !this.postReady;
  }

  get shiftMode(): 'still' | 'standard' | 'veteran' | 'nightmare' {
    const id = activeDifficulty();
    if (id === 'rookie') {
      return 'still';
    }
    if (id === 'veteran' || id === 'nightmare') {
      return id;
    }
    return 'standard';
  }

  get longShift(): boolean {
    return this.shiftMode === 'nightmare' && this.shotsSinceLong >= 2;
  }

  get postWaitMs(): number {
    return this.fireCooldown;
  }

  // Куда уже идёт или где стоит. Соседние ракетчики читают эту точку, а не старую высоту.
  get stancePoint(): { x: number; y: number } {
    if (this.phase === 'move') {
      return { x: this.destX, y: this.destY };
    }
    return { x: this.x, y: this.y };
  }

  get recentPostY(): readonly number[] {
    return this.recentY;
  }

  get shiftHeading(): number {
    if (this.recentY.length < 2) {
      return 0;
    }
    const prev = this.recentY[this.recentY.length - 2]!;
    const cur = this.recentY[this.recentY.length - 1]!;
    return Math.sign(cur - prev);
  }

  takePost(post: { x: number; y: number } | null): void {
    this.postReady = true;
    if (!post) {
      this.plant();
      return;
    }
    this.destX = post.x;
    this.destY = post.y;
    this.phase = 'move';
    this.walkToPost();
  }

  // Лежащая картинка длиннее шага. Опора стоящего кадра поднимает её над землёй.
  override kill(blastAt?: WorldPoint): void {
    const wasAlive = !this.outOfCombat;
    super.kill(blastAt);
    if (wasAlive && this.active && this.texture.key === RocketInfantry.corpseKey) {
      this.setOrigin(RocketInfantry.corpseFit.originX, RocketInfantry.corpseFit.originY);
      this.setScale(RocketInfantry.corpseFit.scale);
    }
  }

  protected override severGear(): readonly Phaser.GameObjects.Image[] {
    return [this.launcher];
  }

  // Руки с трубой — отдельный спрайт. На трупе гранатомёт уже лежит рядом с телом.
  protected override onDie(slain: boolean): void {
    if (!slain) {
      return;
    }
    if (this.launcher.active) {
      this.launcher.setVisible(false);
    }
  }

  override hit(damage?: number, wire?: boolean, crit = false): boolean {
    const dead = damage === undefined ? super.hit() : super.hit(damage, wire, crit);
    this.flashSprite(this.launcher);
    this.scene.time.delayedCall(70, () => {
      if (this.launcher.active) {
        this.launcher.clearTint();
      }
    });
    return dead;
  }

  protected override spawnShot(x: number, y: number, angle: number): void {
    const rocket = new Rocket(this.scene, x, y, this.shotHit());
    this.shots.add(rocket);
    rocket.launch(angle, this.bulletSpeed);
  }

  // Ракета выходит из носика и летит в танк. Отдача уже в позе: срез не уезжает от ракеты.
  protected override shotPose(): { x: number; y: number; angle: number } {
    this.aim = RocketInfantry.barrelAngle(
      this.x,
      this.y,
      this.scaleX,
      this.fireTarget.x,
      this.fireTarget.y,
    );
    this.kickLauncher();
    return RocketInfantry.muzzleAt(this.x, this.y, this.scaleX, this.aim, this.recoil);
  }

  protected override onFire(x: number, y: number, angle: number): void {
    RocketInfantry.playBackblast(this.scene, x, y, angle, this.scaleX, 'rocketman-flash');
  }

  // Свой цикл: рубеж, пуск, пауза отдачи, смена точки. Пауза 3 с тикает и на ходу.
  protected override act(delta: number): void {
    const haste = enemyHasteOf(this.scene.registry);
    if (this.phase === 'approach' || this.returningToHold()) {
      this.approachHold();
      return;
    }
    this.fireCooldown -= delta * haste;
    if (this.phase === 'recoil') {
      this.recoilLeft -= delta * haste;
      if (this.recoilLeft > 0) {
        return;
      }
      this.beginSeek();
      return;
    }
    if (this.phase === 'seek') {
      if (this.fireCooldown <= RocketInfantry.sitMs) {
        this.plant();
      }
      return;
    }
    if (this.phase === 'move') {
      if (this.fireCooldown <= RocketInfantry.sitMs || this.arrived(delta)) {
        this.plant();
        return;
      }
      this.walkToPost();
      return;
    }
    if (this.fireCooldown > 0) {
      return;
    }
    this.fireCooldown = this.fireDelay;
    this.fire();
    this.afterShot();
  }

  override syncPace(): void {
    if (this.phase === 'move') {
      this.walkToPost();
      return;
    }
    if (this.phase === 'approach' || this.returningToHold()) {
      super.syncPace();
    }
  }

  protected override resumeAfterWavePush(): void {
    this.phase = 'approach';
    this.shooting = false;
    this.postReady = false;
    super.resumeAfterWavePush();
  }

  override followWidth(previous: number): void {
    const before = this.x;
    super.followWidth(previous);
    if (this.phase === 'move' && previous > 0) {
      this.destX = (this.destX * GAME.width) / previous;
    }
    if (before !== this.x && this.phase === 'move') {
      this.walkToPost();
    }
  }

  private afterShot(): void {
    this.shotsSinceLong += 1;
    if (this.shiftMode === 'still') {
      return;
    }
    this.phase = 'recoil';
    this.recoilLeft = RocketInfantry.recoilHoldMs;
    this.postReady = false;
  }

  private beginSeek(): void {
    if (this.fireCooldown <= RocketInfantry.sitMs) {
      this.plant();
      return;
    }
    this.phase = 'seek';
    this.postReady = false;
  }

  private approachHold(): void {
    if (this.x <= this.holdX) {
      this.plant();
      return;
    }
    this.phase = 'approach';
    this.shooting = false;
    this.resumeMarch();
  }

  private returningToHold(): boolean {
    const back = this.shiftMode === 'veteran' || this.shiftMode === 'nightmare' ? RocketInfantry.maxBack : 0;
    return this.phase !== 'approach' && this.x > this.holdX + back + 2;
  }

  private plant(): void {
    this.phase = 'aim';
    this.shooting = true;
    this.postReady = false;
    this.body?.stop();
    this.anims.stop();
    this.setTexture(this.idleTexture);
    this.recentY = [...this.recentY, this.y].slice(-4);
    if (this.longShift) {
      this.shotsSinceLong = 0;
    }
  }

  private arrived(delta: number): boolean {
    const dist = Phaser.Math.Distance.Between(this.x, this.y, this.destX, this.destY);
    const step = this.stepSpeed * enemyHasteOf(this.scene.registry) * (delta / 1000);
    return dist <= Math.max(8, step + 2);
  }

  private walkToPost(): void {
    const haste = enemyHasteOf(this.scene.registry);
    const angle = Phaser.Math.Angle.Between(this.x, this.y, this.destX, this.destY);
    const speed = this.stepSpeed * haste;
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    body?.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    // Уже идущий шаг не перезапускаем: следующий кадр шага сменит текстуру, и повторный play вернёт первую картинку.
    if (!this.anims.isPlaying) {
      this.play('rocketman-walk');
    }
    this.anims.timeScale = haste;
  }

  private kickLauncher(): void {
    this.scene.tweens.killTweensOf(this.recoil);
    const kick = RocketInfantry.recoilKick;
    this.recoil.x = kick.x;
    this.recoil.climb = kick.climb;
    this.scene.tweens.add({
      targets: this.recoil,
      x: 0,
      climb: 0,
      duration: kick.ms,
      ease: 'Quad.Out',
    });
  }

  protected override pinDepth(): void {
    if (this.launcher?.active) {
      this.launcher.setDepth(this.depth);
    }
  }

  private syncLauncher(): void {
    if (!this.launcher.active) {
      return;
    }
    // На бегу труба нарисована в кадре. Отдельная картинка нужна только в стойке, иначе труб две.
    const planted = !this.outOfCombat && this.texture.key === this.idleTexture;
    this.launcher.setVisible(planted);
    if (!planted) {
      return;
    }
    this.aim = RocketInfantry.barrelAngle(
      this.x,
      this.y,
      this.scaleX,
      this.fireTarget.x,
      this.fireTarget.y,
    );
    RocketInfantry.poseLauncher(this.launcher, this.x, this.y, this.scaleX, this.aim, this.recoil);
    this.launcher.setAlpha(this.alpha);
  }

  // Угол картинки трубы, чтобы носик смотрел в корпус танка.
  // Сама текстура при нуле уже смотрит влево, поэтому к углу на цель прибавляется разворот.
  static barrelAngle(
    anchorX: number,
    anchorY: number,
    scale: number,
    targetX: number,
    targetY: number,
  ): number {
    const mount = RocketInfantry.mountPoint(anchorX, anchorY, scale);
    const at = Phaser.Math.Angle.Between(mount.x, mount.y, targetX, targetY);
    return Phaser.Math.Angle.Wrap(at + Math.PI);
  }

  // Носик и направление ракеты к цели. aim — поворот без подъёма.
  // Откат сдвигает срез назад вдоль пуска и не опускает его относительно трубы.
  static muzzleAt(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number } = { x: 0, climb: 0 },
  ): { x: number; y: number; angle: number } {
    const point = RocketInfantry.muzzlePoint(anchorX, anchorY, scale, aim, recoil);
    return {
      x: point.x,
      y: point.y,
      angle: Phaser.Math.Angle.Wrap(aim - Math.PI),
    };
  }

  private static muzzlePoint(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): { x: number; y: number } {
    const mount = RocketInfantry.mountPoint(anchorX, anchorY, scale);
    const tip = weaponOffset(
      aim,
      RocketInfantry.muzzleTip.x - RocketInfantry.breech.x + recoil.x,
      RocketInfantry.muzzleTip.y - RocketInfantry.breech.y,
      scale,
    );
    return { x: mount.x + tip.x, y: mount.y + tip.y };
  }

  private static mountPoint(anchorX: number, anchorY: number, scale: number): { x: number; y: number } {
    const fit = RocketInfantry.aimFit;
    const frame = RocketInfantry.aimFrame;
    return {
      x: anchorX + (RocketInfantry.breech.x - fit.originX * frame.w) * scale,
      y: anchorY + (RocketInfantry.breech.y - fit.originY * frame.h) * scale,
    };
  }

  // Раструб у плеча, носик на линии пуска. Подъём крутит раструб вокруг носика, чтобы ракета осталась в середине трубы.
  static poseLauncher(
    launcher: Phaser.GameObjects.Image,
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): void {
    const rotation = aim + recoil.climb;
    const muzzle = RocketInfantry.muzzlePoint(anchorX, anchorY, scale, aim, recoil);
    const tip = weaponOffset(
      rotation,
      RocketInfantry.muzzleTip.x - RocketInfantry.breech.x,
      RocketInfantry.muzzleTip.y - RocketInfantry.breech.y,
      scale,
    );
    launcher.setPosition(muzzle.x - tip.x, muzzle.y - tip.y);
    launcher.setScale(scale * RocketInfantry.armsFit);
    launcher.setRotation(rotation);
  }

  // Срез раструба и направление струи назад, против полёта ракеты.
  // x, y — носик. Длина — от носа до среза на картинке рук.
  static backblastPose(
    x: number,
    y: number,
    angle: number,
    scale: number,
  ): { x: number; y: number; rotation: number } {
    const rotation = angle + Math.PI;
    const reach = RocketInfantry.tubeSpan * scale * RocketInfantry.armsFit;
    return {
      x: x + Math.cos(rotation) * reach,
      y: y + Math.sin(rotation) * reach,
      rotation,
    };
  }

  // Огонь у среза и клубы, которые уходят назад и поднимаются.
  static playBackblast(
    scene: Phaser.Scene,
    x: number,
    y: number,
    angle: number,
    scale: number,
    flashKey: string,
  ): void {
    const pose = RocketInfantry.backblastPose(x, y, angle, scale);
    const pop = RocketInfantry.flashPop;
    const smokeKey = smokePuffKey(scene);
    const cos = Math.cos(pose.rotation);
    const sin = Math.sin(pose.rotation);
    for (let i = 0; i < 5; i += 1) {
      const along = (4 + i * 6) * scale;
      const side = (i % 2 === 0 ? 1 : -1) * (1 + i) * scale;
      const px = pose.x + cos * along - sin * side;
      const py = pose.y + sin * along + cos * side;
      const puff = scene.add.image(px, py, smokeKey).setDepth(11);
      puff.setScale(0.18 * scale);
      puff.setAlpha(0.5);
      puff.setTint(i < 2 ? 0xd2cdc2 : 0x7a766e);
      scene.tweens.add({
        targets: puff,
        x: px + cos * (16 + i * 7) * scale,
        y: py + sin * (16 + i * 7) * scale - 8 * scale,
        scale: (0.42 + i * 0.06) * scale,
        alpha: 0,
        duration: 320 + i * 80,
        ease: 'Quad.Out',
        onComplete: () => puff.destroy(),
      });
    }
    const flash = scene.add.image(pose.x, pose.y, flashKey).setOrigin(0, 0.5).setDepth(12);
    flash.setRotation(pose.rotation);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    flash.setScale(scale * pop.x, scale * pop.y);
    scene.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: flash.scaleX * 1.2,
      scaleY: flash.scaleY * 1.45,
      duration: pop.ms,
      ease: 'Cubic.Out',
      onComplete: () => flash.destroy(),
    });
  }

  // Левый край — срез раструба, струя вправо. Круги, не трапеции: ядро, языки, редкие искры.
  static renderFlash(g: Phaser.GameObjects.Graphics): void {
    const y = ROCKET_FLASH_FRAME.h / 2;
    const blobs: readonly [number, number, number, number][] = [
      [34, 2, 5, 0xc42810],
      [28, -3, 5, 0xe03010],
      [30, 5, 4, 0xff3a10],
      [22, -6, 4, 0xff4a10],
      [24, 6, 4, 0xe83810],
      [18, 0, 6, 0xff5a14],
      [14, -4, 4, 0xff6a18],
      [15, 4, 4, 0xff8a22],
      [10, -1, 5, 0xffaa33],
      [9, 3, 4, 0xffc24a],
      [6, 0, 4, 0xffe080],
      [40, -2, 2, 0xff6a18],
      [42, 4, 2, 0xffaa33],
      [36, -5, 2, 0xffe080],
    ];
    for (const [x, dy, radius, color] of blobs) {
      g.fillStyle(color, 1);
      g.fillCircle(x, y + dy, radius);
    }
    g.fillStyle(0xfff6d0, 1);
    g.fillCircle(4, y, 2);
  }
}
