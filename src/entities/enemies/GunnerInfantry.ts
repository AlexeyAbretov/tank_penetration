// Стрелок: те же кадры бега, что у штурмовика, но камуфляж сине-серый.
// До середины поля идёт с винтовкой в кадре. На рубеже тело без рук,
// а руки со стволом — одна картинка: она крутится вокруг плеча и отъезжает при выстреле.

import Phaser, { type Scene } from 'phaser';
import { ejectCasing } from '@/gfx/casing';
import { frameBits, imageBit, type GibCut } from '@/gfx/gibs';
import { GUNNER_FLASH_FRAME, GUNNER_RIFLE_FRAME } from '@/gfx/looks';
import { bake } from '@/gfx/bake';
import { setTextureFilter } from '@/gfx/textureFilter';
import { weaponOffset } from '@/gfx/weaponOffset';
import type { WorldPoint } from '@/types/WorldPoint';
import { RangedEnemy } from './RangedEnemy';

export class GunnerInfantry extends RangedEnemy {
  // Последняя волна рампы штурмовиков; на ней выходит стрелок.
  static readonly debutWave = 3;
  // Тот же цикл, что у штурмовика: контакт, подъём, пронос и то же другой ногой.
  static readonly walkFps = 9;
  static readonly corpseKey = 'gunner-corpse';
  static readonly aimKey = 'gunner-aim';
  static readonly rifleKey = 'gunner-rifle';
  // Кадры шага — холст 51×64, подошва на строке 62.
  static readonly frame = { w: 51, h: 64 };
  static readonly fit = {
    originX: 28 / 51,
    originY: 63 / 64,
    bodyW: 18,
    bodyH: 48,
    bodyX: 22,
    bodyY: 10,
  };
  // Габарит объединения кадров шага: каска, винтовка в кадре, ноги. Ширина для напалма и мин.
  static readonly hit = {
    bodyX: 1,
    bodyY: 1,
    bodyW: 49,
    bodyH: 62,
  };
  // Каска, грудь, винтовка и ноги. Ствол на шаге смотрит вниз-влево: один прямоугольник оставлял воздух над ним и под ним.
  static readonly hitParts = [
    { bodyX: 21, bodyY: 1, bodyW: 26, bodyH: 12 },
    { bodyX: 16, bodyY: 12, bodyW: 31, bodyH: 10 },
    { bodyX: 10, bodyY: 22, bodyW: 37, bodyH: 6 },
    { bodyX: 1, bodyY: 27, bodyW: 46, bodyH: 16 },
    { bodyX: 7, bodyY: 42, bodyW: 43, bodyH: 21 },
  ] as const;
  // Стойка без рук, 64×64. Подошва на строке 63, опора сразу под ней.
  static readonly aimFrame = { w: 64, h: 64 };
  static readonly aimFit = {
    originX: 41 / 64,
    originY: 1,
  };
  // Габарит тела стойки без винтовки. Сам ствол крутится и входит в фигуру отдельными частями.
  static readonly aimHit = {
    bodyX: 15,
    bodyY: 1,
    bodyW: 34,
    bodyH: 63,
  };
  // Каска, гимнастёрка и ноги стойки. Винтовка в этот кадр не входит: рука со стволом летит своей картинкой.
  static readonly aimHitParts = [
    { bodyX: 22, bodyY: 1, bodyW: 23, bodyH: 12 },
    { bodyX: 18, bodyY: 12, bodyW: 31, bodyH: 29 },
    { bodyX: 15, bodyY: 40, bodyW: 32, bodyH: 24 },
  ] as const;
  // Ствол, коробка, магазин и руки в пикселях картинки винтовки. Иначе один прямоугольник тянул бы воздух над стволом.
  static readonly rifleHitParts = [
    { x: 3, y: 36, w: 20, h: 9 },
    { x: 16, y: 31, w: 40, h: 22 },
    { x: 24, y: 48, w: 17, h: 13 },
    { x: 50, y: 31, w: 35, h: 31 },
  ] as const;
  // Каска, гимнастёрка и ноги стойки. Винтовка в этот кадр не входит: она летит своей картинкой.
  static readonly blastCuts: readonly GibCut[] = [
    { x: 22, y: 1, w: 18, h: 16 },
    { x: 18, y: 16, w: 31, h: 26 },
    { x: 15, y: 40, w: 32, h: 24 },
  ];
  // Лежащее тело длиннее роста. 100 px длины к 61 px роста стоящего кадра.
  static readonly corpseFrame = { w: 105, h: 51 };
  static readonly corpseFit = {
    originX: 0.5,
    originY: 50.5 / 51,
    scale: RangedEnemy.placed.scale * (61 / 100),
  };
  // Середина среза относительно точки ног, ствол строго влево.
  static get muzzleOffset(): { x: number; y: number } {
    const point = GunnerInfantry.muzzleAt(0, 0, RangedEnemy.placed.scale, 0);
    return { x: point.x, y: point.y };
  }
  // Плечо на кадре стойки. Солдат смотрит влево, спина правее подбородка.
  static readonly breech = { x: 40, y: 20 };
  // Картинка рук нарисована крупнее тела. 0.75 оставляет рукав толще плеча, но не ниткой.
  static readonly armsFit = 0.75;
  // Дуло в пикселях стойки. Сдвиг (4, 41) − (82, 41) картинки рук, уже умноженный на armsFit.
  static readonly muzzleTip = { x: 40 + (4 - 82) * GunnerInfantry.armsFit, y: 20 };
  // Плечо внутри картинки рук: правый край рукава, на высоте ствола.
  static readonly armsPivot = { x: 82, y: 41 };
  // Окно выброса на текстуре рук: над коробкой, между прицелом и кистями. Дуло слева.
  static readonly casingPort = { x: 64, y: 37 };
  // Откат короче, чем у станка пикапа: винтовка короткая, удар должен читаться и сразу гаснуть.
  static readonly recoilKick = { x: 5, climb: 0.12, ms: 90 };
  // Множитель к масштабу винтовки. 1 — пиксель вспышки совпадает с пикселем ствола, иначе огонь не читается.
  static readonly flashPop = { x: 1, y: 1, ms: 100 };
  // На сколько пикселей текстуры ядро уходит вперёд от металла.
  // Выстрел уже откатил срез назад, поэтому к смещению прибавляется длина отката.
  static readonly flashLead = 2;

  // Дороже штурмовика: убивать стрелка выгоднее.
  static readonly coinReward = 2;
  readonly coinReward = GunnerInfantry.coinReward;
  // Пауза после последней пули очереди. Одиночный выстрел ждёт то же время.
  static readonly shotInterval = 1500;
  // Одна пуля, пока волна меньше 20. Каждые 20 волн в очередь добавляется ещё одна.
  static readonly burstMin = 1;
  static readonly burstEvery = 20;
  // Три — потолок: винтовка не становится станковым пулемётом.
  static readonly burstMax = 3;
  // Между пулями. Длиннее вспышки (100 мс) и отката (90 мс), чтобы выстрелы не слипались.
  static readonly burstGap = 150;

  // 1 + целые двадцатки номера волны, не больше burstMax.
  // Волна 19 — одна пуля, 20 — две, 40 — три. Дальше потолок.
  static burstFor(wave: number): number {
    const extra = Math.floor(Math.max(0, wave) / GunnerInfantry.burstEvery);
    return Math.min(GunnerInfantry.burstMax, GunnerInfantry.burstMin + extra);
  }
  // Медленнее пули пикапа. Урон одной пули тот же.
  static readonly shotSpeed = 420;

  // Рубеж остановки. 640 — центр поля шириной 1280.
  protected readonly holdX = 640;
  protected readonly fireDelay = GunnerInfantry.shotInterval;
  protected override readonly burstGap = GunnerInfantry.burstGap;
  protected readonly bulletSpeed = GunnerInfantry.shotSpeed;
  // База выстрела. Прибавку волны добавляет предок.
  protected readonly shotDamage = 2;
  // Стойка стрельбы: тело без винтовки. Пока идёт, в кадрах шага ствол уже нарисован.
  protected readonly idleTexture = GunnerInfantry.aimKey;
  protected readonly muzzle = GunnerInfantry.muzzleOffset;

  // Руки со стволом поверх тела. Крутятся вокруг плеча.
  private rifle!: Phaser.GameObjects.Image;
  // x — пиксели текстуры назад вдоль винтовки. climb — добавка к прицелу, подъём дула в радианах.
  private readonly recoil = { x: 0, climb: 0 };
  // Поворот картинки винтовки к танку, без отдачи. Ноль — строго влево.
  private aim = 0;

  // Кадры бега с винтовкой, стойка без неё, сам ствол и кисти поверх. Труп — последняя картинка.
  // Пути в public/. Строки буквальные: singlefile-сборка подменяет их на data:.
  static readonly images = {
    'gunner-0': 'assets/enemies/gunner/gunner-0.png',
    'gunner-1': 'assets/enemies/gunner/gunner-1.png',
    'gunner-2': 'assets/enemies/gunner/gunner-2.png',
    'gunner-3': 'assets/enemies/gunner/gunner-3.png',
    'gunner-4': 'assets/enemies/gunner/gunner-4.png',
    'gunner-5': 'assets/enemies/gunner/gunner-5.png',
    [GunnerInfantry.aimKey]: 'assets/enemies/gunner/gunner-aim.png',
    [GunnerInfantry.rifleKey]: 'assets/enemies/gunner/gunner-rifle.png',
    [GunnerInfantry.corpseKey]: 'assets/enemies/gunner/gunner-corpse.png',
  } as const;

  // Шесть кадров шага, в том же порядке, что у штурмовика.
  static readonly frameKeys = (
    ['gunner-0', 'gunner-1', 'gunner-2', 'gunner-3', 'gunner-4', 'gunner-5'] as const
  );

  static preload(scene: Phaser.Scene): void {
    for (const [key, path] of Object.entries(this.images)) {
      scene.load.image(key, path);
    }
  }

  // Кадры и винтовка — файлы. Вспышка у среза файла не имеет.
  static ensureTextures(scene: Scene): void {
    if (!scene.textures.exists('gunner-flash')) {
      bake(scene, 'gunner-flash', GUNNER_FLASH_FRAME.w, GUNNER_FLASH_FRAME.h, (g) => this.renderFlash(g));
    }
    const frames = this.frameKeys.filter((key) => scene.textures.exists(key));
    for (const key of [...frames, this.aimKey, this.corpseKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
    // Руки крутятся на любой угол. Ближний фильтр на повороте рвёт ствол, поэтому здесь сглаживание.
    for (const key of [this.rifleKey, 'gunner-flash']) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.LINEAR);
      }
    }
    // Анимация живёт в общем менеджере. Собираем заново: набор кадров мог смениться.
    if (scene.anims.exists('gunner-walk')) {
      scene.anims.remove('gunner-walk');
    }
    scene.anims.create({
      key: 'gunner-walk',
      frames: frames.map((key) => ({ key })),
      frameRate: this.walkFps,
      repeat: -1,
    });
  }

  // Длина очереди на всю жизнь этого тела. Фабрика зовёт и при выходе, и при загрузке.
  override setDamageWave(wave: number): void {
    super.setDamageWave(wave);
    this.burstCount = GunnerInfantry.burstFor(wave);
  }

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    hp: number,
    shots: Phaser.Physics.Arcade.Group,
    fireTarget: WorldPoint,
  ) {
    // Синяя полоска отличает стрелка от красного штурмовика и жёлтого пикапа.
    super(scene, x, y, hp, GunnerInfantry.frameKeys[0], 'gunner-walk', 0x3a8ad4, shots, fireTarget);
    this.rifle = scene.add.image(x, y, GunnerInfantry.rifleKey);
    this.rifle.setOrigin(
      GunnerInfantry.armsPivot.x / GUNNER_RIFLE_FRAME.w,
      GunnerInfantry.armsPivot.y / GUNNER_RIFLE_FRAME.h,
    );
    // Та же глубина, что у тела. Картинку добавляем позже, поэтому при равной глубине винтовка сверху.
    this.rifle.setDepth(this.depth);
    const fit = GunnerInfantry.fit;
    this.setOrigin(fit.originX, fit.originY);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(fit.bodyW, fit.bodyH);
    body.setOffset(fit.bodyX, fit.bodyY);
    this.once('destroy', () => {
      this.scene.tweens.killTweensOf(this.recoil);
      this.rifle.destroy();
    });
    this.syncRifle();
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    // Стойка и труп шире кадра шага. Опора каждый кадр сажает подошву на землю.
    if (this.texture.key === GunnerInfantry.aimKey) {
      this.setOrigin(GunnerInfantry.aimFit.originX, GunnerInfantry.aimFit.originY);
    } else if (this.texture.key === GunnerInfantry.corpseKey) {
      this.setOrigin(GunnerInfantry.corpseFit.originX, GunnerInfantry.corpseFit.originY);
    } else {
      this.setOrigin(GunnerInfantry.fit.originX, GunnerInfantry.fit.originY);
    }
    this.syncRifle();
  }

  override hitRect(): { left: number; top: number; right: number; bottom: number } {
    return GunnerInfantry.unionRects(this.hitRects());
  }

  override hitRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    if (this.texture?.key === GunnerInfantry.aimKey) {
      const body = GunnerInfantry.aimHitParts.map((part) => this.rectFromFit(GunnerInfantry.aimFrame, part));
      return [...body, ...this.posedRifleRects()];
    }
    return GunnerInfantry.hitParts.map((part) => this.rectFromFit(GunnerInfantry.frame, part));
  }

  protected override corpseTexture(): string | null {
    return GunnerInfantry.corpseKey;
  }

  // Тело берём со стойки: в кадре шага ствол нарисован по диагонали и прямоугольником не отделяется.
  // На бегу картинка рук спрятана, поэтому сажаем её в низкую изготовку и уже её кидаем.
  protected override blastBits() {
    const frame = GunnerInfantry.aimFrame;
    const fit = GunnerInfantry.aimFit;
    const bits = frameBits(this.scene, {
      key: GunnerInfantry.aimKey,
      cuts: GunnerInfantry.blastCuts,
      frameW: frame.w,
      frameH: frame.h,
      originX: fit.originX,
      originY: fit.originY,
      scale: this.scaleX,
      x: this.x,
      y: this.y,
    });
    if (!bits || !this.rifle.active) {
      return bits;
    }
    if (this.texture.key !== GunnerInfantry.aimKey) {
      GunnerInfantry.poseRifle(this.rifle, this.x, this.y, this.scaleX, 0.45, { x: 0, climb: 0 });
    }
    bits.push(imageBit(this.rifle));
    return bits;
  }

  // Лежащая картинка длиннее шага, опора стоящего кадра поднимает её над землёй.
  override kill(blastAt?: WorldPoint): void {
    const wasAlive = !this.outOfCombat;
    super.kill(blastAt);
    if (wasAlive && this.active && this.texture.key === GunnerInfantry.corpseKey) {
      this.setOrigin(GunnerInfantry.corpseFit.originX, GunnerInfantry.corpseFit.originY);
      this.setScale(GunnerInfantry.corpseFit.scale);
    }
  }

  protected override severGear(): readonly Phaser.GameObjects.Image[] {
    return [this.rifle];
  }

  // На трупе ствол уже лежит рядом с телом, отдельная картинка рук не нужна.
  protected override onDie(slain: boolean): void {
    if (!slain) {
      return;
    }
    if (this.rifle.active) {
      this.rifle.setVisible(false);
    }
  }

  override hit(damage?: number, wire?: boolean, crit = false): boolean {
    const dead = damage === undefined ? super.hit() : super.hit(damage, wire, crit);
    this.flashSprite(this.rifle);
    this.scene.time.delayedCall(70, () => {
      if (this.rifle.active) {
        this.rifle.clearTint();
      }
    });
    return dead;
  }

  // Пуля выходит из середины среза и летит в танк. Отдача уже в позе: срез не уезжает от пули.
  protected override shotPose(): { x: number; y: number; angle: number } {
    this.aim = GunnerInfantry.barrelAngle(
      this.x,
      this.y,
      this.scaleX,
      this.fireTarget.x,
      this.fireTarget.y,
    );
    this.kickRifle();
    return GunnerInfantry.muzzleAt(this.x, this.y, this.scaleX, this.aim, this.recoil);
  }

  // Вспышка впереди среза, не на стволе. Пуля выходит из канала, огонь — из дула наружу.
  protected override onFire(x: number, y: number, angle: number): void {
    const at = GunnerInfantry.flashOrigin(x, y, angle, this.scaleX);
    const flash = this.scene.add.image(at.x, at.y, 'gunner-flash').setOrigin(0, 0.5).setDepth(16);
    flash.setRotation(angle);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    const pop = GunnerInfantry.flashPop;
    flash.setScale(this.scaleX * pop.x, this.scaleY * pop.y);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      duration: pop.ms,
      ease: 'Quad.In',
      onComplete: () => flash.destroy(),
    });
    const port = GunnerInfantry.casingAt(this.x, this.y, this.scaleX, this.aim, this.recoil);
    ejectCasing(this.scene, port.x, port.y, angle, this.depth, this.scaleX * GunnerInfantry.armsFit);
  }

  private kickRifle(): void {
    this.scene.tweens.killTweensOf(this.recoil);
    const kick = GunnerInfantry.recoilKick;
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
    if (this.rifle?.active) {
      this.rifle.setDepth(this.depth);
    }
  }

  private syncRifle(): void {
    if (!this.rifle.active) {
      return;
    }
    // На бегу ствол нарисован в кадре. Отдельная картинка нужна только в стойке, иначе стволов два.
    const planted = !this.outOfCombat && this.texture.key === this.idleTexture;
    this.rifle.setVisible(planted);
    if (!planted) {
      return;
    }
    this.aim = GunnerInfantry.barrelAngle(
      this.x,
      this.y,
      this.scaleX,
      this.fireTarget.x,
      this.fireTarget.y,
    );
    GunnerInfantry.poseRifle(this.rifle, this.x, this.y, this.scaleX, this.aim, this.recoil);
    this.rifle.setAlpha(this.alpha);
  }

  // Угол картинки винтовки, чтобы срез смотрел в корпус танка.
  // Сама текстура при нуле уже смотрит влево, поэтому к углу на цель прибавляется разворот.
  static barrelAngle(
    anchorX: number,
    anchorY: number,
    scale: number,
    targetX: number,
    targetY: number,
  ): number {
    const mount = GunnerInfantry.mountPoint(anchorX, anchorY, scale);
    const at = Phaser.Math.Angle.Between(mount.x, mount.y, targetX, targetY);
    return Phaser.Math.Angle.Wrap(at + Math.PI);
  }

  // Середина среза и направление пули к цели. aim — поворот без подъёма.
  // Откат сдвигает срез назад вдоль выстрела и не опускает его относительно ствола.
  static muzzleAt(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number } = { x: 0, climb: 0 },
  ): { x: number; y: number; angle: number } {
    const point = GunnerInfantry.muzzlePoint(anchorX, anchorY, scale, aim, recoil);
    return {
      x: point.x,
      y: point.y,
      angle: Phaser.Math.Angle.Wrap(aim - Math.PI),
    };
  }

  // Срез на линии прицела. recoil.x — пиксели текстуры назад, к прикладу.
  private static muzzlePoint(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): { x: number; y: number } {
    const mount = GunnerInfantry.mountPoint(anchorX, anchorY, scale);
    const tip = weaponOffset(
      aim,
      GunnerInfantry.muzzleTip.x - GunnerInfantry.breech.x + recoil.x,
      GunnerInfantry.muzzleTip.y - GunnerInfantry.breech.y,
      scale,
    );
    return { x: mount.x + tip.x, y: mount.y + tip.y };
  }

  // Плечо на стойке. anchor — точка ног, scale — масштаб тела.
  private static mountPoint(anchorX: number, anchorY: number, scale: number): { x: number; y: number } {
    const fit = GunnerInfantry.aimFit;
    return {
      x: anchorX + (GunnerInfantry.breech.x - fit.originX * 64) * scale,
      y: anchorY + (GunnerInfantry.breech.y - fit.originY * 64) * scale,
    };
  }

  // Приклад в руках, срез на линии выстрела. Подъём крутит приклад вокруг среза, чтобы пуля осталась в середине ствола.
  static poseRifle(
    rifle: Phaser.GameObjects.Image,
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): void {
    const place = GunnerInfantry.riflePlace(anchorX, anchorY, scale, aim, recoil);
    rifle.setPosition(place.x, place.y);
    rifle.setScale(scale * GunnerInfantry.armsFit);
    rifle.setRotation(place.rotation);
  }

  // Окно выброса в координатах поля. Та же поза, что у картинки рук, вместе с откатом.
  static casingAt(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): { x: number; y: number } {
    const place = GunnerInfantry.riflePlace(anchorX, anchorY, scale, aim, recoil);
    const mouth = weaponOffset(
      place.rotation,
      GunnerInfantry.casingPort.x - GunnerInfantry.armsPivot.x,
      GunnerInfantry.casingPort.y - GunnerInfantry.armsPivot.y,
      scale * GunnerInfantry.armsFit,
    );
    return { x: place.x + mouth.x, y: place.y + mouth.y };
  }

  // Части повёрнутой винтовки в координатах поля. Тест стойки читает ту же фигуру без спрайта.
  static rifleHitRects(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number } = { x: 0, climb: 0 },
  ): readonly { left: number; top: number; right: number; bottom: number }[] {
    return GunnerInfantry.rifleHitParts.map((part) => (
      GunnerInfantry.riflePartRect(anchorX, anchorY, scale, aim, recoil, part)
    ));
  }

  private posedRifleRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    return GunnerInfantry.rifleHitRects(
      this.x,
      this.y,
      this.scaleX,
      this.aim ?? 0,
      this.recoil ?? { x: 0, climb: 0 },
    );
  }

  private static riflePartRect(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
    part: { x: number; y: number; w: number; h: number },
  ): { left: number; top: number; right: number; bottom: number } {
    const place = GunnerInfantry.riflePlace(anchorX, anchorY, scale, aim, recoil);
    const gunScale = scale * GunnerInfantry.armsFit;
    const corners = [
      { x: part.x, y: part.y },
      { x: part.x + part.w, y: part.y },
      { x: part.x, y: part.y + part.h },
      { x: part.x + part.w, y: part.y + part.h },
    ];
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const corner of corners) {
      const offset = weaponOffset(
        place.rotation,
        corner.x - GunnerInfantry.armsPivot.x,
        corner.y - GunnerInfantry.armsPivot.y,
        gunScale,
      );
      const x = place.x + offset.x;
      const y = place.y + offset.y;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    return { left, top, right, bottom };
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

  // Плечо картинки рук. Отдача уже в повороте: гильза выходит из того окна, которое видно.
  private static riflePlace(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): { x: number; y: number; rotation: number } {
    const rotation = aim + recoil.climb;
    const muzzle = GunnerInfantry.muzzlePoint(anchorX, anchorY, scale, aim, recoil);
    const tip = weaponOffset(
      rotation,
      GunnerInfantry.muzzleTip.x - GunnerInfantry.breech.x,
      GunnerInfantry.muzzleTip.y - GunnerInfantry.breech.y,
      scale,
    );
    return { x: muzzle.x - tip.x, y: muzzle.y - tip.y, rotation };
  }

  // Точка ядра вспышки: впереди дула по направлению выстрела.
  // x/y — уже откатившийся срез. Ствол потом едет обратно, огонь остаётся у того места, где было дуло.
  static flashOrigin(x: number, y: number, angle: number, scale: number): { x: number; y: number } {
    const ahead = (GunnerInfantry.recoilKick.x + GunnerInfantry.flashLead) * scale;
    return {
      x: x + Math.cos(angle) * ahead,
      y: y + Math.sin(angle) * ahead,
    };
  }

  // Вспышка винтовки у среза. Левый край — дуло, огонь только вперёд.
  // Ядро белое, язык узкий, лепестки разной длины: ровный клин выглядит как наклейка.
  static renderFlash(g: Phaser.GameObjects.Graphics): void {
    const y = GUNNER_FLASH_FRAME.h / 2;

    // Оранжевая бахрома. Короткая и кривая, не веер на весь кадр.
    g.fillStyle(0xff4a14, 0.5);
    g.fillTriangle(2, y, 10, 1, 7, y - 1);
    g.fillTriangle(3, y + 1, 9, 16, 6, y + 1);
    g.fillTriangle(6, y, 17, y - 2, 17, y + 3);

    // Жёлтый пороховой язык: шире у канала и сходит на нет. Нижний лепесток длиннее верхнего.
    g.fillStyle(0xffc24a, 1);
    g.fillTriangle(0, y, 12, y - 2, 12, y + 2);
    g.fillTriangle(1, y, 5, 3, 6, y - 1);
    g.fillTriangle(2, y + 1, 4, 15, 8, y + 2);

    // Белое ядро у среза и второй узел чуть выше оси — вспышка не симметричная.
    g.fillStyle(0xfff4c8, 1);
    g.fillTriangle(1, y, 8, y - 1, 8, y + 1);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(2, y, 2);
    g.fillCircle(7, y - 1, 1);
    g.fillRect(13, y - 3, 2, 1);
    g.fillRect(14, y + 3, 1, 2);
  }
}
