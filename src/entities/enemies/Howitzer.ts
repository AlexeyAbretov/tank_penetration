// САУ впервые выходит на 50-й волне. С 60-й одна машина может стоять рядом с любыми другими боссами.
// Поднятый ствол откатывается без поворота. Цикл: выезд на рубеж справа, выстрел сразу по дуге,
// пауза 1 с, отход за правый край и новый въезд на другой высоте.
// Снимок пишет паузу и отход: после загрузки машина продолжает тот же ход, а не разворачивается вперёд.
// Гусеница оставляет две колеи на текущей высоте. После отхода за край они гаснут.
// При гибели колеи держатся, пока виден остов, и гаснут уже после него.
// Катки вращаются по пройденному пути. При гибели остаётся сгоревший остов, на проломах горят очаги и идёт дым.
// Пока машина на сцене, мотор гудит тем же клипом, что у тяжёлого танка. За краем поля гул молчит.
// С кормы идёт серый выхлоп на юго-восток, пока машина на сцене. За краем поля и после гибели его нет.
// При выстреле с кормы рубки вылетает гильза.

import Phaser, { type Scene } from 'phaser';
import { enemyHasteOf, GAME } from '@/gameConfig';
import { blastAlong } from '@/gfx/blastAlong';
import { ejectCasing } from '@/gfx/casing';
import { exhaustAt } from '@/gfx/engine';
import { ensureShellBurst, preloadShellBurst } from '@/gfx/shellBurst';
import { setTextureFilter } from '@/gfx/textureFilter';
import { createRollers, ensureRollers, poseRollers, type Axle, type Roller } from '@/gfx/trackRollers';
import { ensureTrackRut, trackRutFadeMs, trackRutKey } from '@/gfx/trackRut';
import { wreckBurnAt, wreckFociAt, type WreckBurn } from '@/gfx/wreckBurn';
import { playArtilleryShot } from '@/sounds/BoomSounds';
import { syncHowitzerEngine } from '@/sounds/HowitzerSounds';
import type { EnemySave } from '@/types/EnemySave';
import type { WorldPoint } from '@/types/WorldPoint';
import { HowitzerShell } from '../projectiles/HowitzerShell';
import { EnemyUnit } from './EnemyUnit';

type Phase = 'in' | 'pause' | 'out';

type RutPass = {
  y: number;
  left: number;
  right: number;
  ribbons: Phaser.GameObjects.TileSprite[];
};

export class Howitzer extends EnemyUnit {
  override bossPhase: 'approach' | 'attack' = 'approach';

  override get bossAttacking(): boolean {
    return this.bossPhase === 'attack';
  }

  override get wavePushFraction(): number {
    return 0.4;
  }

  override mechanical(): boolean {
    return true;
  }

  // Смешение начинается со следующей босс-волны после знакомства.
  // planWave сравнивает это число со сдвинутой шкалой: 60-я считается как 20-я.
  static readonly debutWave = 20;
  static readonly baseHp = 500;
  static readonly shotDamage = 15;
  // После выстрела стоит 1 с и только потом откатывается. На рубеже перед выстрелом не ждёт.
  static readonly fireDelay = 1000;
  static readonly coinReward = 200;
  static readonly scoreReward = 200;
  static readonly cruise = 46;
  // Корма на 6 px внутри текущего правого края. Нос смотрит влево, к танку.
  // Край читается каждый кадр: сузившееся окно не оставляет машину за кадром.
  static get holdX(): number {
    const fit = Howitzer.placed;
    return GAME.width - Howitzer.frame.w * (1 - fit.originX) * fit.scale - 6;
  }
  // Нос смотрит влево. Отход кончается, когда дуло уже за правым краем, а не когда за край ушла только ось.
  static get offscreenX(): number {
    return GAME.width + Howitzer.frame.w * Howitzer.placed.originX * Howitzer.placed.scale;
  }
  // Центр иконок способностей на 48 px выше баннера, картинка 64 px.
  // Подошва на origin. Зазор 16 px держит гусеницу чуть выше верхнего края круга.
  static get laneFloor(): number {
    return GAME.bannerY - 48 - 32 - 16;
  }
  // Волна может поставить ниже этой линии. Тогда машина встаёт на нижнюю границу.
  static seatY(y: number): number {
    return Math.min(y, Howitzer.laneFloor);
  }
  static get lanes(): readonly number[] {
    return [196, 292, 388, Howitzer.laneFloor];
  }

  static readonly textureKey = 'howitzer';
  static readonly recoilKey = 'howitzer-recoil';
  static readonly corpseKey = 'howitzer-wreck';
  static readonly flashKey = 'howitzer-shot';
  static readonly imagePath = 'assets/enemies/howitzer/howitzer.png';
  static readonly wreckPath = 'assets/enemies/howitzer/howitzer-wreck.png';
  static readonly flashPath = 'assets/enemies/howitzer/howitzer-shot.png';
  static readonly flashFrame = { w: 414, h: 328 };
  static readonly flashFrames = 6;
  static readonly flashFps = 10;
  static readonly flashAnim = 'howitzer-shot';
  // Яркое ядро первого кадра. Вспышка садится этой точкой на дульный срез.
  static readonly flashOrigin = { x: 294 / 414, y: 156 / 328 };
  // Кадр крупный. 0.28 сажает вспышку на ствол, не закрывая полполя.
  static readonly flashScale = 0.28;

  static readonly frame = { w: 256, h: 128 };
  // Подошва гусеницы на строке 117. Масштаб поднимает крышу над каской солдата.
  static readonly placed = {
    scale: 1.35,
    originX: 132 / 256,
    originY: 117 / 128,
    bodyW: 166,
    bodyH: 78,
    bodyX: 48,
    bodyY: 36,
  };
  // Остов на том же холсте, подошва на строке 118.
  static readonly wreckFit = { originX: 132 / 256, originY: 118 / 128, scale: 1 };
  // Контакт гусеницы с землёй. Перед ленты выше подошвы, колея начинается с точки касания.
  // На строке 117 непрозрачный ход идёт с 79 по 188.
  static readonly trackBand = { x: 79, y: 94, w: 110, h: 13 };
  static readonly trackKey = 'howitzer-track';
  // Шаг звеньев в пикселях исходника. Один кадр сдвигает ленту на пиксель.
  static readonly trackPitch = 6;
  // Крайние катки приподняты над шестью опорными.
  static readonly axles: readonly Axle[] = [72, 88, 105, 122, 139, 157, 175, 198].map((cx, i) => ({
    key: `howitzer-roller-${i}`,
    cx,
    cy: i === 0 || i === 7 ? 102 : 107,
    radius: i === 0 || i === 7 ? 6 : 7,
    // mark: '#a49970',
  }));
  // Верх гусеницы. Подошва — строка origin, 117.
  static readonly rutTop = 96;
  static readonly rutSole = 117;
  // Пролом рубки, дыра в корпусе и корма. Очаги стоят здесь, пока остов лежит.
  static readonly wreckFoci = [
    { x: 148, y: 62, power: 1 },
    { x: 128, y: 80, power: 0.8 },
    { x: 190, y: 70, power: 0.85 },
  ] as const;
  static readonly wreckMs = 5000;
  static readonly deathBlasts = 4;
  // Дульный срез и казённик на кадре. Угол ствола задаёт поворот вспышки.
  static readonly muzzle = { x: 50, y: 16 };
  static readonly breech = { x: 120, y: 58 };
  // Корма рубки на кадре. Гильза выходит отсюда, не из ствола.
  static readonly casingPort = { x: 200, y: 64 };
  // Корма над гусеницей. Машина смотрит влево, поэтому выхлоп отсюда уходит вправо и вниз.
  static readonly exhaustPort = { x: 205, y: 89 };
  // Крупнее гильзы танка игрока: болванка толще, дуга ленивее.
  static readonly shellCasing = { scale: 2, heft: 3 };
  // Ступени поднятого ствола, рубка, скос корпуса и гусеница.
  // Один прямоугольник ствола оставлял воздух под трубой, один прямоугольник корпуса — воздух над носом.
  static readonly hitParts = [
    { bodyX: 48, bodyY: 11, bodyW: 14, bodyH: 6 },
    { bodyX: 47, bodyY: 17, bodyW: 21, bodyH: 4 },
    { bodyX: 50, bodyY: 21, bodyW: 25, bodyH: 4 },
    { bodyX: 62, bodyY: 25, bodyW: 21, bodyH: 4 },
    { bodyX: 69, bodyY: 29, bodyW: 22, bodyH: 4 },
    { bodyX: 76, bodyY: 33, bodyW: 23, bodyH: 4 },
    { bodyX: 83, bodyY: 37, bodyW: 23, bodyH: 4 },
    { bodyX: 91, bodyY: 41, bodyW: 25, bodyH: 4 },
    { bodyX: 98, bodyY: 45, bodyW: 30, bodyH: 4 },
    { bodyX: 105, bodyY: 49, bodyW: 30, bodyH: 4 },
    { bodyX: 110, bodyY: 53, bodyW: 35, bodyH: 4 },
    { bodyX: 116, bodyY: 57, bodyW: 32, bodyH: 3 },
    { bodyX: 173, bodyY: 57, bodyW: 29, bodyH: 3 },
    { bodyX: 118, bodyY: 60, bodyW: 36, bodyH: 3 },
    { bodyX: 150, bodyY: 60, bodyW: 59, bodyH: 3 },
    { bodyX: 122, bodyY: 63, bodyW: 89, bodyH: 13 },
    { bodyX: 107, bodyY: 76, bodyW: 12, bodyH: 2 },
    { bodyX: 127, bodyY: 76, bodyW: 85, bodyH: 2 },
    { bodyX: 88, bodyY: 78, bodyW: 124, bodyH: 3 },
    { bodyX: 62, bodyY: 81, bodyW: 150, bodyH: 6 },
    { bodyX: 49, bodyY: 87, bodyW: 164, bodyH: 7 },
    { bodyX: 48, bodyY: 94, bodyW: 165, bodyH: 24 },
  ] as const;

  readonly coinReward: number;
  readonly reachesBase = false;
  readonly contactDamage = 0;
  override readonly hitRadius = 96 * Howitzer.placed.scale;
  // Капот взял бы конец поднятого ствола. Огонь распределяется по башне и корпусу.
  readonly flameSeat = 'hull' as const;

  private readonly shots: Phaser.Physics.Arcade.Group;
  private readonly fireTarget: WorldPoint;
  private phase: Phase = 'in';
  private pauseLeft = Howitzer.fireDelay;
  private burn?: WreckBurn;
  private engine?: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly exhaustPoint = { x: 0, y: 0 };
  // Колеи текущего проезда. Отход за край гасит их сразу. Гибель держит их до снятия остова.
  private rutPasses: RutPass[] = [];
  private readonly rollers: Roller[];
  private readonly track?: Phaser.GameObjects.Image;
  private driveX: number;
  private trackTravel = 0;

  static preload(scene: Scene): void {
    scene.load.image(this.textureKey, this.imagePath);
    scene.load.image(this.corpseKey, this.wreckPath);
    scene.load.image(HowitzerShell.textureKey, HowitzerShell.imagePath);
    preloadShellBurst(scene);
    scene.load.spritesheet(this.flashKey, this.flashPath, {
      frameWidth: this.flashFrame.w,
      frameHeight: this.flashFrame.h,
    });
  }

  static ensureTextures(scene: Scene): void {
    for (const key of [this.textureKey, this.corpseKey, HowitzerShell.textureKey, this.flashKey]) {
      if (!scene.textures.exists(key)) {
        continue;
      }
      setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
    }
    ensureRollers(scene, this.textureKey, this.axles);
    this.ensureTrack(scene);
    this.ensureRecoil(scene);
    ensureShellBurst(scene);
    if (scene.anims.exists('howitzer-hold')) {
      scene.anims.remove('howitzer-hold');
    }
    if (scene.textures.exists(this.textureKey)) {
      scene.anims.create({
        key: 'howitzer-hold',
        frames: [{ key: this.textureKey }],
        frameRate: 1,
        repeat: -1,
      });
    }
    if (scene.textures.exists(this.flashKey) && !scene.anims.exists(this.flashAnim)) {
      scene.anims.create({
        key: this.flashAnim,
        frames: scene.anims.generateFrameNumbers(this.flashKey, {
          start: 0,
          end: this.flashFrames - 1,
        }),
        frameRate: this.flashFps,
        repeat: 0,
      });
    }
  }

  // Контур проходит по середине ленты на спрайте. Снизу звенья идут к корме, сверху к носу.
  private static ensureTrack(scene: Scene): void {
    if (scene.textures.exists(this.trackKey) || !scene.textures.exists(this.textureKey)) {
      return;
    }
    const { w, h } = this.frame;
    const sheet = scene.textures.createCanvas(this.trackKey, w * this.trackPitch, h);
    if (!sheet) {
      return;
    }
    const ctx = sheet.context;
    ctx.lineWidth = 2;
    for (let frame = 0; frame < this.trackPitch; frame++) {
      ctx.beginPath();
      ctx.moveTo(81, 116);
      ctx.lineTo(188, 116);
      ctx.lineTo(202, 110);
      ctx.lineTo(206.5, 106);
      ctx.lineTo(206.5, 99);
      ctx.lineTo(202, 95);
      ctx.lineTo(69, 95);
      ctx.lineTo(65, 99);
      ctx.lineTo(65, 105);
      ctx.lineTo(68, 109);
      ctx.closePath();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#161614';
      ctx.stroke();
      ctx.setLineDash([this.trackPitch - 1, 1]);
      ctx.lineDashOffset = -frame;
      ctx.strokeStyle = '#444341';
      ctx.stroke();
      ctx.setLineDash([1, this.trackPitch - 1]);
      ctx.strokeStyle = '#77766e';
      ctx.stroke();
      sheet.add(frame, 0, frame * w, 0, w, h);
      ctx.translate(w, 0);
    }
    sheet.refresh();
    setTextureFilter(sheet, Phaser.Textures.FilterMode.NEAREST);
  }

  // До x=96 над капотом видна только труба. На каждые два пикселя вправо
  // она уходит на один вниз, скрываясь за неподвижной частью орудия.
  private static ensureRecoil(scene: Scene): void {
    const key = this.recoilKey;
    if (scene.textures.exists(key) || !scene.textures.exists(this.textureKey)) {
      return;
    }
    const { w, h } = this.frame;
    const steps = 7;
    const sheet = scene.textures.createCanvas(key, w * steps, h);
    if (!sheet) {
      return;
    }
    const source = scene.textures.get(this.textureKey).getSourceImage() as CanvasImageSource;
    const ctx = sheet.context;
    const joint = 96;
    for (let dy = 1; dy <= steps; dy++) {
      const x = (dy - 1) * w;
      const dx = dy * 2;
      ctx.drawImage(source, x, 0);
      ctx.clearRect(x, 0, joint, 60);
      ctx.drawImage(source, 0, 0, joint - dx, 60, x + dx, dy, joint - dx, 60);
      sheet.add(dy, 0, x, 0, w, h);
    }
    sheet.refresh();
    setTextureFilter(sheet, Phaser.Textures.FilterMode.NEAREST);
    // Быстрый откат, короткая остановка и более медленный накат.
    scene.anims.create({
      key,
      frames: [
        ...[3, 6, 7, 7, 6, 5, 4, 3, 2, 1, 1].map(frame => ({ key, frame })),
        { key: this.textureKey },
      ],
      frameRate: 25,
    });
  }

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    hp: number,
    shots: Phaser.Physics.Arcade.Group,
    fireTarget: WorldPoint,
    slot = 0,
    coins = Howitzer.coinReward,
    score = Howitzer.scoreReward,
  ) {
    super(scene, x, y, hp, Howitzer.textureKey, 'howitzer-hold', 0xc4a15a);
    this.shots = shots;
    this.fireTarget = fireTarget;
    this.slot = Math.max(0, Math.floor(slot));
    this.coinReward = coins;
    this.scoreReward = score;
    const fit = Howitzer.placed;
    this.setScale(fit.scale);
    this.setOrigin(fit.originX, fit.originY);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(fit.bodyW, fit.bodyH);
    body.setOffset(fit.bodyX, fit.bodyY);
    this.hpBarWidth = Math.round(78 * fit.scale);
    this.syncBar();
    this.driveX = x;
    if (scene.textures.exists(Howitzer.trackKey)) {
      this.track = scene.add.image(x, y, Howitzer.trackKey, 0);
      this.track.setOrigin(fit.originX, fit.originY);
      this.track.setScale(fit.scale);
    }
    this.rollers = createRollers(scene, x, y, Howitzer.axles);
    this.poseDrive(0);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncDrive, this);
    this.once('destroy', () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncDrive, this);
      this.track?.destroy();
      for (const roller of this.rollers) {
        roller.image.destroy();
      }
      syncHowitzerEngine(scene, false);
      this.stopExhaust();
      this.burn?.destroy();
      this.burn = undefined;
      this.releaseRuts();
    });
  }

  // После шага Arcade корпус уже на новом месте. На обратном пути знак шага меняется.
  private syncDrive(): void {
    const step = (this.driveX - this.x) / this.scaleX;
    this.driveX = this.x;
    this.poseDrive(step);
  }

  private poseDrive(step: number): void {
    poseRollers(this, this.rollers, step);
    const track = this.track;
    if (!track?.active) {
      return;
    }
    track.setVisible(!this.outOfCombat);
    if (this.outOfCombat) {
      return;
    }
    const pitch = Howitzer.trackPitch;
    this.trackTravel = (this.trackTravel + step) % pitch;
    track.setFrame((Math.round(this.trackTravel) + pitch) % pitch);
    track.setPosition(this.x, this.y);
    track.setDepth(this.depth + 0.2);
    track.setAlpha(this.alpha);
    track.setTint(this.tintTopLeft);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    // Живая машина кладёт колею и стоя, и на паузе: после загрузки путь от правого края уже известен.
    if (this.active && !this.outOfCombat) {
      this.layRuts();
    }
    this.voice();
    this.poseExhaust();
  }

  // Колея, ушедшая за новый край, сжимается вместе с полем.
  override followWidth(previous: number): void {
    if (previous > GAME.width) {
      for (const pass of this.rutPasses) {
        if (pass.left > GAME.width) {
          pass.left *= GAME.width / previous;
        }
        if (pass.right > GAME.width) {
          pass.right *= GAME.width / previous;
        }
      }
    }
    super.followWidth(previous);
  }

  override hitRect(): { left: number; top: number; right: number; bottom: number } {
    return Howitzer.unionRects(this.hitRects());
  }

  override hitRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    return Howitzer.hitParts.map((part) => this.rectFromFit(Howitzer.frame, part));
  }

  override ionSole(): number {
    const rect = this.hitRect();
    return (rect.right - rect.left) / 2;
  }

  override march(): void {
    this.phase = 'in';
    this.syncPace();
  }

  stanceSave(): Pick<EnemySave, 'shift' | 'pause'> {
    if (this.phase === 'in') {
      return {};
    }
    if (this.phase === 'pause') {
      return { shift: 'pause', pause: Math.max(0, Math.round(this.pauseLeft)) };
    }
    return { shift: 'out' };
  }

  restoreStance(saved: Pick<EnemySave, 'shift' | 'pause'>): void {
    // Старая запись без фазы: march уже ведёт вперёд, как до появления поля.
    if (saved.shift === 'pause') {
      this.phase = 'pause';
      this.pauseLeft = saved.pause ?? Howitzer.fireDelay;
      this.body?.stop();
      this.syncPace();
      return;
    }
    if (saved.shift === 'out') {
      this.phase = 'out';
      this.syncPace();
    }
  }

  override syncPace(): void {
    if (this.outOfCombat) {
      return;
    }
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (!body?.enable) {
      return;
    }
    if (this.held()) {
      body.setVelocityX(0);
      return;
    }
    const haste = enemyHasteOf(this.scene.registry);
    if (this.phase === 'in') {
      body.setVelocityX(-Howitzer.cruise * haste);
      return;
    }
    if (this.phase === 'out') {
      body.setVelocityX(Howitzer.cruise * haste);
      return;
    }
    body.setVelocityX(0);
  }

  protected override resumeMarch(): void {
    this.syncPace();
  }

  protected override act(delta: number): void {
    if (this.phase === 'in') {
      if (this.x > Howitzer.holdX) {
        this.syncPace();
        return;
      }
      this.body?.stop();
      this.anims.stop();
      this.setTexture(Howitzer.textureKey);
      this.shoot();
      if (this.scene.anims.exists(Howitzer.recoilKey)) {
        this.play(Howitzer.recoilKey);
      }
      this.bossPhase = 'attack';
      this.phase = 'pause';
      this.pauseLeft = Howitzer.fireDelay;
      this.syncPace();
      return;
    }
    if (this.phase === 'pause') {
      this.pauseLeft -= delta * enemyHasteOf(this.scene.registry);
      if (this.pauseLeft > 0) {
        return;
      }
      this.phase = 'out';
      this.syncPace();
      return;
    }
    if (this.x < Howitzer.offscreenX) {
      this.syncPace();
      return;
    }
    this.relocate();
  }

  protected override corpseTexture(): string | null {
    return Howitzer.corpseKey;
  }

  protected override prepareSever(): void {
    if (!this.scene.textures.exists(Howitzer.corpseKey)) {
      return;
    }
    this.setTexture(Howitzer.corpseKey);
    this.seatWreck();
  }

  protected override severGear(): readonly Phaser.GameObjects.Image[] {
    return [];
  }

  protected override severGround(): number | null {
    return null;
  }

  override kill(blastAt?: WorldPoint): void {
    const wasAlive = !this.outOfCombat;
    super.kill(blastAt);
    if (wasAlive && this.active && this.texture.key === Howitzer.corpseKey) {
      this.seatWreck();
    }
  }

  protected override onDie(slain: boolean): void {
    this.stopExhaust();
    if (slain) {
      this.holdRutsForWreck();
    }
    if (!slain) {
      return;
    }
    if (this.texture.key === Howitzer.corpseKey) {
      this.seatWreck();
    }
    blastAlong(this.scene, this, Howitzer.deathBlasts);
    this.burn?.destroy();
    this.burn = wreckBurnAt(this.scene, this.wreckFociWorld(), this.scaleX, this.depth + 0.3);
    this.scene.time.delayedCall(Howitzer.wreckMs, () => {
      this.burn?.destroy();
      this.burn = undefined;
    });
  }

  private shoot(): void {
    const muzzle = this.muzzlePoint();
    const shell = new HowitzerShell(this.scene, muzzle.x, muzzle.y, Howitzer.shotDamage);
    this.shots.add(shell);
    shell.launchArc(muzzle, this.fireTarget);
    playArtilleryShot(this.scene);
    this.dropCasing();
    this.flashAt(muzzle);
  }

  // Корма рубки. Угол полёта снаряда: гильза сама идёт вверх и к корме.
  private dropCasing(): void {
    const fit = Howitzer.placed;
    const port = Howitzer.casingPort;
    const brass = Howitzer.shellCasing;
    ejectCasing(
      this.scene,
      this.x + (port.x - fit.originX * Howitzer.frame.w) * this.scaleX,
      this.y + (port.y - fit.originY * Howitzer.frame.h) * this.scaleY,
      this.barrelTravel(),
      this.depth + 1,
      brass.scale * this.scaleX,
      brass.heft,
    );
  }

  // Направление ствола: от казённика к дулу. Ноль смотрит вправо.
  private barrelTravel(): number {
    return Math.atan2(Howitzer.muzzle.y - Howitzer.breech.y, Howitzer.muzzle.x - Howitzer.breech.x);
  }

  // Мотор гудит, пока машина на сцене. За краем поля и на остове его нет.
  private voice(): void {
    syncHowitzerEngine(this.scene, this.onStage());
  }

  // Выхлоп едет с кормой, пока картинка на сцене. За краем и на остове его нет.
  private poseExhaust(): void {
    if (!this.onStage()) {
      this.stopExhaust();
      return;
    }
    const fit = Howitzer.placed;
    const port = Howitzer.exhaustPort;
    this.exhaustPoint.x = this.x + (port.x - fit.originX * Howitzer.frame.w) * this.scaleX;
    this.exhaustPoint.y = this.y + (port.y - fit.originY * Howitzer.frame.h) * this.scaleY;
    if (!this.engine) {
      this.engine = exhaustAt(
        this.scene,
        this.exhaustPoint.x,
        this.exhaustPoint.y,
        1.15 * this.scaleX,
        'southeast',
      );
      return;
    }
    this.engine.setPosition(this.exhaustPoint.x, this.exhaustPoint.y);
  }

  private stopExhaust(): void {
    this.engine?.destroy();
    this.engine = undefined;
  }

  // Картинка пересекает поле. Пустой край за правой границей ещё не сцена:
  // на старте нос стоит ровно на крае, и гул иначе начался бы до въезда.
  private onStage(): boolean {
    if (!this.active || this.outOfCombat) {
      return false;
    }
    const fit = Howitzer.placed;
    const left = this.x - Howitzer.frame.w * fit.originX * this.scaleX;
    const right = left + Howitzer.frame.w * this.scaleX;
    const top = this.y - Howitzer.frame.h * fit.originY * this.scaleY;
    const bottom = top + Howitzer.frame.h * this.scaleY;
    return right > 0 && left < GAME.width && bottom > 0 && top < GAME.bannerY;
  }

  private flashAt(muzzle: WorldPoint): void {
    if (!this.scene.textures.exists(Howitzer.flashKey) || !this.scene.anims.exists(Howitzer.flashAnim)) {
      return;
    }
    const flash = this.scene.add.sprite(muzzle.x, muzzle.y, Howitzer.flashKey);
    flash.setOrigin(Howitzer.flashOrigin.x, Howitzer.flashOrigin.y);
    flash.setRotation(this.barrelAngle());
    flash.setScale(Howitzer.flashScale * this.scaleX);
    flash.setDepth(20);
    flash.play(Howitzer.flashAnim);
    flash.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => flash.destroy());
  }

  // Ноль — ствол смотрит строго влево. Поднятый ствол даёт отрицательный угол.
  private barrelAngle(): number {
    return Phaser.Math.Angle.Wrap(this.barrelTravel() - Math.PI);
  }

  private muzzlePoint(): WorldPoint {
    const fit = Howitzer.placed;
    const muzzle = Howitzer.muzzle;
    return {
      x: this.x + (muzzle.x - fit.originX * Howitzer.frame.w) * this.scaleX,
      y: this.y + (muzzle.y - fit.originY * Howitzer.frame.h) * this.scaleY,
    };
  }

  private relocate(): void {
    // Машина уже за краем. След прошлого проезда гаснет до новой высоты.
    this.fadeRuts();
    const next = Howitzer.lanes.find((lane) => Math.abs(lane - this.y) > 40)
      ?? Howitzer.lanes[0];
    const pick = Howitzer.lanes[Phaser.Math.Between(0, Howitzer.lanes.length - 1)] ?? next;
    const lane = Math.abs(pick - this.y) > 40 ? pick : next;
    this.setY(lane);
    this.setX(Howitzer.offscreenX);
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.reset(this.x, this.y);
    }
    this.phase = 'in';
    this.syncPace();
  }

  private seatWreck(): void {
    const fit = Howitzer.wreckFit;
    this.setOrigin(fit.originX, fit.originY);
    this.setScale(Howitzer.placed.scale * fit.scale);
  }

  private wreckFociWorld(): ReturnType<typeof wreckFociAt> {
    return wreckFociAt(
      this.x,
      this.y,
      this.scaleX,
      this.scaleY,
      Howitzer.frame,
      Howitzer.wreckFit,
      Howitzer.wreckFoci,
    );
  }

  // Обе колеи на всю длину ленты. Полоса растёт в обе стороны проезда и не стирается на отходе.
  // Когда машина ушла за край, relocate гасит эту пару.
  private layRuts(): void {
    ensureTrackRut(this.scene, Howitzer.trackBand.h);
    const front = this.trackFront();
    const rear = this.trackRear();
    const lanes = this.rutLanes();
    let pass = this.rutPasses.find((item) => Math.abs(item.y - this.y) < 4);
    if (!pass) {
      const right = Math.max(rear, GAME.width);
      pass = {
        y: this.y,
        left: front,
        // После загрузки машина уже на поле. След дорисовывается от правого края.
        right,
        ribbons: lanes.map((y) => this.rutRibbonAt(front, y, Math.max(Howitzer.trackBand.w * this.scaleX, right - front))),
      };
      this.rutPasses.push(pass);
    }
    pass.left = Math.min(pass.left, front);
    pass.right = Math.max(pass.right, rear);
    const width = Math.max(Howitzer.trackBand.w * this.scaleX, pass.right - pass.left);
    pass.ribbons.forEach((ribbon, i) => {
      ribbon.setPosition(pass.left, lanes[i] ?? ribbon.y);
      ribbon.setSize(width, Howitzer.trackBand.h);
      // Левый край едет с пройденным путём, рисунок на земле стоит.
      ribbon.tilePositionX = pass.left;
    });
  }

  private rutLanes(): number[] {
    return [this.trackRow(Howitzer.rutTop), this.trackRow(Howitzer.rutSole)];
  }

  private rutRibbonAt(x: number, y: number, width: number): Phaser.GameObjects.TileSprite {
    const ribbon = this.scene.add.tileSprite(x, y, width, Howitzer.trackBand.h, trackRutKey);
    ribbon.setOrigin(0, 0.5);
    ribbon.setScale(1, this.scaleY);
    ribbon.setDepth(3);
    return ribbon;
  }

  // Пока лежит остов, след остаётся на земле. Снятие спрайта эти полосы уже не держит.
  private holdRutsForWreck(): void {
    const scene = this.scene;
    const passes = this.rutPasses;
    this.rutPasses = [];
    scene.time.delayedCall(Howitzer.wreckMs, () => {
      this.fadePasses(scene, passes);
    });
  }

  // След хода гаснет после отхода за край. Дальше полосы живут своим твином.
  private fadeRuts(): void {
    const passes = this.rutPasses;
    this.rutPasses = [];
    this.fadePasses(this.scene, passes);
  }

  private fadePasses(scene: Phaser.Scene, passes: RutPass[]): void {
    for (const pass of passes) {
      for (const ribbon of pass.ribbons) {
        if (!ribbon.active) {
          continue;
        }
        scene.tweens.add({
          targets: ribbon,
          alpha: 0,
          duration: trackRutFadeMs,
          onComplete: () => {
            if (ribbon.scene) {
              ribbon.destroy();
            }
          },
        });
      }
    }
  }

  // Живая машина при снятии с поля уносит свои колеи. После гибели полосы уже отвязаны и ждут конца остова.
  private releaseRuts(): void {
    for (const pass of this.rutPasses) {
      for (const ribbon of pass.ribbons) {
        if (!ribbon.active) {
          continue;
        }
        this.scene.tweens.killTweensOf(ribbon);
        ribbon.destroy();
      }
    }
    this.rutPasses = [];
  }

  // Левый край ленты: машина смотрит влево, это начало гусеницы.
  private trackFront(): number {
    const fit = Howitzer.placed;
    return this.x + (Howitzer.trackBand.x - fit.originX * Howitzer.frame.w) * this.scaleX;
  }

  private trackRear(): number {
    return this.trackFront() + Howitzer.trackBand.w * this.scaleX;
  }

  private trackRow(textureY: number): number {
    const fit = Howitzer.placed;
    return this.y + (textureY - fit.originY * Howitzer.frame.h) * this.scaleY;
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
