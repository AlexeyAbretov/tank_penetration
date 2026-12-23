// Штурмовик: обычный солдат. Идёт влево до базы и бьёт её при контакте.
// Удар по базе — взрыв на месте, а не тихое исчезновение.
// С первой волны в отряде пять штурмовиков. На второй planWave добавляет шестого, на третьей — стрелка к шестерым.
// На пятёрках с 5-й мясорубка выпускает толпу тех же штурмовиков с половинным запасом.
// На остальных волнах штурмовик может сместиться по высоте: зазор строя, шаг после разрыва, обход пятна.

// Phaser нужен из-за типа Scene.
import Phaser from 'phaser';
import { activeDifficulty } from '@/difficulty';
import { enemyHasteOf } from '@/gameConfig';
import { contactBlast } from '@/gfx/contactBlast';
import { frameBits, type GibCut } from '@/gfx/gibs';
import { ASSAULT_LOOK } from '@/gfx/looks';
import { setTextureFilter } from '@/gfx/textureFilter';
import type { EnemySave } from '@/types/EnemySave';
import type { WorldPoint } from '@/types/WorldPoint';
import { EnemyUnit } from './EnemyUnit';

export class AssaultInfantry extends EnemyUnit {
  static readonly walkFps = 9;
  static readonly corpseKey = 'infantry-corpse';
  // Шесть кадров шага обрезаны по фигуре. Подошва стоит на строке 62.
  static readonly frame = { w: 53, h: 64 };
  // Опора и хитбокс этих картинок. Общие числа EnemyUnit рассчитаны на кадр 64×80.
  static readonly fit = {
    originX: 35 / 53,
    originY: 63 / 64,
    bodyW: 22,
    bodyH: 52,
    bodyX: 24,
    bodyY: 6,
  };
  // Габарит объединения кадров шага: каска, ствол, ноги. Ширина для напалма и мин.
  static readonly hit = {
    bodyX: 1,
    bodyY: 1,
    bodyW: 51,
    bodyH: 62,
  };
  // Каска, ствол с грудью, ноги. Один прямоугольник оставлял воздух над стволом и под ним.
  static readonly hitParts = [
    { bodyX: 28, bodyY: 1, bodyW: 17, bodyH: 12 },
    { bodyX: 1, bodyY: 12, bodyW: 45, bodyH: 14 },
    { bodyX: 16, bodyY: 26, bodyW: 36, bodyH: 37 },
  ] as const;
  // Лежащее тело шире шага. Низ крови и винтовки — та же земля, что у подошвы.
  // Рост стоящего — 61 px, длина лежащего — 89 px. Тот же масштаб делает труп крупнее.
  static readonly corpseFrame = { w: 91, h: 45 };
  static readonly corpseFit = {
    originX: 0.5,
    originY: 44.5 / 45,
    scale: EnemyUnit.placed.scale * (61 / 89),
  };
  // Каска, ствол, гимнастёрка и ноги кадра infantry-0. Ствол отдельно: он торчит влево из груди.
  static readonly blastCuts: readonly GibCut[] = [
    { x: 28, y: 2, w: 17, h: 12 },
    { x: 1, y: 13, w: 15, h: 7 },
    { x: 16, y: 16, w: 32, h: 25 },
    { x: 22, y: 39, w: 25, h: 24 },
  ];

  // Контакт → подъём → пронос → контакт другой ноги → подъём → пронос. Последний — труп.
  // Пути в public/. Строки буквальные: singlefile-сборка подменяет их на data:.
  static readonly images = {
    'infantry-0': 'assets/enemies/infantry/infantry-0.png',
    'infantry-1': 'assets/enemies/infantry/infantry-1.png',
    'infantry-2': 'assets/enemies/infantry/infantry-2.png',
    'infantry-3': 'assets/enemies/infantry/infantry-3.png',
    'infantry-4': 'assets/enemies/infantry/infantry-4.png',
    'infantry-5': 'assets/enemies/infantry/infantry-5.png',
    [AssaultInfantry.corpseKey]: 'assets/enemies/infantry/infantry-corpse.png',
  } as const;

  // Все ключи кроме трупа — в порядке шага.
  static readonly frameKeys = (
    Object.keys(AssaultInfantry.images) as (keyof typeof AssaultInfantry.images)[]
  ).filter((key) => key !== AssaultInfantry.corpseKey);

  // Убийство даёт 1 монету. Статическое поле читает пропуск волны, не создавая спрайт.
  static readonly coinReward = 1;
  readonly coinReward = AssaultInfantry.coinReward;
  // Доходит до стены, в отличие от стрелков.
  readonly reachesBase = true;
  // Столько здоровья базы снимает один дошедший солдат. Прибавку волны добавляет предок.
  readonly contactDamage = 12;

  // Куда идёт шаг по высоте. null — идёт по своей линии.
  private destY: number | null = null;
  // Разрыв рядом: бой в следующем кадре даст новую высоту или отказ.
  private dodge = false;
  private scareY = 0;
  // Мясорубка остаётся толпой. Фабрика ставит флаг: в отладочном круге пятёрка мясорубкой не бывает.
  private crowd = false;

  // GameScene и студия зовут до create.
  static preload(scene: Phaser.Scene): void {
    for (const [key, path] of Object.entries(this.images)) {
      scene.load.image(key, path);
    }
  }

  // Шесть кадров шага и анимация, которая их крутит. Повторный вызов собирает её заново.
  static ensureTextures(scene: Phaser.Scene): void {
    const frames = this.frameKeys.filter((key) => scene.textures.exists(key));
    // Кадры шага — пиксели. Ближний фильтр не размывает их при увеличении.
    for (const key of frames) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
    if (scene.textures.exists(this.corpseKey)) {
      setTextureFilter(scene.textures.get(this.corpseKey), Phaser.Textures.FilterMode.NEAREST);
    }
    // Анимация живёт в общем менеджере. Собираем заново: порядок кадров мог смениться.
    if (scene.anims.exists('infantry-walk')) {
      scene.anims.remove('infantry-walk');
    }
    scene.anims.create({
      key: 'infantry-walk',
      frames: frames.map((key) => ({ key })),
      frameRate: this.walkFps,
      repeat: -1,
    });
  }

  constructor(scene: Phaser.Scene, x: number, y: number, hp: number) {
    // Первый кадр шага и анимация infantry-walk, красная полоска HP.
    super(scene, x, y, hp, AssaultInfantry.frameKeys[0], 'infantry-walk', 0xd42a2a);
    const fit = AssaultInfantry.fit;
    this.setOrigin(fit.originX, fit.originY);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(fit.bodyW, fit.bodyH);
    body.setOffset(fit.bodyX, fit.bodyY);
  }

  setCrowd(crowd: boolean): void {
    this.crowd = crowd;
  }

  // Новичок и мясорубка идут как раньше. Стандарт отходит после разрыва, ветеран и кошмар ещё держат зазор.
  get scatterMode(): 'off' | 'blast' | 'full' {
    const id = activeDifficulty();
    if (id === 'rookie' || this.crowd) {
      return 'off';
    }
    if (id === 'veteran' || id === 'nightmare') {
      return 'full';
    }
    // Стандарт, песочница и старые ступени: каждый штурмовик каждой волны.
    return 'blast';
  }

  get shifting(): boolean {
    return this.destY !== null;
  }

  get needsLane(): boolean {
    return this.scatterMode !== 'off' && this.destY === null;
  }

  get wantsDodge(): boolean {
    return this.dodge;
  }

  get scareAt(): number {
    return this.scareY;
  }

  // Текущая высота или та, куда уже идёт. Сосед читает её, чтобы не сойтись снова.
  get laneY(): number {
    return this.destY ?? this.y;
  }

  scare(blastY: number): void {
    if (this.scatterMode === 'off' || this.outOfCombat) {
      return;
    }
    this.dodge = true;
    this.scareY = blastY;
  }

  takeLane(y: number | null): void {
    this.dodge = false;
    if (y === null || this.scatterMode === 'off') {
      return;
    }
    this.destY = y;
    this.walkLane();
  }

  stanceSave(): Pick<EnemySave, 'postY'> {
    return this.destY === null ? {} : { postY: this.destY };
  }

  restoreStance(saved: Pick<EnemySave, 'postY'>): void {
    if (saved.postY === undefined || this.scatterMode === 'off') {
      return;
    }
    this.destY = saved.postY;
    this.walkLane();
  }

  protected override act(_delta: number): void {
    if (this.destY === null) {
      return;
    }
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    // Проволока уже погасила шаг влево. По высоте на ней тоже стоим.
    if (!body?.enable || body.velocity.x > -1) {
      body?.setVelocityY(0);
      return;
    }
    if (this.arrived()) {
      this.destY = null;
      body.setVelocityY(0);
      return;
    }
    this.walkLane();
  }

  override syncPace(): void {
    if (this.destY !== null) {
      const body = this.body as Phaser.Physics.Arcade.Body | null;
      // Стоящего на проволоке темп не отпускает, как и обычный шаг.
      if (body?.enable && body.velocity.x > -1) {
        return;
      }
      this.walkLane();
      return;
    }
    super.syncPace();
  }

  protected override resumeMarch(): void {
    super.resumeMarch();
    if (this.destY !== null) {
      this.walkLane();
    }
  }

  override snare(faceX: number, delta: number, hurtIntervalMs: number): boolean {
    const hurt = super.snare(faceX, delta, hurtIntervalMs);
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    body?.setVelocityY(0);
    return hurt;
  }

  private arrived(): boolean {
    if (this.destY === null) {
      return true;
    }
    return Math.abs(this.y - this.destY) <= 6;
  }

  private walkLane(): void {
    if (this.destY === null || this.outOfCombat) {
      return;
    }
    const haste = enemyHasteOf(this.scene.registry);
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (!body?.enable) {
      return;
    }
    const dir = Math.sign(this.destY - this.y) || 0;
    body.setVelocity(-this.stepSpeed * haste, dir * this.stepSpeed * haste);
    this.anims.timeScale = haste;
  }

  override hitRect(): { left: number; top: number; right: number; bottom: number } {
    return this.rectFromFit(AssaultInfantry.frame, AssaultInfantry.hit);
  }

  override hitRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    return AssaultInfantry.hitParts.map((part) => this.rectFromFit(AssaultInfantry.frame, part));
  }

  protected override corpseTexture(): string | null {
    return AssaultInfantry.corpseKey;
  }

  // Режем первый кадр шага: на остальных ноги стоят в другом месте, и прямоугольник снимет воздух.
  protected override blastBits() {
    const frame = AssaultInfantry.frame;
    const fit = AssaultInfantry.fit;
    return frameBits(this.scene, {
      key: AssaultInfantry.frameKeys[0],
      cuts: AssaultInfantry.blastCuts,
      frameW: frame.w,
      frameH: frame.h,
      originX: fit.originX,
      originY: fit.originY,
      scale: this.scaleX,
      x: this.x,
      y: this.y,
    });
  }

  // После смены картинки опора шага уже не подходит: тело лежит, а не стоит.
  override kill(blastAt?: WorldPoint): void {
    const wasAlive = !this.outOfCombat;
    super.kill(blastAt);
    if (wasAlive && this.active && this.texture.key === AssaultInfantry.corpseKey) {
      this.setOrigin(AssaultInfantry.corpseFit.originX, AssaultInfantry.corpseFit.originY);
      this.setScale(AssaultInfantry.corpseFit.scale);
    }
  }

  // До стены доходит живым, поэтому трупа нет: вместо таяния вспышка на корпусе.
  protected override vanish(): void {
    const scene = this.scene;
    const x = this.x;
    const y = this.y;
    this.destroy();
    AssaultInfantry.detonate(scene, x, y);
  }

  // Взрыв о броне. Ноги в (x, y): вспышка по груди, ошмётки формы разлетаются в стороны.
  static detonate(scene: Phaser.Scene, x: number, feetY: number): void {
    const chest = feetY - 48;
    contactBlast(scene, x, chest, feetY);
    const scrap = [
      ASSAULT_LOOK.tunic,
      ASSAULT_LOOK.vest,
      ASSAULT_LOOK.helmet,
      ASSAULT_LOOK.pants,
      ASSAULT_LOOK.boots,
      ASSAULT_LOOK.rifle,
    ];
    for (let i = 0; i < scrap.length; i += 1) {
      const wide = i % 2 === 0;
      const bit = scene.add
        .rectangle(x, chest, wide ? 14 : 8, wide ? 6 : 8, scrap[i])
        .setDepth(31);
      const angle = Phaser.Math.FloatBetween(-Math.PI, 0);
      const dist = Phaser.Math.Between(70, 170);
      scene.tweens.add({
        targets: bit,
        x: x + Math.cos(angle) * dist,
        y: chest + Math.sin(angle) * dist * 0.65 + 48,
        angle: Phaser.Math.Between(-220, 220),
        alpha: 0,
        duration: Phaser.Math.Between(420, 680),
        ease: 'Quad.Out',
        onComplete: () => bit.destroy(),
      });
    }
  }
}
