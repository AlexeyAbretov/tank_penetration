// Танк игрока. Это не один спрайт, а контейнер: корпус едет сам.
// Башня и ствол крутятся вместе вокруг точки, где башня стоит на крыше.
// Ствол рисуется своим слоем поверх огнемёта. Башня остаётся под ним.
// Сборку танк не читает: сцена передаёт готовый список, навески и ствол показывают уже взятые слоты.

import Phaser, { GameObjects } from 'phaser';
import {
  paintQuiet,
  SHELL_FRAME,
  SHELL_SLUG_FRAME,
  SHELL_PAINT,
  MUZZLE_FRAME,
  TANK_TURRET_FRAME,
  TANK_WRECK_FRAME,
  type ShellPaint,
} from '@/gfx/looks';
import { ejectCasing } from '@/gfx/casing';
import { exhaustAt, idleShift } from '@/gfx/engine';
import { tankBoomAt } from '@/gfx/tankBoom';
import { bake } from '@/gfx/bake';
import { flamePuffKey } from '@/gfx/flamePuff';
import { setTextureFilter } from '@/gfx/textureFilter';
import { smokePuffKey } from '@/gfx/smokePuff';
import type { SpecializationId } from '@/specializations/specializationIds';
import * as geometry from './tankGeometry';
import type { PartBox } from './tankGeometry';
import { sameTankLook } from './tankLook';

export type { PartBox } from './tankGeometry';

export class Tank extends GameObjects.Container {
  static readonly spawn = geometry.spawn;
  // Башня без покупок. Мышь и автонаведение берут одну скорость.
  static readonly aimSpeedDeg = 5;
  // Магазин волны прибавляет 1°/с и добивает до 60.
  static readonly aimSpeedShopStep = 1;
  static readonly maxAimSpeedDeg = 60;
  // Магазин очков прибавляет 1°/с и сам останавливается на 25.
  static readonly aimSpeedProgressStep = 1;
  static readonly maxProgressAimSpeedDeg = 25;
  static readonly aimMin = geometry.aimMin;
  static readonly aimMax = geometry.aimMax;
  static readonly baseFireDelay = 1000;
  static readonly minFireDelay = 200;
  // Прогресс-магазин снимает перезарядку только до 0.50 с.
  static readonly minProgressFireDelay = 500;
  static readonly fireRateStep = 20;
  // Постоянная скорость из магазина между проигрышами: −0.01 с за уровень.
  static readonly progressSpeedStepMs = 10;

  static get maxProgressSpeedLevel(): number {
    return (Tank.baseFireDelay - Tank.minProgressFireDelay) / Tank.progressSpeedStepMs;
  }

  // Прогресс не уводит перезарядку ниже 0.50 с, даже если в сохранении уровень выше нового потолка.
  private static progressCutMs(progressSpeed: number): number {
    const cut = Math.max(0, Math.round(progressSpeed)) * Tank.progressSpeedStepMs;
    return Math.min(cut, Tank.baseFireDelay - Tank.minProgressFireDelay);
  }

  // Магазин между волнами добивает остаток до 0.20 с. Прогресс сам останавливается на 0.50 с.
  static maxFireRateLevel(progressLevel: number): number {
    const room = Tank.baseFireDelay - Tank.progressCutMs(progressLevel) - Tank.minFireDelay;
    return Math.max(0, Math.floor(room / Tank.fireRateStep));
  }

  static fireDelayFor(level: number, progressSpeed: number): number {
    const progressCut = Tank.progressCutMs(progressSpeed);
    const maxShop = Tank.maxFireRateLevel(progressSpeed);
    const capped = Math.min(Math.max(0, Math.round(level)), maxShop);
    // Шаг партии 0,02 с, шаг прогресса 0,01 с. На потолке остаток короче шага
    // всё равно добирается до 0,20 с, иначе кнопка пишет «максимум» на 0,21 с.
    if (maxShop > 0 && capped >= maxShop) {
      return Tank.minFireDelay;
    }
    return Math.max(Tank.minFireDelay, Tank.baseFireDelay - capped * Tank.fireRateStep - progressCut);
  }
  // Полёт до правого края поля 1280 при ровном стволе. Без покупок это 2 с.
  static readonly baseFlightMs = 2000;
  // Магазин партии добивает полёт до 0,40 с. Прогресс сам останавливается на 0,60 с.
  static readonly minFlightMs = 400;
  static readonly minProgressFlightMs = 600;
  // Оба магазина снимают по 0,10 с за уровень.
  static readonly flightStepMs = 100;

  static get maxProgressFlightLevel(): number {
    return (Tank.baseFlightMs - Tank.minProgressFlightMs) / Tank.flightStepMs;
  }

  // Прогресс не уводит полёт ниже 0,60 с, даже если в сохранении уровень выше нового потолка.
  private static progressFlightCutMs(progressLevel: number): number {
    const cut = Math.max(0, Math.round(progressLevel)) * Tank.flightStepMs;
    return Math.min(cut, Tank.baseFlightMs - Tank.minProgressFlightMs);
  }

  // Магазин между волнами добивает остаток до 0,40 с. Прогресс сам останавливается на 0,60 с.
  static maxShopFlightLevel(progressLevel: number): number {
    const room =
      Tank.baseFlightMs - Tank.progressFlightCutMs(progressLevel) - Tank.minFlightMs;
    return Math.max(0, Math.floor(room / Tank.flightStepMs));
  }

  static flightMsFor(level: number, progressLevel: number): number {
    const progressCut = Tank.progressFlightCutMs(progressLevel);
    const maxShop = Tank.maxShopFlightLevel(progressLevel);
    const capped = Math.min(Math.max(0, Math.round(level)), maxShop);
    return Math.max(Tank.minFlightMs, Tank.baseFlightMs - capped * Tank.flightStepMs - progressCut);
  }

  // Пиксели в секунду за тот же отрезок, что shellCrossPx, за время flightMsFor.
  static shellSpeedFor(level: number, progressLevel: number): number {
    return (geometry.shellCrossPx() * 1000) / Tank.flightMsFor(level, progressLevel);
  }
  // Радиус взрыва снаряда без покупок. Уровень магазина и прогресса прибавляет blastRadiusPerLevel.
  static readonly baseBlastRadius = 10;
  static readonly blastRadiusPerLevel = 2;
  // Сумма уровней магазина и прогресса не выше 27: радиус тогда 64. Прогресс сам не выше 16.
  static readonly maxBlastLevel = 27;
  static readonly maxProgressBlastLevel = 16;
  // Вспышка того же диаметра, что круг урона. Текстура muzzle — квадрат 48.
  static readonly blastFlashGrow = 2.2;

  // Магазин между волнами добивает остаток до общего потолка.
  static maxShopBlastLevel(progressLevel: number): number {
    return Math.max(0, Tank.maxBlastLevel - progressLevel);
  }

  static blastRadiusFor(level: number): number {
    const capped = Math.min(Math.max(0, Math.round(level)), Tank.maxBlastLevel);
    return Tank.baseBlastRadius + capped * Tank.blastRadiusPerLevel;
  }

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
    return radius / Tank.baseBlastRadius;
  }

  // Снаряд без покупок врагов не толкает. Магазин волны даёт +3 px за уровень, прогресс — +1.
  // Сумма не выше 100. Прогресс сам не выше 50.
  static readonly shopKnockbackPerLevel = 3;
  static readonly progressKnockbackPerLevel = 1;
  static readonly maxKnockbackPx = 100;
  static readonly maxProgressKnockbackLevel = 50;

  // Магазин между волнами добивает остаток до общего потолка шагами по 3 px.
  static maxShopKnockbackLevel(progressLevel: number): number {
    const room = Tank.maxKnockbackPx - progressLevel * Tank.progressKnockbackPerLevel;
    return Math.max(0, Math.floor(room / Tank.shopKnockbackPerLevel));
  }

  static knockbackPxFor(shopLevel: number, progressLevel: number): number {
    const shop = Math.max(0, Math.round(shopLevel)) * Tank.shopKnockbackPerLevel;
    const progress = Math.max(0, Math.round(progressLevel)) * Tank.progressKnockbackPerLevel;
    return Math.min(Tank.maxKnockbackPx, shop + progress);
  }

  // Шанс поглотить чужой патрон или снаряд, в процентах. 0 — каждый наносит урон.
  // Один уровень — один процент, выше 30 прогресс не ставит.
  // Очередь не делит один бросок: шанс кидают на каждый выстрел отдельно.
  static readonly maxAbsorbChance = 30;

  static absorbChanceFor(level: number): number {
    return Math.min(Tank.maxAbsorbChance, Math.max(0, Math.round(level)));
  }

  // Точка прицеливания врагов: чуть правее носа танка.
  static aimPoint(): { x: number; y: number } {
    return { x: Tank.spawn.x + 24, y: Tank.spawn.y };
  }

  static readonly layout = geometry.layout;
  static readonly critLook = geometry.critLook;
  static readonly doubleShotLook = geometry.doubleShotLook;
  static readonly critBeamKey = 'tank-crit-beam';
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

  static readonly hullBox = geometry.hullBox;
  static readonly turretBox = geometry.turretBox;
  static readonly gunBox = geometry.gunBox;
  static readonly critDesignatorBox = geometry.critDesignatorBox;
  static readonly doubleShotGunBox = geometry.doubleShotGunBox;
  static readonly cassetteGunBox = geometry.cassetteGunBox;
  static readonly heGunBox = geometry.heGunBox;
  static readonly apGunBox = geometry.apGunBox;
  static readonly incendiaryGunBox = geometry.incendiaryGunBox;
  static readonly critGunBox = geometry.critGunBox;
  static readonly incendiaryCanBox = geometry.incendiaryCanBox;
  static readonly incendiaryStripeBox = geometry.incendiaryStripeBox;
  static readonly heMarkBox = geometry.heMarkBox;
  static readonly apMarkBox = geometry.apMarkBox;
  static readonly sticksOut = geometry.sticksOut;
  static readonly muzzleAlong = geometry.muzzleAlong;
  static readonly critBeamAt = geometry.critBeamAt;
  static readonly critBeamBakePx = geometry.critBeamBakePx;
  static readonly inBox = geometry.inBox;
  static readonly intoAim = geometry.intoAim;

  // Откат ствола назад по его картинке, в пикселях. Башня при выстреле не сдвигается.
  static readonly recoilSlide = { kick: 8, ms: 40 };

  static readonly mounted = geometry.mounted;
  static readonly muzzleAt = geometry.muzzleAt;
  // Круглая вспышка у дула раздувается и гаснет.
  static readonly muzzleFlash = { scale: 1.6, ms: 90 };

  static readonly wreckKey = 'tank-wreck';

  // Пути в public/. Строки буквальные: singlefile-сборка подменяет их на data:.
  static readonly images = {
    'tank-hull': 'assets/tank/tank-hull.png',
    'tank-turret': 'assets/tank/tank-turret.png',
    'tank-gun': 'assets/tank/tank-gun.png',
    'tank-wreck': 'assets/tank/tank-wreck.png',
    'tank-crit-barrel': 'assets/tank/tank-crit-barrel.png',
    'tank-crit-designator': 'assets/tank/tank-crit-designator.png',
    'tank-double-shot-barrel': 'assets/tank/tank-double-shot-barrel.png',
    'tank-cassette-barrel': 'assets/tank/tank-cassette-barrel.png',
    'tank-he-barrel': 'assets/tank/tank-he-barrel.png',
    'tank-ap-barrel': 'assets/tank/tank-ap-barrel.png',
    'tank-incendiary-barrel': 'assets/tank/tank-incendiary-barrel.png',
    'tank-incendiary-cans': 'assets/tank/tank-incendiary-cans.png',
    'tank-incendiary-stripe': 'assets/tank/tank-incendiary-stripe.png',
    'tank-he-mark': 'assets/tank/tank-he-mark.png',
    'tank-ap-mark': 'assets/tank/tank-ap-mark.png',
    'tank-shell': 'assets/tank/tank-shell.png',
    'tank-shell-crit': 'assets/tank/tank-shell-crit.png',
    'tank-shell-fire': 'assets/tank/tank-shell-fire.png',
    'tank-shell-he': 'assets/tank/tank-shell-he.png',
    'tank-shell-ap': 'assets/tank/tank-shell-ap.png',
    'tank-shell-cassette': 'assets/tank/tank-shell-cassette.png',
  } as const;

  // GameScene и студия зовут до create.
  static preload(scene: Phaser.Scene): void {
    for (const [key, path] of Object.entries(this.images)) {
      scene.load.image(key, path);
    }
  }

  // Башня внутри. Ствол в отдельном слое: крутится так же, но рисуется поверх огнемёта.
  private readonly aim: Phaser.GameObjects.Container;
  private readonly barrel: Phaser.GameObjects.Container;
  private readonly hull: Phaser.GameObjects.Image;
  private readonly turret: Phaser.GameObjects.Image;
  private readonly gun: Phaser.GameObjects.Image;
  // Какая труба сейчас на стволе. Заглушка картинки ключ текстуры не хранит.
  private gunKey = 'tank-gun';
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
  // Картинки навесок. Крит, фугас, бронебойный, зажигательный, двойной выстрел и кассета меняют саму трубу, отдельных спрайтов у ствола нет.
  // Зажигательный ещё держит канистры и полосу на корпусе. Фугас и бронебойный ещё ставят маркировку на башне.
  private readonly lookSprites = new Map<SpecializationId, Phaser.GameObjects.Image[]>();
  // Луч крита. Цель не выбирает и пули не ловит.
  private critBeam?: Phaser.GameObjects.Image;
  // Длина видимого луча. Бой передаёт готовое число до передней грани первой фигуры.
  private critReach = Tank.critBeamBakePx();
  // Серый тинт выключенной стрельбы. Новая навеска красится тем же, что корпус.
  private quiet = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    Tank.ensureTextures(scene);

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
    const rest = geometry.gunRest();
    this.gun = scene.add.image(rest.x, rest.y, 'tank-gun');
    this.gun.setOrigin(layout.gunOriginX, layout.gunOriginY);
    this.aim.add(this.turret);
    // Ствол отдельно: маска перекрывает лоб башни и не уходит под огнемёт на крыше.
    this.barrel.add(this.gun);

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
      this.clearLookSprites();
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
    this.syncLookMounts();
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

  // Прямоугольник той трубы, которая сейчас нарисована. Крит, фугас, бронебойный, зажигательный, двойной выстрел и кассета подменяют картинку.
  get shownGunBox(): PartBox {
    if (this.showsDoubleShotGun()) {
      return Tank.doubleShotGunBox(this.gun.x, this.gun.y);
    }
    if (this.showsCassetteGun()) {
      return Tank.cassetteGunBox(this.gun.x, this.gun.y);
    }
    if (this.showsHeGun()) {
      return Tank.heGunBox(this.gun.x, this.gun.y);
    }
    if (this.showsApGun()) {
      return Tank.apGunBox(this.gun.x, this.gun.y);
    }
    if (this.showsIncendiaryGun()) {
      return Tank.incendiaryGunBox(this.gun.x, this.gun.y);
    }
    if (this.showsCritGun()) {
      return Tank.critGunBox(this.gun.x, this.gun.y);
    }
    return Tank.gunBox(this.gun.x, this.gun.y);
  }

  // Длина до дула той трубы, которая сейчас на стволе. Скорость полёта считает путь от базового muzzleLength.
  get shownMuzzleLength(): number {
    return Tank.muzzleAlong(this.shownGunBox, this.gun.x);
  }

  // Дополнительные прямоугольники корпуса. Деталь внутри hullBox сюда не входит.
  get hullHitBoxes(): readonly PartBox[] {
    if (!this.lookSprites.has('incendiary')) {
      return [];
    }
    const hull = Tank.hullBox();
    return [Tank.incendiaryCanBox(), Tank.incendiaryStripeBox()].filter((box) => Tank.sticksOut(box, hull));
  }

  // Дополнительные прямоугольники башни. Пуля в такую деталь тоже попадает в танк.
  // Луч крита сюда не входит: он только рисует прицел.
  get turretHitBoxes(): readonly PartBox[] {
    const extra: PartBox[] = [];
    if (this.lookSprites.has('crit')) {
      const mount = this.critMount();
      extra.push(Tank.critDesignatorBox(this.gun.x, this.gun.y, mount.along, mount.rise));
    }
    const turret = Tank.turretBox();
    if (this.lookSprites.has('he')) {
      const mark = Tank.heMarkBox();
      if (Tank.sticksOut(mark, turret)) {
        extra.push(mark);
      }
    }
    if (this.lookSprites.has('armorPiercing')) {
      const mark = Tank.apMarkBox();
      if (Tank.sticksOut(mark, turret)) {
        extra.push(mark);
      }
    }
    if (!extra.length) {
      return this.turretHits;
    }
    return [...this.turretHits, ...extra];
  }

  // Начало луча в мире, вместе с тряской. Дуло выстрела сдвиг не берёт: картинка луча едет с башней.
  critBeamStart(): { x: number; y: number; angle: number } | null {
    if (!this.critBeam || this.quiet || this.dead) {
      return null;
    }
    const angle = this.aim.rotation;
    const mount = this.critMount();
    const from = Tank.critBeamAt(this.gun.x, this.gun.y, mount.along, mount.rise);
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
    if (Tank.ensureCritBeam(this.scene)) {
      this.critBeam?.setTexture(Tank.critBeamKey);
    }
    this.critReach = reachPx;
    this.applyCritReach();
  }

  // Серый корпус, башня, ствол и навески. Пулемёт на башне красится отдельно: это другой объект.
  setQuiet(quiet: boolean): void {
    if (this.dead) {
      return;
    }
    this.quiet = quiet;
    paintQuiet(this.hull, quiet);
    paintQuiet(this.turret, quiet);
    paintQuiet(this.gun, quiet);
    for (const sprites of this.lookSprites.values()) {
      for (const sprite of sprites) {
        paintQuiet(sprite, quiet);
      }
    }
    this.syncLookMounts();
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
    this.syncLookSprites();
    this.syncGunLook();
    this.syncLookMounts();
  }

  look(): readonly SpecializationId[] {
    return this.lookIds;
  }

  // Снимает детали, которых больше нет в списке, и ставит недостающие.
  private syncLookSprites(): void {
    for (const [id, sprites] of this.lookSprites) {
      if (!this.lookIds.includes(id)) {
        for (const sprite of sprites) {
          sprite.destroy();
        }
        this.lookSprites.delete(id);
        if (id === 'crit') {
          this.clearCritBeam();
        }
      }
    }
    for (const id of this.lookIds) {
      if (this.lookSprites.has(id)) {
        continue;
      }
      const sprites = this.mountLook(id);
      if (!sprites.length) {
        continue;
      }
      for (const sprite of sprites) {
        paintQuiet(sprite, this.quiet);
      }
      this.lookSprites.set(id, sprites);
    }
  }

  // Пока картинки специализации нет, навеска на поле не появляется.
  private mountLook(id: SpecializationId): Phaser.GameObjects.Image[] {
    if (id === 'crit') {
      return this.mountCritLook();
    }
    if (id === 'doubleShot') {
      return [];
    }
    if (id === 'cassette') {
      return [];
    }
    if (id === 'incendiary') {
      return this.mountIncendiaryLook();
    }
    if (id === 'he') {
      return this.mountTurretMark('tank-he-mark');
    }
    if (id === 'armorPiercing') {
      return this.mountTurretMark('tank-ap-mark');
    }
    return [];
  }

  // Маркировка на борту башни. Нет файла — на поле её нет. Ствол рисуется поверх.
  private mountTurretMark(key: string): Phaser.GameObjects.Image[] {
    if (!this.scene.textures.exists(key)) {
      return [];
    }
    const look = geometry.shellMarkLook;
    const sprite = this.scene.add.image(0, 0, key);
    sprite.setOrigin(look.originX, look.originY);
    const at = geometry.shellMarkAt();
    sprite.setPosition(at.x, at.y);
    this.aim.add(sprite);
    return [sprite];
  }

  // Канистры и полоса на корпусе. Нет файла — эта часть на поле не появляется.
  private mountIncendiaryLook(): Phaser.GameObjects.Image[] {
    const sprites: Phaser.GameObjects.Image[] = [];
    const look = geometry.incendiaryLook;
    const afterHull = this.getIndex(this.hull) + 1;
    if (this.scene.textures.exists('tank-incendiary-cans')) {
      const cans = this.scene.add.image(0, 0, 'tank-incendiary-cans');
      cans.setOrigin(look.originX, look.originY);
      this.addAt(cans, afterHull);
      sprites.push(cans);
    }
    if (this.scene.textures.exists('tank-incendiary-stripe')) {
      const stripe = this.scene.add.image(0, 0, 'tank-incendiary-stripe');
      stripe.setOrigin(look.stripeOriginX, look.stripeOriginY);
      this.addAt(stripe, this.getIndex(this.hull) + 1);
      sprites.push(stripe);
    }
    return sprites;
  }

  private mountCritLook(): Phaser.GameObjects.Image[] {
    if (!this.scene.textures.exists('tank-crit-designator')) {
      return [];
    }
    const look = Tank.critLook;
    const sprite = this.scene.add.image(0, 0, 'tank-crit-designator');
    sprite.setOrigin(look.originX, look.originY);
    this.barrel.add(sprite);
    this.mountCritBeam();
    return [sprite];
  }

  // Двойной выстрел меняет саму трубу. Отдельной навески под стволом нет.
  private showsDoubleShotGun(): boolean {
    return this.lookIds.includes('doubleShot') && this.gunKey === 'tank-double-shot-barrel';
  }

  // Кассета тоже меняет саму трубу. Отдельной навески под стволом нет.
  private showsCassetteGun(): boolean {
    return this.lookIds.includes('cassette') && this.gunKey === 'tank-cassette-barrel';
  }

  // Фугас меняет текущую трубу, в том числе трубу зажигательного и крита. Двойной выстрел и кассета эту трубу замещают.
  private showsHeGun(): boolean {
    return this.lookIds.includes('he') && this.gunKey === 'tank-he-barrel';
  }

  // Бронебойный меняет текущую трубу, в том числе трубу зажигательного и крита. Двойной выстрел и кассета эту трубу замещают.
  private showsApGun(): boolean {
    return this.lookIds.includes('armorPiercing') && this.gunKey === 'tank-ap-barrel';
  }

  // Зажигательный меняет базовую трубу и трубу крита. Фугас, бронебойный, двойной выстрел и кассета эту трубу замещают.
  private showsIncendiaryGun(): boolean {
    return this.lookIds.includes('incendiary') && this.gunKey === 'tank-incendiary-barrel';
  }

  // Крит меняет базовую трубу. Фугас, бронебойный, зажигательный, двойной выстрел и кассета эту трубу замещают.
  private showsCritGun(): boolean {
    return this.lookIds.includes('crit') && this.gunKey === 'tank-crit-barrel';
  }

  private critMount(): { along: number; rise: number } {
    return geometry.critMount(this.showsDoubleShotGun(), this.showsCritGun());
  }

  // Пока картинки вложения нет, остаётся базовый ствол. Снятие слота возвращает текущую трубу сборки.
  // Двойной выстрел и кассета стоят выше фугаса и бронебойного: они замещают и базовую трубу, и эти трубы.
  // Зажигательный стоит ниже фугаса и бронебойного: свою трубу он ставит вместо базовой и вместо трубы крита.
  // Крит стоит ниже зажигательного: свою трубу он ставит только вместо базовой.
  private syncGunLook(): void {
    const dual = this.lookIds.includes('doubleShot') && this.scene.textures.exists('tank-double-shot-barrel');
    const cassette = this.lookIds.includes('cassette') && this.scene.textures.exists('tank-cassette-barrel');
    const he = this.lookIds.includes('he') && this.scene.textures.exists('tank-he-barrel');
    const ap = this.lookIds.includes('armorPiercing') && this.scene.textures.exists('tank-ap-barrel');
    const incendiary = this.lookIds.includes('incendiary') && this.scene.textures.exists('tank-incendiary-barrel');
    const crit = this.lookIds.includes('crit') && this.scene.textures.exists('tank-crit-barrel');
    const key = dual
      ? 'tank-double-shot-barrel'
      : cassette
        ? 'tank-cassette-barrel'
        : he
          ? 'tank-he-barrel'
          : ap
            ? 'tank-ap-barrel'
            : incendiary
              ? 'tank-incendiary-barrel'
              : crit
                ? 'tank-crit-barrel'
                : 'tank-gun';
    if (this.gunKey !== key) {
      this.gun.setTexture(key);
      this.gunKey = key;
    }
    // После смены кадра размер спрайта должен совпасть с новой картинкой, иначе ствол пропадает.
    if (typeof this.gun.setSizeToFrame === 'function') {
      this.gun.setSizeToFrame();
    }
    const frame = this.gun.frame;
    if ((dual || cassette || he || ap || incendiary || crit) && frame && (!frame.cutWidth || !frame.cutHeight)) {
      this.gun.setTexture('tank-gun');
      this.gunKey = 'tank-gun';
      if (typeof this.gun.setSizeToFrame === 'function') {
        this.gun.setSizeToFrame();
      }
      this.gun.setOrigin(Tank.layout.gunOriginX, Tank.layout.gunOriginY);
      return;
    }
    if (this.gunKey === 'tank-double-shot-barrel') {
      this.gun.setOrigin(Tank.doubleShotLook.originX, Tank.doubleShotLook.originY);
      return;
    }
    if (this.gunKey === 'tank-cassette-barrel') {
      this.gun.setOrigin(geometry.cassetteLook.originX, geometry.cassetteLook.originY);
      return;
    }
    if (this.gunKey === 'tank-he-barrel') {
      this.gun.setOrigin(geometry.heBarrelLook.originX, geometry.heBarrelLook.originY);
      return;
    }
    if (this.gunKey === 'tank-ap-barrel') {
      this.gun.setOrigin(geometry.apBarrelLook.originX, geometry.apBarrelLook.originY);
      return;
    }
    if (this.gunKey === 'tank-incendiary-barrel') {
      this.gun.setOrigin(geometry.incendiaryBarrelLook.originX, geometry.incendiaryBarrelLook.originY);
      return;
    }
    if (this.gunKey === 'tank-crit-barrel') {
      this.gun.setOrigin(geometry.critBarrelLook.originX, geometry.critBarrelLook.originY);
      return;
    }
    this.gun.setOrigin(Tank.layout.gunOriginX, Tank.layout.gunOriginY);
  }

  // Луч сидит на слое ствола: крутится с башней и едет с тряской.
  private mountCritBeam(): void {
    if (this.critBeam || !this.scene.textures.exists(Tank.critBeamKey)) {
      return;
    }
    this.critBeam = this.scene.add.image(0, 0, Tank.critBeamKey);
    this.critBeam.setOrigin(0, 0.5);
    // Луч тонкий и крутится с башней: округление вершин снова собрало бы край ступенькой.
    this.critBeam.setVertexRoundMode('off');
    this.barrel.add(this.critBeam);
    this.applyCritReach();
  }

  // Обрезка оставляет начало текстуры: сужение к концу не сжимается вместе с длиной.
  private applyCritReach(): void {
    const beam = this.critBeam;
    if (!beam) {
      return;
    }
    const look = Tank.critLook;
    const full = Tank.critBeamBakePx();
    const reach = Number.isFinite(this.critReach)
      ? Math.min(full, Math.max(0, this.critReach))
      : full;
    if (reach >= full) {
      beam.setCrop();
      return;
    }
    beam.setCrop(0, 0, reach, look.beamH);
  }

  // Ствол на откате увозит целеуказатель и начало луча. Канистры и полоса едут с корпусом.
  private syncLookMounts(): void {
    const gunX = this.gun.x;
    const gunY = this.gun.y;
    const crit = this.lookSprites.get('crit')?.[0];
    if (crit) {
      const mount = this.critMount();
      crit.setPosition(gunX + mount.along, gunY - mount.rise);
    }
    if (this.critBeam) {
      const mount = this.critMount();
      const from = Tank.critBeamAt(gunX, gunY, mount.along, mount.rise);
      this.critBeam.setPosition(from.x, from.y);
      // На паузе серый танк луч гасит: зелёная линия иначе спорила бы с тинтом.
      this.critBeam.setVisible(!this.quiet);
    }
    const incendiary = this.lookSprites.get('incendiary');
    if (!incendiary) {
      return;
    }
    const shift = this.shake;
    const cans = incendiary.find((sprite) => sprite.texture.key === 'tank-incendiary-cans');
    if (cans) {
      const at = geometry.incendiaryCanAt();
      cans.setPosition(at.x + shift.x, at.y + shift.y);
    }
    const stripe = incendiary.find((sprite) => sprite.texture.key === 'tank-incendiary-stripe');
    if (stripe) {
      const at = geometry.incendiaryStripeAt();
      stripe.setPosition(at.x + shift.x, at.y + shift.y);
    }
  }

  private clearCritBeam(): void {
    this.critBeam?.destroy();
    this.critBeam = undefined;
    this.critReach = Tank.critBeamBakePx();
  }

  private clearLookSprites(): void {
    for (const sprites of this.lookSprites.values()) {
      for (const sprite of sprites) {
        sprite.destroy();
      }
    }
    this.lookSprites.clear();
    this.clearCritBeam();
  }

  static get maxProgressAimSpeedLevel(): number {
    return (Tank.maxProgressAimSpeedDeg - Tank.aimSpeedDeg) / Tank.aimSpeedProgressStep;
  }

  // Прогресс не поднимает поворот выше 25°/с, даже если в сохранении уровень больше.
  private static progressAimAdd(progressLevel: number): number {
    const level = Number.isFinite(progressLevel) ? progressLevel : 0;
    const add = Math.max(0, Math.round(level)) * Tank.aimSpeedProgressStep;
    return Math.min(add, Tank.maxProgressAimSpeedDeg - Tank.aimSpeedDeg);
  }

  // Магазин волны добивает остаток до 60°/с. Прогресс сам останавливается на 25°/с.
  static maxShopAimSpeedLevel(progressLevel: number): number {
    const room = Tank.maxAimSpeedDeg - Tank.aimSpeedDeg - Tank.progressAimAdd(progressLevel);
    return Math.max(0, Math.ceil(room / Tank.aimSpeedShopStep));
  }

  static aimSpeedFor(shopLevel: number, progressLevel: number): number {
    const progressAdd = Tank.progressAimAdd(progressLevel);
    const maxShop = Tank.maxShopAimSpeedLevel(progressLevel);
    const shop = Number.isFinite(shopLevel) ? shopLevel : 0;
    const capped = Math.min(Math.max(0, Math.round(shop)), maxShop);
    const room = Tank.maxAimSpeedDeg - Tank.aimSpeedDeg - progressAdd;
    const shopAdd = maxShop > 0 && capped >= maxShop ? room : capped * Tank.aimSpeedShopStep;
    return Tank.aimSpeedDeg + progressAdd + shopAdd;
  }

  // За кадр башня доворачивается к цели не быстрее купленной скорости.
  // NaN в угле прячет башню и уводит дуло: снаряд тогда тоже не виден.
  static turnAim(current: number, desired: number, deltaMs: number, speedDeg: number): number {
    const speed = Number.isFinite(speedDeg) ? speedDeg : Tank.aimSpeedDeg;
    const from = Number.isFinite(current) ? current : 0;
    const step = (Math.max(0, speed) * Math.PI / 180) * (Math.max(0, deltaMs) / 1000);
    const next = from + Phaser.Math.Clamp(desired - from, -step, step);
    return Phaser.Math.Clamp(next, Tank.aimMin, Tank.aimMax);
  }

  // Наводит башню и ствол на точку, обычно на курсор. Угол за кадр ограничен скоростью поворота.
  aimAt(x: number, y: number, deltaMs: number, speedDeg: number): void {
    const desired = geometry.desiredAim(this, x, y);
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
    delayMs = Tank.fireDelayFor(fireRateLevel, progressSpeed),
  ): { x: number; y: number; angle: number } | null {
    if (this.cooldown > 0) {
      return null;
    }
    // Сразу занимаем кулдаун, чтобы зажатая кнопка мыши не выпускала снаряд каждый кадр.
    this.cooldown = delayMs;
    const shot = this.currentMuzzle();
    // Откат в координатах башни: минус X — назад вдоль ствола, угол башни уже учтён.
    const { x: restX, y: restY } = geometry.gunRest();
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
    this.clearLookSprites();
    this.lookIds = [];
    this.syncGunLook();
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
    return geometry.shotAt(this, this.aim.rotation, this.gun, this.shownMuzzleLength);
  }

  // Свечение печётся здесь. Болванка уже лежит файлом. Корпус, башня, ствол и обломки — ближайший пиксель, чтобы поворот не мылил.
  protected static ensureTextures(scene: Phaser.Scene): void {
    if (!scene.textures.exists('shell')) {
      this.createShell(scene);
    }
    this.ensureCritBeam(scene);
    for (const key of [
      'tank-hull',
      'tank-turret',
      'tank-gun',
      Tank.wreckKey,
      'tank-crit-barrel',
      'tank-crit-designator',
      'tank-double-shot-barrel',
      'tank-cassette-barrel',
      'tank-he-barrel',
      'tank-ap-barrel',
      'tank-incendiary-barrel',
      'tank-incendiary-cans',
      'tank-incendiary-stripe',
      'tank-he-mark',
      'tank-ap-mark',
    ]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
    // Линейный фильтр держит металл на косом угле. Ближайший пиксель собрал бы край ступенькой.
    for (const key of [Tank.shellSlugKey, Tank.shellCritKey, Tank.shellFireKey, Tank.shellHeKey, Tank.shellApKey, Tank.shellCassetteKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.LINEAR);
      }
    }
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

  // Широкое окно удлиняет поле. Старую короткую текстуру снимаем и печём заново.
  // true — текстура появилась или выросла, картинке нужен новый кадр.
  static ensureCritBeam(scene: Phaser.Scene): boolean {
    const need = Tank.critBeamBakePx();
    if (scene.textures.exists(Tank.critBeamKey)) {
      const width = scene.textures.get(Tank.critBeamKey).get().width;
      if (width >= need) {
        return false;
      }
      scene.textures.remove(Tank.critBeamKey);
    }
    Tank.createCritBeam(scene);
    // Линейный фильтр сглаживает тонкий луч на косом угле. Корпус остаётся на ближайшем пикселе.
    setTextureFilter(scene.textures.get(Tank.critBeamKey), Phaser.Textures.FilterMode.LINEAR);
    return true;
  }

  // Зелёный луч целеуказателя: яркое ядро, свечение и сход на нет. Пули его не ловят.
  private static createCritBeam(scene: Phaser.Scene): void {
    const look = Tank.critLook;
    const beamPx = Tank.critBeamBakePx();
    bake(scene, Tank.critBeamKey, beamPx, look.beamH, (g) => {
      const mid = (look.beamH - 1) / 2;
      g.fillStyle(0xd8ffb0, 0.95);
      g.fillCircle(2, mid, 3);
      g.fillStyle(0x5cff28, 0.45);
      g.fillCircle(3, mid, 4);
      for (let x = 0; x < beamPx; x += 1) {
        const t = beamPx <= 1 ? 0 : x / (beamPx - 1);
        const glow = Math.max(1, Math.round(look.beamH * (1 - t * 0.72)));
        const halo = Math.max(1, Math.round((look.beamH - 4) * (1 - t * 0.6)));
        g.fillStyle(0x39ff14, 0.2 + 0.22 * (1 - t));
        g.fillRect(x, Math.floor((look.beamH - glow) / 2), 1, glow);
        g.fillStyle(0x7cff4a, 0.75);
        g.fillRect(x, Math.floor((look.beamH - halo) / 2), 1, halo);
        g.fillStyle(t < 0.14 ? 0xf4ffe8 : 0xc8ff9a, 1);
        g.fillRect(x, mid, 1, 1);
      }
    });
  }

  // Прежнее свечение. 54×22. Болванка его не заменяет: вид выбирает Tank.shellLook.
  private static createShell(scene: Phaser.Scene): void {
    bake(scene, 'shell', SHELL_FRAME.w, SHELL_FRAME.h, (g) => this.renderShell(g));
  }

  static renderShell(g: Phaser.GameObjects.Graphics, paint: ShellPaint = SHELL_PAINT): void {
    g.fillStyle(paint.outer, 0.35); // внешнее красное гало
    g.fillEllipse(27, 11, 54, 22);
    g.fillStyle(paint.mid, 0.8); // оранжевая середина, чуть смещена вправо — туда летит снаряд
    g.fillEllipse(30, 11, 40, 14);
    g.fillStyle(paint.core); // жёлтое ядро
    g.fillEllipse(34, 11, 26, 8);
    g.fillStyle(paint.tip); // белый кончик
    g.fillEllipse(40, 11, 12, 4);
  }

  

  static readonly exhaustAnchor = geometry.exhaustAnchor;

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
