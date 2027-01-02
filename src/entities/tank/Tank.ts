// Танк игрока. Это не один спрайт, а контейнер: корпус едет сам.
// Башня и ствол крутятся вместе вокруг точки, где башня стоит на крыше.
// Ствол рисуется своим слоем поверх огнемёта. Башня остаётся под ним.
// Сборку танк не читает: контроллер выбора передаёт готовый список, навески и ствол показывают уже взятые слоты.

import Phaser, { GameObjects } from 'phaser';
import {
  paintQuiet,
  SHELL_SLUG_FRAME,
  MUZZLE_FRAME,
  TANK_TURRET_FRAME,
  TANK_WRECK_FRAME,
} from '@/gfx/looks';
import { ejectCasing } from '@/gfx/casing';
import { exhaustAt, idleShift } from '@/gfx/engine';
import { tankBoomAt } from '@/gfx/tankBoom';
import { flamePuffKey } from '@/gfx/flamePuff';
import { smokePuffKey } from '@/gfx/smokePuff';
import type { SpecializationId } from '@/specializations/specializationIds';
import { aimSpeedDeg, baseBlastRadius, fireDelayFor } from './tankUpgrades';
import {
  aimMax,
  aimMin,
  apGunBox,
  apMarkBox,
  cassetteGunBox,
  critBeamAt,
  critBeamBakePx,
  critDesignatorBox,
  critGunBox,
  critLook,
  desiredAim,
  doubleShotGunBox,
  doubleShotLook,
  exhaustAnchor,
  gunBox,
  gunRest,
  heGunBox,
  heMarkBox,
  hullBox,
  inBox,
  incendiaryCanBox,
  incendiaryGunBox,
  incendiaryStripeBox,
  intoAim,
  layout,
  mounted,
  muzzleAlong,
  muzzleAt,
  shotAt,
  spawn,
  sticksOut,
  turretBox,
  type PartBox,
} from './tankGeometry';
import { sameTankLook } from './tankLook';
import { TankAttachments } from './TankAttachments';
import { ensureTextures, preload } from './tankTextures';

export type { PartBox } from './tankGeometry';

export class Tank extends GameObjects.Container {
  static readonly spawn = spawn;
  static readonly aimMin = aimMin;
  static readonly aimMax = aimMax;

  // Вспышка того же диаметра, что круг урона. Текстура muzzle — квадрат 48.
  static readonly blastFlashGrow = 2.2;

  // Красный хлопок крита. Обычный разрыв оставляет белую вспышку muzzle.
  static readonly critBlastTint = 0xff2418;

  // Масштаб вспышки: диаметр круга урона на ширину текстуры. Нулевой радиус оставляет меньший хлопок.
  static blastFlashScale(radius: number): number {
    if (radius <= 0) {
      return 0.55;
    }
    return (radius * 2) / MUZZLE_FRAME.w;
  }

  // Искры стартового радиуса летят с прежней скоростью. Дальше разлёт растёт вместе с кругом.
  static blastSparkScale(radius: number): number {
    if (radius <= 0) {
      return 1;
    }
    return radius / baseBlastRadius;
  }

  // Точка прицеливания врагов: чуть правее носа танка.
  static aimPoint(): { x: number; y: number } {
    return { x: Tank.spawn.x + 24, y: Tank.spawn.y };
  }

  static readonly layout = layout;
  static readonly critLook = critLook;
  static readonly doubleShotLook = doubleShotLook;
  // Крыша кормы башни, в пикселях кадра. Дуло справа, корма слева от оси.
  static readonly shellPort = { x: 16, y: 9 };
  // Гильза снаряда. Кадр 8×4 при масштабе 2 и множителе читаемости 1,5 даёт 24×12.
  // Свечение снаряда 54×22, башня 99×32. Гильза короче свечения и чуть тоньше.
  // heft 2: та же дуга, что у пули, но вдвое ленивее. Пульная гильза здесь была бы точкой.
  static readonly shellCasing = { scale: 2, heft: 2 };
  // Вид летящего снаряда. slug — картинка болванки. glow — прежнее свечение.
  static readonly shellLook: 'glow' | 'slug' = 'slug';
  static readonly shellSlugKey = 'tank-shell';
  static readonly shellCritKey = 'tank-shell-crit';
  static readonly shellFireKey = 'tank-shell-fire';
  static readonly shellHeKey = 'tank-shell-he';
  static readonly shellApKey = 'tank-shell-ap';
  static readonly shellCassetteKey = 'tank-shell-cassette';
  // Кадр 123×40. Четверть оставляет на поле высоту 10: чуть толще трубы ствола.
  static readonly shellSlugScale = 10 / SHELL_SLUG_FRAME.h;

  static readonly hullBox = hullBox;
  static readonly turretBox = turretBox;
  static readonly gunBox = gunBox;
  static readonly critDesignatorBox = critDesignatorBox;
  static readonly doubleShotGunBox = doubleShotGunBox;
  static readonly cassetteGunBox = cassetteGunBox;
  static readonly heGunBox = heGunBox;
  static readonly apGunBox = apGunBox;
  static readonly incendiaryGunBox = incendiaryGunBox;
  static readonly critGunBox = critGunBox;
  static readonly incendiaryCanBox = incendiaryCanBox;
  static readonly incendiaryStripeBox = incendiaryStripeBox;
  static readonly heMarkBox = heMarkBox;
  static readonly apMarkBox = apMarkBox;
  static readonly sticksOut = sticksOut;
  static readonly muzzleAlong = muzzleAlong;
  static readonly critBeamAt = critBeamAt;
  static readonly critBeamBakePx = critBeamBakePx;
  static readonly inBox = inBox;
  static readonly intoAim = intoAim;

  // Откат ствола назад по его картинке, в пикселях. Башня при выстреле не сдвигается.
  static readonly recoilSlide = { kick: 8, ms: 40 };

  static readonly mounted = mounted;
  static readonly muzzleAt = muzzleAt;
  // Круглая вспышка у дула раздувается и гаснет.
  static readonly muzzleFlash = { scale: 1.6, ms: 90 };

  static readonly wreckKey = 'tank-wreck';

  static readonly preload = preload;

  // Башня внутри. Ствол в отдельном слое: крутится так же, но рисуется поверх огнемёта.
  private readonly aim: Phaser.GameObjects.Container;
  private readonly barrel: Phaser.GameObjects.Container;
  private readonly hull: Phaser.GameObjects.Image;
  private readonly turret: Phaser.GameObjects.Image;
  private readonly gun: Phaser.GameObjects.Image;
  private readonly attachments: TankAttachments;
  // После гибели корпус уже спрятан, повторный die ничего не делает.
  private dead = false;

  // Дебаг читает это, чтобы после взрыва не вернуть навеску на поле.
  get isDead(): boolean {
    return this.dead;
  }

  // Редкий выхлоп, пока мотор работает. Гаснет в момент гибели.
  private engine?: Phaser.GameObjects.Particles.ParticleEmitter;
  // Столбы дыма над очагами. Живут, пока контейнер танка на сцене.
  private smokes: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  // Несколько очагов пламени над проломами. Тоже живут вместе с обломками.
  private fires: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  // Сколько миллисекунд танк уже тарахтит. Из этого времени считается тряска.
  private engineMs = 0;
  // Дополнительные прямоугольники башни. Пуля в такую деталь тоже бьёт по танку.
  private turretHits: PartBox[] = [];
  // Миллисекунды до следующего выстрела. 0 — можно стрелять.
  private cooldown = 0;
  // Взятые специализации, которые танк уже показывает. Сборку танк не читает.
  private lookIds: SpecializationId[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensureTextures(scene);

    // Контейнер сам стоит в (x, y). Дети внутри задаются уже относительно этой точки.
    super(scene, x, y);

    const layout = Tank.layout;
    // Корпус чуть правее и ниже центра контейнера.
    this.hull = scene.add.image(layout.hullX, layout.hullY, 'tank-hull');
    // Ось на днище башни. Дети заданы относительно неё, поэтому при наклоне низ стоит на месте.
    this.aim = scene.add.container(layout.seatX, layout.seatY);
    this.barrel = scene.add.container(layout.seatX, layout.seatY);
    this.turret = scene.add.image(layout.turretX - layout.seatX, layout.turretY - layout.seatY, 'tank-turret');
    this.turret.setOrigin(layout.turretOriginX, layout.turretOriginY);
    const rest = gunRest();
    this.gun = scene.add.image(rest.x, rest.y, 'tank-gun');
    this.gun.setOrigin(layout.gunOriginX, layout.gunOriginY);
    this.aim.add(this.turret);
    // Ствол отдельно: маска перекрывает лоб башни и не уходит под огнемёт на крыше.
    this.barrel.add(this.gun);
    this.attachments = new TankAttachments(this, this.hull, this.aim, this.barrel, this.gun);

    this.add([this.hull, this.aim, this.barrel]);
    scene.add.existing(this);
    // Танк рисуется поверх солдат, снарядов и вспышек выстрела врага.
    this.setDepth(25);
    // Размер контейнера для вёрстки. Попадания пуль смотрят части в containsPoint, не этот прямоугольник.
    this.setSize(160, 96);
    const exhaust = Tank.exhaustAnchor();
    this.engine = Tank.engineAt(scene, x + exhaust.x, y + exhaust.y);
    // preupdate идёт каждый кадр, даже когда сцена боя сама стоит на паузе магазина.
    const onIdle = (_time: number, delta: number) => this.idle(delta);
    scene.events.on(Phaser.Scenes.Events.PRE_UPDATE, onIdle);
    this.once('destroy', () => {
      scene.events.off(Phaser.Scenes.Events.PRE_UPDATE, onIdle);
      this.stopEngine();
      for (const smoke of this.smokes) {
        smoke.destroy();
      }
      this.smokes = [];
      for (const fire of this.fires) {
        fire.destroy();
      }
      this.fires = [];
      this.attachments.destroy();
    });
  }

  // Лёгкая тряска всего живого танка и выхлоп, который едет вместе с кормой.
  private idle(delta: number): void {
    if (this.dead || !this.engine) {
      return;
    }
    this.engineMs += delta;
    const shift = Tank.idleShift(this.engineMs);
    const layout = Tank.layout;
    this.hull.setPosition(layout.hullX + shift.x, layout.hullY + shift.y);
    this.aim.setPosition(layout.seatX + shift.x, layout.seatY + shift.y);
    this.barrel.setPosition(this.aim.x, this.aim.y);
    this.barrel.setRotation(this.aim.rotation);
    const exhaust = Tank.exhaustAnchor();
    this.engine.setPosition(this.x + exhaust.x + shift.x, this.y + exhaust.y + shift.y);
    this.attachments.syncLookMounts();
  }

  // Тот же сдвиг, что у лазера: попадание и картинка делят одну формулу.
  static idleShift(ms: number, gain = 1): { x: number; y: number } {
    return idleShift(ms, gain);
  }

  private stopEngine(): void {
    this.engine?.destroy();
    this.engine = undefined;
  }

  // Верх картинки в мире: середина корпуса, макушка башни. Цифра урона стартует отсюда.
  topPoint(): { x: number; y: number } {
    const layout = Tank.layout;
    return {
      x: this.x + layout.hullX,
      y: this.y + layout.seatY - layout.turretOriginY * TANK_TURRET_FRAME.h,
    };
  }

  // Середина корпуса вместе с тряской. Разрыв крупного снаряда садится сюда, не на точку болванки.
  armorPoint(): { x: number; y: number } {
    const layout = Tank.layout;
    const shift = this.shake;
    return {
      x: this.x + layout.hullX + shift.x,
      y: this.y + layout.hullY + shift.y,
    };
  }

  // Попала ли точка (пуля) в корпус, башню или ствол. Пустота между ними не считается.
  // Башня и ствол крутятся вместе с прицелом, ствол ещё отъезжает при откате.
  // Мёртвый танк пуль уже не ловит: на его месте только обломки.
  containsPoint(x: number, y: number): boolean {
    if (this.dead) {
      return false;
    }
    const shift = Tank.idleShift(this.engineMs);
    const localX = x - this.x - shift.x;
    const localY = y - this.y - shift.y;
    if (Tank.inBox(localX, localY, Tank.hullBox())) {
      return true;
    }
    if (this.hullHitBoxes.some((box) => Tank.inBox(localX, localY, box))) {
      return true;
    }
    const aim = Tank.intoAim(localX, localY, this.aim.rotation);
    if (Tank.inBox(aim.x, aim.y, Tank.turretBox())) {
      return true;
    }
    if (Tank.inBox(aim.x, aim.y, this.shownGunBox)) {
      return true;
    }
    return this.turretHitBoxes.some((box) => Tank.inBox(aim.x, aim.y, box));
  }

  // Сдвиг картинки от тряски. Попадание вычитает его, иначе точка не совпадает с корпусом.
  get shake(): { x: number; y: number } {
    return Tank.idleShift(this.engineMs);
  }

  // Поворот башни. Ствол, целеуказатель, луч и маркировка крутятся вместе с ней. Канистры и полоса едут с корпусом.
  get aimAngle(): number {
    return this.aim.rotation;
  }

  // Где сейчас картинка ствола, вместе с откатом. Координаты контейнера прицеливания.
  get gunPlace(): { x: number; y: number } {
    return { x: this.gun.x, y: this.gun.y };
  }

  get shownGunBox(): PartBox {
    return this.attachments.shownGunBox;
  }

  // Длина до дула той трубы, которая сейчас на стволе. Скорость полёта считает путь от базового muzzleLength.
  get shownMuzzleLength(): number {
    return Tank.muzzleAlong(this.shownGunBox, this.gun.x);
  }

  get hullHitBoxes(): readonly PartBox[] {
    return this.attachments.hullHitBoxes;
  }

  get turretHitBoxes(): readonly PartBox[] {
    const extra = this.attachments.turretHitBoxes;
    return extra.length ? [...this.turretHits, ...extra] : this.turretHits;
  }

  // Начало луча в мире, вместе с тряской. Дуло выстрела сдвиг не берёт: картинка луча едет с башней.
  critBeamStart(): { x: number; y: number; angle: number } | null {
    const from = this.attachments.beamOrigin();
    if (!from) {
      return null;
    }
    const angle = this.aim.rotation;
    const point = Tank.mounted(angle, from.x, from.y);
    const shift = this.shake;
    return {
      x: this.x + point.x + shift.x,
      y: this.y + point.y + shift.y,
      angle,
    };
  }

  // Бой уже посчитал, где луч встречает первую фигуру или край поля. Танк врагов не ищет.
  setCritReach(reachPx: number): void {
    this.attachments.setCritReach(reachPx);
  }

  // Серый корпус, башня, ствол и навески. Пулемёт на башне красится отдельно: это другой объект.
  setQuiet(quiet: boolean): void {
    if (this.dead) {
      return;
    }
    paintQuiet(this.hull, quiet);
    paintQuiet(this.turret, quiet);
    paintQuiet(this.gun, quiet);
    this.attachments.setQuiet(quiet);
  }

  // Сцена передаёт готовый список. Тот же состав спрайты не плодит, пустой снимает все навески.
  setLook(ids: readonly SpecializationId[]): void {
    if (this.dead) {
      return;
    }
    if (sameTankLook(this.lookIds, ids)) {
      return;
    }
    this.lookIds = ids.slice();
    this.attachments.setLook(this.lookIds);
  }

  look(): readonly SpecializationId[] {
    return this.lookIds;
  }

  // За кадр башня доворачивается к цели не быстрее купленной скорости.
  // NaN в угле прячет башню и уводит дуло: снаряд тогда тоже не виден.
  static turnAim(current: number, desired: number, deltaMs: number, speedDeg: number): number {
    const speed = Number.isFinite(speedDeg) ? speedDeg : aimSpeedDeg;
    const from = Number.isFinite(current) ? current : 0;
    const step = (Math.max(0, speed) * Math.PI / 180) * (Math.max(0, deltaMs) / 1000);
    const next = from + Phaser.Math.Clamp(desired - from, -step, step);
    return Phaser.Math.Clamp(next, Tank.aimMin, Tank.aimMax);
  }

  // Наводит башню и ствол на точку, обычно на курсор. Угол за кадр ограничен скоростью поворота.
  aimAt(x: number, y: number, deltaMs: number, speedDeg: number): void {
    const desired = desiredAim(this, x, y);
    this.aim.setRotation(Tank.turnAim(this.aim.rotation, desired, deltaMs, speedDeg));
    this.barrel.setRotation(this.aim.rotation);
  }

  // Деталь на башне: крутится вместе с ней. Ствол в своём слое и рисуется поверх.
  // hit — прямоугольник в координатах башни, ещё без поворота.
  attachToTurret(part: Phaser.GameObjects.GameObject, hit: PartBox): void {
    this.aim.add(part);
    this.turretHits.push(hit);
  }

  // Огнемёт добавляется поверх башни. Ствол возвращается перед ним.
  keepBarrelInFront(): void {
    this.bringToTop(this.barrel);
  }

  // Сцена зовёт это каждый кадр, чтобы кулдаун уменьшался даже без выстрела.
  tick(delta: number): void {
    this.cooldown = Math.max(0, this.cooldown - delta);
  }

  // Пытается выстрелить. null — ещё рано. Иначе координаты дула и угол ствола для снаряда.
  // delayMs уже с множителем специализации: танк сам сборку не читает.
  tryFire(
    fireRateLevel: number,
    progressSpeed: number,
    delayMs = fireDelayFor(fireRateLevel, progressSpeed),
  ): { x: number; y: number; angle: number } | null {
    if (this.cooldown > 0) {
      return null;
    }
    // Сразу занимаем кулдаун, чтобы зажатая кнопка мыши не выпускала снаряд каждый кадр.
    this.cooldown = delayMs;
    const shot = this.currentMuzzle();
    // Откат в координатах башни: минус X — назад вдоль ствола, угол башни уже учтён.
    const { x: restX, y: restY } = gunRest();
    this.scene.tweens.killTweensOf(this.gun);
    this.gun.setPosition(restX, restY);
    this.scene.tweens.add({
      targets: this.gun,
      x: restX - Tank.recoilSlide.kick,
      duration: Tank.recoilSlide.ms,
      yoyo: true,
    });
    this.dropShellCasing(shot.angle);
    return shot;
  }

  // Гибель базы: живой танк гаснет, на месте корпуса остаются обломки,
  // взрыв, огонь и дым. Навеску к этому моменту уже разобрал бой.
  die(): void {
    if (this.dead) {
      return;
    }
    this.dead = true;
    this.stopEngine();
    this.scene.tweens.killTweensOf(this.gun);
    this.lookIds = [];
    this.attachments.setLook(this.lookIds);
    for (const child of [...this.list]) {
      const node = child as unknown as Phaser.GameObjects.Components.Visible;
      node.setVisible(false);
    }
    const layout = Tank.layout;

    const wreck = this.scene.add.image(layout.hullX, layout.hullY, Tank.wreckKey);
    this.add(wreck);

    // Взрыв чуть выше середины корпуса: оттуда растут кадры спрайта.
    tankBoomAt(this.scene, this.x + layout.hullX, this.y + layout.hullY - 12);
    // Сначала огонь, поверх него — дым от тех же очагов.
    this.fires = Tank.firesAt(this.scene, this.x, this.y);
    this.smokes = Tank.smokesAt(this.scene, this.x, this.y);
  }

  // Гильза с крыши кормы. Башня уже повёрнута, откат ствола её не увозит: корма стоит.
  private dropShellCasing(angle: number): void {
    const layout = Tank.layout;
    const matrix = this.turret.getWorldTransformMatrix();
    const localX = Tank.shellPort.x - layout.turretOriginX * TANK_TURRET_FRAME.w;
    const localY = Tank.shellPort.y - layout.turretOriginY * TANK_TURRET_FRAME.h;
    const port = new Phaser.Math.Vector2();
    matrix.transformPoint(localX, localY, port);
    const brass = Tank.shellCasing;
    ejectCasing(this.scene, port.x, port.y, angle, this.depth, brass.scale, brass.heft);
  }

  // Второй снаряд двойного выстрела выходит из дула текущей трубы, без новой гильзы и отката.
  currentMuzzle(): { x: number; y: number; angle: number } {
    return shotAt(this, this.aim.rotation, this.gun, this.shownMuzzleLength);
  }

  // Нет файла — остаётся свечение. Огонь, крит, распад, фугас и удачное пробитие берут свою болванку, если она уже загружена.
  // Бой передаёт готовые броски и признаки сборки: картинка сама шанс и сборку не считает.
  // Удачный огонь держит свою картинку и на крите: вспышка попадания всё равно красная.
  // Удачный крит и удачный огонь держат свою картинку и на распаде, фугасе и бронебойном.
  // Удачный распад держит золотую картинку и вместе с фугасом или бронебойным.
  static shellSprite(
    scene: Phaser.Scene,
    crit = false,
    fire = false,
    he = false,
    ap = false,
    cassette = false,
  ): { key: string; scale: number; glow: boolean } {
    if (Tank.shellLook === 'slug' && fire && scene.textures?.exists(Tank.shellFireKey)) {
      return { key: Tank.shellFireKey, scale: Tank.shellSlugScale, glow: false };
    }
    if (Tank.shellLook === 'slug' && crit && scene.textures?.exists(Tank.shellCritKey)) {
      return { key: Tank.shellCritKey, scale: Tank.shellSlugScale, glow: false };
    }
    if (Tank.shellLook === 'slug' && cassette && scene.textures?.exists(Tank.shellCassetteKey)) {
      return { key: Tank.shellCassetteKey, scale: Tank.shellSlugScale, glow: false };
    }
    if (Tank.shellLook === 'slug' && he && scene.textures?.exists(Tank.shellHeKey)) {
      return { key: Tank.shellHeKey, scale: Tank.shellSlugScale, glow: false };
    }
    if (Tank.shellLook === 'slug' && ap && scene.textures?.exists(Tank.shellApKey)) {
      return { key: Tank.shellApKey, scale: Tank.shellSlugScale, glow: false };
    }
    if (Tank.shellLook === 'slug' && scene.textures?.exists(Tank.shellSlugKey)) {
      return { key: Tank.shellSlugKey, scale: Tank.shellSlugScale, glow: false };
    }
    return { key: 'shell', scale: 1, glow: true };
  }

  static readonly exhaustAnchor = exhaustAnchor;

  // Редкий серый выхлоп. Тоньше и ниже столба над обломками.
  static engineAt(
    scene: Phaser.Scene,
    x: number,
    y: number,
    scale = 1,
  ): Phaser.GameObjects.Particles.ParticleEmitter {
    return exhaustAt(scene, x, y, scale);
  }

  // Главный очаг: студия двигает по нему старый одиночный якорь дыма.
  static smokeAnchor(): { x: number; y: number } {
    const focus = Tank.fireFoci()[0];
    return { x: focus.x, y: focus.y - 36 };
  }

  // Очаги в координатах кадра обломков → контейнера танка.
  // Главный в проломе, ещё два по бокам, маленький у ствола.
  static fireFoci(): ReadonlyArray<{ x: number; y: number; power: number }> {
    const ground = TANK_WRECK_FRAME.h / 2 + 24;
    const toTank = (tx: number, ty: number, power: number) => ({
      x: Tank.layout.hullX + (tx - TANK_WRECK_FRAME.w / 2),
      y: Tank.layout.hullY + (ty - TANK_WRECK_FRAME.h / 2),
      power,
    });
    return [
      toTank(102, ground - 22, 1.15),
      toTank(68, ground - 18, 0.75),
      toTank(148, ground - 16, 0.85),
      toTank(118, ground - 10, 0.55),
    ];
  }

  // Белое мягкое пятно: цвет пламени задаёт tint частиц.
  private static flameKey(scene: Phaser.Scene): string {
    return flamePuffKey(scene);
  }

  // Один столб — для студии, когда нужен старый API с якорем.
  // Над большим пламенем лучше брать smokesAt: дым от каждого очага.
  static smokeAt(
    scene: Phaser.Scene,
    x: number,
    y: number,
    scale = 1,
  ): Phaser.GameObjects.Particles.ParticleEmitter {
    return Tank.plumeAt(scene, x, y, 1.1 * scale);
  }

  // Плотный тёмный дым над пламенем: от каждого очага и общий широкий столб.
  // originX/Y — мировые координаты контейнера танка.
  static smokesAt(
    scene: Phaser.Scene,
    originX: number,
    originY: number,
    scale = 1,
  ): Phaser.GameObjects.Particles.ParticleEmitter[] {
    const made: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
    for (const focus of Tank.fireFoci()) {
      const power = focus.power * scale;
      // Старт чуть выше языков огня, чтобы столб читался над пламенем.
      const x = originX + focus.x * scale;
      const y = originY + (focus.y - 30 * focus.power) * scale;
      made.push(Tank.plumeAt(scene, x, y, power));
    }
    // Общий широкий шлейф над всей кучей.
    const mid = Tank.fireFoci()[0];
    const haze = scene.add.particles(
      originX + mid.x * scale,
      originY + (mid.y - 48) * scale,
      smokePuffKey(scene),
      {
        x: { min: -42 * scale, max: 42 * scale },
        y: { min: -6 * scale, max: 10 * scale },
        lifespan: { min: 1800, max: 3200 },
        frequency: 55,
        quantity: 2,
        speedX: { min: -16 * scale, max: 20 * scale },
        speedY: { min: -55 * scale, max: -22 * scale },
        scale: { start: 1.1 * scale, end: 3.8 * scale },
        alpha: { start: 0.55, end: 0 },
        color: [0x5a5348, 0x3e3830, 0x2a2620, 0x181410],
        gravityY: -18 * scale,
      },
    );
    haze.setDepth(31);
    made.push(haze);
    return made;
  }

  // Один столб копоти. power — сила очага (и масштаб студии).
  private static plumeAt(
    scene: Phaser.Scene,
    x: number,
    y: number,
    power: number,
  ): Phaser.GameObjects.Particles.ParticleEmitter {
    const smoke = scene.add.particles(x, y, smokePuffKey(scene), {
      x: { min: -16 * power, max: 16 * power },
      y: { min: -4 * power, max: 8 * power },
      lifespan: { min: 1200, max: 2400 },
      frequency: Math.max(36, Math.round(58 / Math.max(0.4, power))),
      quantity: 2,
      speedX: { min: -20 * power, max: 24 * power },
      speedY: { min: -78 * power, max: -32 * power },
      scale: { start: 0.75 * power, end: 3.0 * power },
      alpha: { start: 0.82, end: 0 },
      color: [0x6e665c, 0x4c463e, 0x322e28, 0x1c1814],
      gravityY: -26 * power,
    });
    // Выше пламени (27–29), иначе ADD-огонь съедает светлый дым.
    smoke.setDepth(30);
    return smoke;
  }

  // Живое пламя над обломками: несколько очагов, выше и шире статичной картинки.
  // originX/Y — мировые координаты контейнера танка; scale — увеличение в студии.
  static firesAt(
    scene: Phaser.Scene,
    originX: number,
    originY: number,
    scale = 1,
  ): Phaser.GameObjects.Particles.ParticleEmitter[] {
    const texture = Tank.flameKey(scene);
    const made: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
    for (const focus of Tank.fireFoci()) {
      const power = focus.power * scale;
      const x = originX + focus.x * scale;
      const y = originY + focus.y * scale;
      // Широкое мягкое пламя: языки вверх, колышутся в стороны.
      const flame = scene.add.particles(x, y, texture, {
        x: { min: -17 * power, max: 17 * power },
        y: { min: 0, max: 8 * power },
        lifespan: { min: 380, max: 820 },
        frequency: Math.max(28, Math.round(48 / focus.power)),
        quantity: 2,
        speedX: { min: -28 * power, max: 28 * power },
        speedY: { min: -110 * power, max: -48 * power },
        scale: { start: 0.85 * power, end: 2.6 * power },
        alpha: { start: 0.95, end: 0 },
        color: [0xfff6c8, 0xffcc44, 0xff7a18, 0xe03808, 0x6a1408],
        blendMode: Phaser.BlendModes.ADD,
        gravityY: -40 * power,
      });
      flame.setDepth(27);
      made.push(flame);
      // Яркое ядро у земли очага — меньше и горячее.
      const core = scene.add.particles(x, y + 2 * scale, texture, {
        x: { min: -8 * power, max: 8 * power },
        y: { min: -2 * power, max: 4 * power },
        lifespan: { min: 180, max: 360 },
        frequency: Math.max(36, Math.round(60 / focus.power)),
        quantity: 1,
        speedX: { min: -12 * power, max: 12 * power },
        speedY: { min: -50 * power, max: -18 * power },
        scale: { start: 0.45 * power, end: 1.1 * power },
        alpha: { start: 1, end: 0.15 },
        color: [0xffffff, 0xfff0a0, 0xffaa33],
        blendMode: Phaser.BlendModes.ADD,
      });
      core.setDepth(28);
      made.push(core);
    }
    // Искры-угольки над всей кучей.
    const mid = Tank.fireFoci()[0];
    const embers = scene.add.particles(originX + mid.x * scale, originY + mid.y * scale, texture, {
      x: { min: -35 * scale, max: 35 * scale },
      y: { min: -4 * scale, max: 10 * scale },
      lifespan: { min: 700, max: 1400 },
      frequency: 70,
      quantity: 1,
      speedX: { min: -40 * scale, max: 40 * scale },
      speedY: { min: -130 * scale, max: -60 * scale },
      scale: { start: 0.22 * scale, end: 0.05 * scale },
      alpha: { start: 1, end: 0 },
      color: [0xffe080, 0xff6010, 0xc03008],
      blendMode: Phaser.BlendModes.ADD,
      gravityY: -10 * scale,
    });
    embers.setDepth(29);
    made.push(embers);
    return made;
  }
}
