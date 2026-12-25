// Пикап: крупная машина. Едет быстрее солдат и встаёт на том же рубеже.
// Очередь из пяти пуль, потом три секунды тишины.
// Урон пули меньше, чем у стрелка, но здоровье выше и награда больше.

import Phaser from 'phaser';
import { PICKUP_FLASH_FRAME } from '@/gfx/looks';
import { ejectCasing } from '@/gfx/casing';
import { bake } from '@/gfx/bake';
import { setTextureFilter } from '@/gfx/textureFilter';
import type { WreckCut } from '@/gfx/cutWreck';
import { spawnWreckDebris } from '@/gfx/wreckDebris';
import { vehicleDeathBlast } from '@/gfx/vehicleBlast';
import { wreckSmokeAt } from '@/gfx/wreckSmoke';
import { weaponOffset } from '@/gfx/weaponOffset';
import type { WorldPoint } from '@/types/WorldPoint';
import { RangedEnemy } from '../RangedEnemy';

export class PickupTruck extends RangedEnemy {
  static readonly debutWave = 10;

  // Корпус толще штурмовика этой волны на волну дебюта.
  // Иначе первая живая машина, на 11-й, выходила бы с рангом 2.
  static hpForWave(wave: number): number {
    return this.waveHp(wave) + this.debutWave;
  }
  // Крест через центр повторяется каждые 180°. Шесть кадров делят эту половину оборота.
  static readonly wheelFrames = 6;
  static readonly corpseKey = 'pickup-wreck';
  // 12 кадров/с: полный оборот креста примерно за полсекунды, рядом со скоростью машины.
  static readonly driveFps = 12;
  // Картинки из assets/. Холст 135×69, низ шин на последней строке.
  static readonly frame = { w: 135, h: 69 };
  static readonly placed = {
    // 135 × 1.4 ≈ та же ширина, что была у фигурного кадра 160 × 1.18.
    scale: 1.4,
    originX: 0.5,
    originY: 1,
    bodyW: 126,
    bodyH: 62,
    bodyX: 4,
    bodyY: 6,
  };
  // Родителю поле нужно, выстрел его не читает: дуло считает shotPose.
  static readonly muzzleOffset = { x: -80, y: -40 };
  // Пять пуль подряд, затем пауза. Пауза между патронами чуть длиннее отдачи,
  // чтобы вспышка успевала погаснуть и очередь не слипалась в одну.
  static readonly burstCount = 5;
  static readonly burstGap = 150;
  static readonly shotInterval = 3000;
  static readonly shotSpeed = 520;
  // Откат: пиксели текстуры назад и подъём дула. Потом ствол возвращается за ms.
  // Ствол на картинке короткий, длинный откат уводил бы казённик в солдата.
  static readonly recoilKick = { x: 4, climb: 0.05, ms: 110 };
  // Хлопок у дула. Доли меньше единицы: картинка вспышки сама по себе шире пули.
  // Короткий: очередь частая, долгая вспышка висит на стволе как наклейка.
  static readonly flashPop = { x: 0.4, y: 0.45, ms: 90 };
  // Ось на кистях, не на коробке. Иначе при наклоне руки уезжают на голову или ниже плеч.
  // Ствол при этом крутится вокруг хвата. Канал чуть выше центра кистей.
  static readonly breech = { x: 115, y: 15 };
  // Левый край ствола. От казённика эта точка уходит влево и крутится вместе со стволом.
  static readonly muzzleTip = { x: 54, y: 14 };
  // Окно наверху коробки, у рукояти. На пиксель выше металла, дуло при этом слева.
  static readonly casingPort = { x: 100, y: 10 };
  // Пламя на капоте обломков. Отсюда поднимается дым.
  static readonly flame = { x: 26, y: 30 };
  // Половины остова поворачиваются вокруг шва за кабиной.
  private static readonly apart = {
    hingeY: 48,
  };
  // Струя огнемёта сажает огонь на капот, а не на задний борт.
  readonly flameSeat = 'hood' as const;
  // Голова стрелка, пулемёт на ходу, кабина, кузов и колёса. Один прямоугольник оставлял воздух над капотом.
  static readonly hitParts = [
    { bodyX: 106, bodyY: 0, bodyW: 13, bodyH: 9 },
    { bodyX: 54, bodyY: 9, bodyW: 66, bodyH: 14 },
    { bodyX: 38, bodyY: 18, bodyW: 83, bodyH: 16 },
    { bodyX: 0, bodyY: 34, bodyW: 135, bodyH: 27 },
    { bodyX: 14, bodyY: 59, bodyW: 22, bodyH: 10 },
    { bodyX: 88, bodyY: 59, bodyW: 31, bodyH: 10 },
  ] as const;
  // На рубеже пулемёт снят с кадра: стрелок в кузове, кабина, кузов и колёса.
  static readonly aimHitParts = [
    { bodyX: 106, bodyY: 0, bodyW: 14, bodyH: 19 },
    { bodyX: 38, bodyY: 18, bodyW: 83, bodyH: 16 },
    { bodyX: 0, bodyY: 34, bodyW: 135, bodyH: 27 },
    { bodyX: 14, bodyY: 59, bodyW: 22, bodyH: 10 },
    { bodyX: 88, bodyY: 59, bodyW: 31, bodyH: 10 },
  ] as const;
  // Ствол, коробка и станок в пикселях картинки пулемёта. Иначе один прямоугольник тянул бы воздух над стволом.
  static readonly gunHitParts = [
    { x: 54, y: 13, w: 22, h: 4 },
    { x: 75, y: 11, w: 30, h: 7 },
    { x: 84, y: 9, w: 35, h: 14 },
  ] as const;

  static readonly coinReward = 3;
  readonly coinReward = PickupTruck.coinReward;
  private smoke?: Phaser.GameObjects.Particles.ParticleEmitter;
  // Столб снял спрайт, а дым остался на половине капота и гаснет вместе с ней.
  private smokeFollows = false;
  override readonly hitRadius = 86;

  // Габарит составной фигуры: ширина для напалма и мин, центр для прицела.
  override hitRect(): { left: number; top: number; right: number; bottom: number } {
    return PickupTruck.unionRects(this.hitRects());
  }

  override hitRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    if (this.texture?.key === PickupTruck.aimKey) {
      const body = PickupTruck.aimHitParts.map((part) => this.rectFromFit(PickupTruck.frame, part));
      return [...body, ...this.posedGunRects()];
    }
    return PickupTruck.hitParts.map((part) => this.rectFromFit(PickupTruck.frame, part));
  }

  override ionSole(): number {
    const rect = this.hitRect();
    return (rect.right - rect.left) / 2;
  }

  protected readonly holdX = 640;
  protected readonly fireDelay = PickupTruck.shotInterval;
  protected override readonly burstCount = PickupTruck.burstCount;
  protected override readonly burstGap = PickupTruck.burstGap;
  protected readonly bulletSpeed = PickupTruck.shotSpeed;
  // Тот же урон пули, что у стрелка, но выстрелов больше. Прибавку волны добавляет предок.
  protected readonly shotDamage = 2;
  // На рубеже кузов без пулемёта. Пока едет, ствол уже нарисован в кадрах колёс.
  protected readonly idleTexture = 'pickup-aim';
  protected readonly muzzle = PickupTruck.muzzleOffset;

  static readonly aimKey = 'pickup-aim';
  static readonly gunKey = 'pickup-gun';
  static readonly flashKey = 'pickup-flash';

  // Шесть кадров хода со стволом, стойка без него, сам ствол и обломки.
  // Вспышка не из файла: её рисует renderFlash.
  // Пути буквальные: singlefile-сборка подменяет их на data:.
  static readonly images = {
    'pickup-0': 'assets/enemies/pickup/pickup-0.png',
    'pickup-1': 'assets/enemies/pickup/pickup-1.png',
    'pickup-2': 'assets/enemies/pickup/pickup-2.png',
    'pickup-3': 'assets/enemies/pickup/pickup-3.png',
    'pickup-4': 'assets/enemies/pickup/pickup-4.png',
    'pickup-5': 'assets/enemies/pickup/pickup-5.png',
    [PickupTruck.aimKey]: 'assets/enemies/pickup/pickup-aim.png',
    [PickupTruck.gunKey]: 'assets/enemies/pickup/pickup-gun.png',
    [PickupTruck.corpseKey]: 'assets/enemies/pickup/pickup-wreck.png',
  } as const;

  static readonly frameKeys = (
    ['pickup-0', 'pickup-1', 'pickup-2', 'pickup-3', 'pickup-4', 'pickup-5'] as const
  );

  // Ствол — отдельная картинка поверх кузова: так же, как в рисунке, металл перекрывает руку и станок.
  private gun!: Phaser.GameObjects.Image;
  // x — пиксели текстуры назад вдоль ствола. climb — добавка к прицелу, подъём дула в радианах.
  private readonly recoil = { x: 0, climb: 0 };
  // Поворот картинки ствола к танку, без отдачи. Ноль — строго влево.
  private aim = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    hp: number,
    shots: Phaser.Physics.Arcade.Group,
    fireTarget: WorldPoint,
    private readonly cutWreck: (scene: Phaser.Scene, key: string, frame: typeof PickupTruck.frame) => WreckCut | null,
  ) {
    // hp + 1: машина чуть живучее пехоты той же волны.
    // Жёлтая полоска HP, текстуры pickup-0 … pickup-5, анимация pickup-drive.
    super(scene, x, y, hp + 1, 'pickup-0', 'pickup-drive', 0xe0a020, shots, fireTarget);
    const placed = PickupTruck.placed;
    // Машина нарисована крупнее солдата, дополнительный масштаб небольшой.
    this.setScale(placed.scale);
    // Точка опоры ближе к низу кузова, чтобы колёса стояли на «земле» дорожки.
    this.setOrigin(placed.originX, placed.originY);
    const body = this.body as Phaser.Physics.Arcade.Body;
    // Хитбокс шире и ниже, чем у солдата: это корпус машины, не человек.
    body.setSize(placed.bodyW, placed.bodyH);
    body.setOffset(placed.bodyX, placed.bodyY);

    this.gun = scene.add.image(x, y, PickupTruck.gunKey);
    // Картинка ствола — тот же холст, что у машины: казённик в своих пикселях.
    this.gun.setOrigin(
      PickupTruck.breech.x / PickupTruck.frame.w,
      PickupTruck.breech.y / PickupTruck.frame.h,
    );
    // Та же глубина, что у кузова. Картинку добавляем позже, поэтому при равной глубине ствол сверху.
    this.gun.setDepth(this.depth);
    this.once('destroy', () => {
      this.scene.tweens.killTweensOf(this.recoil);
      this.gun.destroy();
      if (!this.smokeFollows) {
        this.smoke?.destroy();
      }
    });
    this.syncGun();
  }

  override mechanical(): boolean {
    return true;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.syncGun();
  }

  protected override corpseTexture(): string | null {
    return PickupTruck.corpseKey;
  }

  // Столб режет сгоревший кадр, не ход с колёсами. Ствол на обломках уже нарисован, живой не режем.
  protected override prepareSever(): void {
    this.setTexture(PickupTruck.corpseKey);
    this.setOrigin(PickupTruck.placed.originX, PickupTruck.placed.originY);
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
      const ox = hood.originX * PickupTruck.frame.w;
      const oy = hood.originY * PickupTruck.frame.h;
      const lx = (PickupTruck.flame.x - ox) * hood.scaleX;
      const ly = (PickupTruck.flame.y - oy) * hood.scaleY;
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

  // Знак как у разреза: положительный — первая половина, отрицательный — вторая.
  private hoodSide(angle: number): number {
    const ox = this.originX * PickupTruck.frame.w;
    const oy = this.originY * PickupTruck.frame.h;
    const lx = (PickupTruck.flame.x - ox) * this.scaleX;
    const ly = (PickupTruck.flame.y - oy) * this.scaleY;
    const cos = Math.cos(this.rotation);
    const sin = Math.sin(this.rotation);
    const wx = lx * cos - ly * sin;
    const wy = lx * sin + ly * cos;
    return wx * -Math.sin(angle) + wy * Math.cos(angle);
  }

  // Взрыв в момент гибели, потом на поле остаётся текстура разбитой машины.
  // Ствол — отдельный спрайт: на обломках он уже нарисован сломанным.
  protected override onDie(slain: boolean): void {
    if (!slain) {
      return;
    }
    this.scene.tweens.killTweensOf(this.recoil);
    if (this.gun.active) {
      this.gun.setVisible(false);
    }
    this.playDeathBlast();
    const anchor = PickupTruck.smokeAnchor(this.scaleX);
    this.smoke = wreckSmokeAt(this.scene, this.x + anchor.x, this.y + anchor.y, this.scaleX);
  }

  // Мина, артиллерия, залп и авиабомба передают центр разрыва. От них кузов расходится по шву,
  // колёса выкатываются. Столб ионной пушки режет тот же сгоревший кадр вдоль луча.
  // Пуля и огонь этот центр не передают: остаётся целый остов.
  override kill(blastAt?: WorldPoint): void {
    if (this.outOfCombat || this.hp > 0 || !blastAt) {
      super.kill(blastAt);
      return;
    }
    const cut = this.cutWreck(this.scene, PickupTruck.corpseKey, PickupTruck.frame);
    super.kill();
    if (!cut) {
      return;
    }
    this.setVisible(false);
    this.spawnApart(cut);
  }

  override hit(damage?: number, wire?: boolean, crit = false): boolean {
    const dead = damage === undefined ? super.hit() : super.hit(damage, wire, crit);
    this.flashSprite(this.gun);
    this.scene.time.delayedCall(70, () => {
      if (this.gun.active) {
        this.gun.clearTint();
      }
    });
    return dead;
  }

  // Дуло уже повёрнуто к танку: пуля выходит из наконечника и летит вдоль ствола.
  protected override shotPose(): { x: number; y: number; angle: number } {
    this.aim = PickupTruck.barrelAngle(
      this.x,
      this.y,
      this.scaleX,
      this.fireTarget.x,
      this.fireTarget.y,
    );
    return PickupTruck.muzzleAt(this.x, this.y, this.scaleX, this.aim);
  }

  // Вспышка остаётся в точке дула, ствол в этот момент отскакивает назад.
  protected override onFire(x: number, y: number, angle: number): void {
    this.kickGun();
    const port = PickupTruck.casingAt(this.x, this.y, this.scaleX, this.aim, this.recoil);
    ejectCasing(this.scene, port.x, port.y, angle, this.depth, this.scaleX);
    const flash = this.scene.add.image(x, y, PickupTruck.flashKey).setOrigin(0, 0.5).setDepth(16);
    flash.setRotation(angle);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    // Шире пули, но меньше кузова. Вдоль выстрела не сжимаем: иначе вспышка снова становится чёрточкой.
    const pop = PickupTruck.flashPop;
    flash.setScale(pop.x, pop.y);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: pop.x * 0.72,
      scaleY: pop.y * 0.55,
      duration: pop.ms,
      ease: 'Cubic.Out',
      onComplete: () => flash.destroy(),
    });
  }

  private kickGun(): void {
    this.scene.tweens.killTweensOf(this.recoil);
    const kick = PickupTruck.recoilKick;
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
    if (this.gun?.active) {
      this.gun.setDepth(this.depth);
    }
  }

  private syncGun(): void {
    if (!this.gun.active) {
      return;
    }
    // На ходу ствол нарисован в кадре. Отдельная картинка нужна только на рубеже, иначе стволов два.
    const planted = !this.outOfCombat && this.texture.key === this.idleTexture;
    this.gun.setVisible(planted);
    if (!planted) {
      return;
    }
    this.aim = PickupTruck.barrelAngle(
      this.x,
      this.y,
      this.scaleX,
      this.fireTarget.x,
      this.fireTarget.y,
    );
    PickupTruck.poseGun(this.gun, this.x, this.y, this.scaleX, this.aim, this.recoil);
    this.gun.setAlpha(this.alpha);
  }

  // Угол картинки ствола, чтобы наконечник смотрел в корпус танка.
  // Сама текстура при нуле уже смотрит влево, поэтому к углу на цель прибавляется разворот.
  static barrelAngle(
    anchorX: number,
    anchorY: number,
    scale: number,
    targetX: number,
    targetY: number,
  ): number {
    const mount = PickupTruck.mountPoint(anchorX, anchorY, scale);
    const at = Phaser.Math.Angle.Between(mount.x, mount.y, targetX, targetY);
    return Phaser.Math.Angle.Wrap(at + Math.PI);
  }

  // Мировые координаты наконечника и направление пули. aim — поворот картинки без отдачи.
  static muzzleAt(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
  ): { x: number; y: number; angle: number } {
    const mount = PickupTruck.mountPoint(anchorX, anchorY, scale);
    const tip = weaponOffset(
      aim,
      PickupTruck.muzzleTip.x - PickupTruck.breech.x,
      PickupTruck.muzzleTip.y - PickupTruck.breech.y,
      scale,
    );
    return {
      x: mount.x + tip.x,
      y: mount.y + tip.y,
      angle: Phaser.Math.Angle.Wrap(aim - Math.PI),
    };
  }

  // Казённик на спрайте машины. anchor — точка опоры кузова, scale — его масштаб.
  private static mountPoint(anchorX: number, anchorY: number, scale: number): { x: number; y: number } {
    return {
      x: anchorX + (PickupTruck.breech.x - PickupTruck.placed.originX * PickupTruck.frame.w) * scale,
      y: anchorY + (PickupTruck.breech.y - PickupTruck.placed.originY * PickupTruck.frame.h) * scale,
    };
  }

  // Ставит ствол казёнником в крепление. Отдача сдвигается назад вдоль уже повёрнутого ствола.
  static poseGun(
    gun: Phaser.GameObjects.Image,
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): void {
    const place = PickupTruck.gunPlace(anchorX, anchorY, scale, aim, recoil);
    gun.setPosition(place.x, place.y);
    gun.setScale(scale);
    gun.setRotation(place.rotation);
  }

  // Окно выброса в координатах поля. Та же поза, что у ствола, вместе с откатом.
  static casingAt(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): { x: number; y: number } {
    const place = PickupTruck.gunPlace(anchorX, anchorY, scale, aim, recoil);
    const mouth = weaponOffset(
      place.rotation,
      PickupTruck.casingPort.x - PickupTruck.breech.x,
      PickupTruck.casingPort.y - PickupTruck.breech.y,
      scale,
    );
    return { x: place.x + mouth.x, y: place.y + mouth.y };
  }

  // Части повёрнутого пулемёта в координатах поля. Тест стойки читает ту же фигуру без спрайта.
  static gunHitRects(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number } = { x: 0, climb: 0 },
  ): readonly { left: number; top: number; right: number; bottom: number }[] {
    return PickupTruck.gunHitParts.map((part) => (
      PickupTruck.gunPartRect(anchorX, anchorY, scale, aim, recoil, part)
    ));
  }

  private posedGunRects(): readonly { left: number; top: number; right: number; bottom: number }[] {
    return PickupTruck.gunHitRects(
      this.x,
      this.y,
      this.scaleX,
      this.aim ?? 0,
      this.recoil ?? { x: 0, climb: 0 },
    );
  }

  private static gunPartRect(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
    part: { x: number; y: number; w: number; h: number },
  ): { left: number; top: number; right: number; bottom: number } {
    const place = PickupTruck.gunPlace(anchorX, anchorY, scale, aim, recoil);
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
        corner.x - PickupTruck.breech.x,
        corner.y - PickupTruck.breech.y,
        scale,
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

  // Казённик на кузове. Отдача уже в сдвиге: гильза выходит из того окна, которое видно.
  private static gunPlace(
    anchorX: number,
    anchorY: number,
    scale: number,
    aim: number,
    recoil: { x: number; climb: number },
  ): { x: number; y: number; rotation: number } {
    const rotation = aim + recoil.climb;
    const mount = PickupTruck.mountPoint(anchorX, anchorY, scale);
    const kick = weaponOffset(rotation, recoil.x, 0, scale);
    return { x: mount.x + kick.x, y: mount.y + kick.y, rotation };
  }

  // Своя скорость: родительский march для пехоты слишком медленный.
  // База 82 + 2 за ранг + случайные 0..8. На первом ранге те же 84..92, шаг как у пехоты.
  override march(): void {
    const speed = 82 + this.paceWave * 2 + Phaser.Math.Between(0, 8);
    this.marchAt(speed);
  }

  static preload(scene: Phaser.Scene): void {
    for (const [key, path] of Object.entries(this.images)) {
      scene.load.image(key, path);
    }
  }

  // Кадры колёс, стойка, остов и ствол — файлы. Хлопок у дула файла не имеет.
  static ensureTextures(scene: Phaser.Scene): void {
    if (!scene.textures.exists('pickup-flash')) {
      bake(scene, 'pickup-flash', PICKUP_FLASH_FRAME.w, PICKUP_FLASH_FRAME.h, (g) => this.renderFlash(g));
    }
    const frames = this.frameKeys.filter((key) => scene.textures.exists(key));
    for (const key of [...frames, this.aimKey, this.corpseKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
    // Ствол крутится на любой угол. Ближний фильтр на повороте рвёт металл, поэтому здесь сглаживание.
    for (const key of [this.gunKey, this.flashKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.LINEAR);
      }
    }
    if (scene.anims.exists('pickup-drive')) {
      scene.anims.remove('pickup-drive');
    }
    if (frames.length > 0) {
      scene.anims.create({
        key: 'pickup-drive',
        frames: frames.map((key) => ({ key })),
        frameRate: this.driveFps,
        repeat: -1,
      });
    }
  }

  // Точка над щелью капота в координатах спрайта. От неё поднимается дым.
  static smokeAnchor(scale: number): { x: number; y: number } {
    const flame = PickupTruck.flame;
    return {
      x: (flame.x - PickupTruck.placed.originX * PickupTruck.frame.w) * scale,
      y: (flame.y - PickupTruck.placed.originY * PickupTruck.frame.h) * scale,
    };
  }

  // Вспышка по центру машины. Обломки уже под ней: вспышка гаснет, корпус остаётся.
  // Второй клуб отложен. Ионный разрез снимает спрайт на следующем кадре,
  // поэтому точка и сцена берутся сразу: иначе таймер трогает уже снятую машину и цикл игры обрывается.
  private playDeathBlast(): void {
    const scene = this.scene;
    const scale = this.scaleX;
    const at = (px: number, py: number) => ({
      x: this.x + (px - PickupTruck.placed.originX * PickupTruck.frame.w) * scale,
      y: this.y + (py - PickupTruck.placed.originY * PickupTruck.frame.h) * scale,
    });
    // Два клуба: капот и кабина. Точки снимаются сразу, вспышку рисует общий взрыв машины.
    const nose = at(40, 34);
    const cab = at(78, 36);
    vehicleDeathBlast(scene, nose, cab);
  }

  // Хлопок у среза. Левый край — дуло, огонь вправо.
  // Овалы разной длины и не на одной оси: ровный клин читается как трапеция.
  // Край полупрозрачный, в режиме ADD он тает, а не режет кадр.
  static renderFlash(g: Phaser.GameObjects.Graphics): void {
    const y = PICKUP_FLASH_FRAME.h / 2;

    g.fillStyle(0xc41808, 0.34);
    g.fillEllipse(18, y + 1, 34, 44);
    g.fillStyle(0xe0240c, 0.42);
    g.fillEllipse(14, y - 9, 22, 18);
    g.fillEllipse(16, y + 12, 26, 16);

    g.fillStyle(0xff3c10, 0.92);
    g.fillCircle(11, y - 10, 8);
    g.fillCircle(13, y + 11, 10);
    g.fillCircle(24, y - 1, 6);

    g.fillStyle(0xff7a1e, 1);
    g.fillEllipse(20, y + 3, 20, 12);
    g.fillEllipse(28, y - 4, 14, 8);

    g.fillStyle(0xffc24a, 1);
    g.fillEllipse(16, y, 26, 9);
    g.fillEllipse(30, y + 1, 14, 5);

    g.fillStyle(0xfff0b0, 1);
    g.fillEllipse(8, y - 1, 13, 8);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(5, y, 3.5);
    g.fillCircle(11, y - 2, 2);
  }

  private spawnApart(cut: WreckCut): void {
    spawnWreckDebris(
      this, cut, PickupTruck.frame, PickupTruck.apart.hingeY,
      (x, y) => this.texPoint(x, y), PickupTruck.flame, this.smoke,
    );
  }

  private texPoint(tx: number, ty: number): { x: number; y: number } {
    const scale = this.scaleX;
    return {
      x: this.x + (tx - PickupTruck.placed.originX * PickupTruck.frame.w) * scale,
      y: this.y + (ty - PickupTruck.placed.originY * PickupTruck.frame.h) * scale,
    };
  }
}
