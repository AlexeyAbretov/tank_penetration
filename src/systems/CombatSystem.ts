// Оружие танка и построек, выбор целей, попадания, урон и награды одного боя.

import Phaser from 'phaser';
import type { AbilityId } from '@/abilities/Ability.definitions';
import { ArtilleryStrikeAbility, ArtilleryStrikeAbilityConfig } from '@/abilities/ArtilleryStrikeAbility';
import { BomberAbility } from '@/abilities/BomberAbility';
import { EmpAbility } from '@/abilities/EmpFlashAbility';
import { IonAbility } from '@/abilities/IonAbility';
import { MinesAbility } from '@/abilities/MinesAbility';
import { NuclearAbility } from '@/abilities/NuclearAbility';
import { WallAbility } from '@/abilities/WallAbility';
import { BomberStrike } from '@/entities/BomberStrike';
import { AssaultInfantry } from '@/entities/AssaultInfantry';
import { BarbedWire } from '@/entities/BarbedWire';
import { EnergyWall } from '@/entities/EnergyWall';
import { AirShot } from '@/entities/AirShot';
import { EnemyShot } from '@/entities/EnemyShot';
import { DroneCarrier } from '@/entities/DroneCarrier';
import { Btr } from '@/entities/Btr';
import { FlameTank } from '@/entities/FlameTank';
import { HeavyTank } from '@/entities/HeavyTank';
import { Helicopter } from '@/entities/Helicopter';
import { Infantry } from '@/entities/Infantry';
import { IonCannon } from '@/entities/IonCannon';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines, type PlantedMine, type MineKeepOut } from '@/entities/Mines';
import { PickupTruck } from '@/entities/PickupTruck';
import { RocketBuggy } from '@/entities/RocketBuggy';
import { Rocket } from '@/entities/Rocket';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { StrikeDrone } from '@/entities/StrikeDrone';
import { Tank } from '@/entities/Tank/Tank';
import { GAME } from '@/gameConfig';
import { airBurstAt } from '@/gfx/airBurst';
import { craterReach } from '@/gfx/craters';
import { inPatch, inStream, placeCampfires, syncFlameStream, syncScorchedEarth } from '@/gfx/flame';
import { createShellBlast } from '@/gfx/particles';
import { playBoom } from '@/sounds/BoomSounds';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/WavePurchases';
import type { CombatCallbacks } from '@/types/CombatCallbacks';
import type { CombatSystem as Combat } from '@/types/CombatSystem';
import type { WorldPoint } from '@/types/WorldPoint';
import type { CombatBonuses } from './combat/combatBonuses';
import { BattleAbilities } from './combat/BattleAbilities';
import { BurnSystem } from './combat/BurnSystem';

// pierce — ближайший враг получит урон без взрыва, снаряд полетит дальше.
// passed — кого этот снаряд уже прошил. Повторно его не бьём и осколками того же разрыва не задеваем.
type ShellFlight = {
  pierce: boolean;
  passed: Infantry | null;
};

// Ударный дрон на пути снаряда — такая же цель, как пехота: ближний забирает прошивку или разрыв.
type ShellStrike =
  | { kind: 'unit'; unit: Infantry; dist: number; along: number }
  | { kind: 'drone'; drone: StrikeDrone; dist: number; along: number };

type FlamePoint = { x: number; y: number };

type FlameSweep = {
  elapsed: number;
  from: number;
  to: number;
  // Сколько костров дуги уже поставлено. Следующий встаёт, когда струя доходит до его места.
  placed: number;
  jets: Phaser.GameObjects.Sprite[];
  hit: Set<Infantry>;
};

type FlameMark = {
  point: FlamePoint;
  fire: Phaser.GameObjects.Sprite;
};

type FlamePatch = {
  marks: FlameMark[];
  // Основания дуги. Остаются, когда костры уже сжались и гаснет только земля.
  points: FlamePoint[];
  hit: Set<Infantry>;
  earth: Phaser.GameObjects.Container;
  // Общий остаток всей дуги. Пока струя идёт, поле пустое и костры не стареют.
  left?: number;
};

export class CombatSystem implements Combat {
  private readonly blast: Phaser.GameObjects.Particles.ParticleEmitter;
  protected readonly shells: Phaser.Physics.Arcade.Group;
  private readonly shellFlights = new Map<Phaser.Physics.Arcade.Image, ShellFlight>();
  // Кого отскочивший выстрел уже ранил. Пока он летит сквозь фигуру, удар не повторяется.
  private readonly ricochetStruck = new Map<EnemyShot, Set<Infantry>>();
  private readonly mgShots: Phaser.Physics.Arcade.Group;
  private mgCooldown = 0;
  // Сколько пуль ещё осталось в текущей очереди. 0 — очередь не начата.
  private mgBurstLeft = 0;
  private laserCooldown = 0;
  // Сколько лучей ещё осталось в текущей очереди. 0 — очередь не начата.
  private laserBurstLeft = 0;
  private salvoCooldown = 0;
  private flameCooldownMs = 0;
  private flameAngle = 0;
  private flameSweep?: FlameSweep;
  private flamePatch?: FlamePatch;
  private readonly burns: BurnSystem;
  readonly abilities: BattleAbilities;
  private readonly mines: MinesAbility;
  private readonly nuclear: NuclearAbility;
  private readonly bomber: BomberAbility;
  private readonly wall: EnergyWall;
  // Кого башня держит при автонаведении. Ближний новичок не перебивает, пока этот жив.
  private aimLock: Infantry | null = null;
  // Сцена ставит из прогресса. Куплено и включено — танк стреляет без левой кнопки.
  protected autoFire = false;

  constructor(
    protected readonly scene: Phaser.Scene,
    protected readonly tank: Tank,
    protected readonly infantry: Phaser.Physics.Arcade.Group,
    protected readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly callbacks: CombatCallbacks,
    private readonly effects: BattleEffects,
  ) {
    this.blast = createShellBlast(scene);
    this.shells = scene.physics.add.group();
    this.mgShots = scene.physics.add.group();
    this.wall = new EnergyWall(scene);
    const wallX = BarbedWire.bounds.face + EnergyWall.ahead;
    this.mines = new MinesAbility(
      scene, purchases, bonuses, () => this.mineKeepOut(), (mine) => this.stepsOn(mine),
      (x, y) => this.blastInfantry(x, y, Mines.shop.blastRadius, this.minesDamage()),
    );
    this.nuclear = new NuclearAbility(scene, purchases, bonuses, () => this.detonateNuclear());
    this.bomber = new BomberAbility(
      scene, purchases, bonuses, EnergyWall.outerFace(wallX), () => this.bomberHeight(),
      (x, y) => this.blastInfantry(x, y, BomberStrike.shop.blastRadius, this.bomberDamage()),
    );
    this.abilities = new BattleAbilities(scene.input.keyboard, {
      artillery: new ArtilleryStrikeAbility(
        scene, purchases, bonuses, () => Math.ceil(BarbedWire.bounds.face + craterReach()),
        (x, y) => this.blastInfantry(x, y, ArtilleryStrikeAbilityConfig.blastRadius, this.artilleryDamage()),
      ),
      mines: this.mines,
      nuclear: this.nuclear,
      ion: new IonAbility(scene, purchases, bonuses, effects, {
        wireFace: BarbedWire.bounds.face,
        mark: () => this.ionMark(),
        targets: () => infantry.getChildren() as Infantry[],
        onHit: (unit, angle) => this.hurtIon(unit, angle),
      }),
      wall: new WallAbility(this.wall, purchases, bonuses, wallX, enemyShots, effects),
      bomber: this.bomber,
      emp: new EmpAbility(scene, purchases, bonuses, effects, (ms) => this.pulseEmp(ms)),
    }, (id) => this.acceptAbilityRequest(id));
    this.burns = new BurnSystem(scene);
    // Дебаг-наследник здесь включает рамки хитбоксов. В обычной партии метод пуст.
    this.afterConstruct();
  }

  protected afterConstruct(): void { }

  protected acceptAbilityRequest(_id: AbilityId): boolean {
    return true;
  }

  get flameCooldown(): number {
    return this.flameCooldownMs;
  }

  setFlameCooldown(ms: number): void {
    this.flameCooldownMs = Math.max(0, ms);
  }

  // Правый край завесы. Пока её нет, чужой выстрел летит до танка.
  shieldFace(): number | null {
    return this.wall.face();
  }

  shieldGlint(y: number): void {
    this.wall.glint(y);
  }

  // Живая цель остаётся, даже если к танку подошёл кто-то ближе. Труп и дошедший до базы уже не цель.
  aimPoint(): { x: number; y: number } | null {
    const locked = this.aimLock;
    if (locked && locked.active && !locked.reachedWall) {
      return locked.hitCenter();
    }
    this.aimLock = this.nearestEnemy();
    return this.aimLock ? this.aimLock.hitCenter() : null;
  }

  private nearestEnemy(): Infantry | null {
    let best: Infantry | null = null;
    let bestDistance = Infinity;
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      if (!unit.active || unit.reachedWall) {
        continue;
      }
      const center = unit.hitCenter();
      const dx = center.x - this.tank.x;
      const dy = center.y - this.tank.y;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = unit;
      }
    }
    return best;
  }

  // Сколько миллисекунд гриб ещё будет на поле. Магазин волны ждёт это, чтобы не закрыть взрыв.
  nuclearCloudLeft(): number {
    return this.nuclear.cloudLeft();
  }

  // Сколько миллисекунд вспышка бомбы ещё будет на поле. Магазин волны ждёт это, чтобы не закрыть разрыв.
  bomberBlastLeft(): number {
    return this.bomber.blastLeft();
  }

  clearProjectiles(): void {
    this.abilities.clear();
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      unit.dropHold();
    }
    this.shells.clear(true, true);
    this.shellFlights.clear();
    this.mgShots.clear(true, true);
    this.mgBurstLeft = 0;
    this.stopFlame();
    this.burns.clear();
  }

  setupOverlap(): void {
    this.scene.physics.add.overlap(
      this.shells,
      this.infantry,
      (shellObj, infObj) => {
        const shell = this.asImage(shellObj);
        const unit = this.asInfantry(infObj);
        if (!shell || !unit) {
          return;
        }
        this.deliverShell(shell, unit);
      },
      undefined,
      this,
    );
  }

  // Дебаг глушит пушку с пулемётом, лазер, огнемёт или РСЗО. В обычной партии все стреляют.
  protected weaponLive(kind: 'tank' | 'laser' | 'flame' | 'salvo'): boolean {
    const live = { tank: true, laser: true, flame: true, salvo: true };
    return live[kind];
  }

  shoot(): void {
    if (!this.weaponLive('tank')) {
      return;
    }
    const shot = this.tank.tryFire(this.purchases.fireRateLevel, this.bonuses.speedLevel);
    if (shot) {
      this.fireShell(shot.x, shot.y, shot.angle);
      this.effects.tankShot.play();
    }
  }

  setAutoFire(on: boolean): void {
    this.autoFire = on;
  }

  // ЛКМ и автострельба. Флаг прогресса сцена уже положила в setAutoFire.
  protected handleFireInput(pointer: Phaser.Input.Pointer): void {
    if (this.autoFire || pointer.leftButtonDown()) {
      this.shoot();
    }
  }

  // Место одного живого врага. Пушка проводит через него прямую и дальше эту точку не спрашивает.
  private ionMark(): WorldPoint | null {
    const alive: Infantry[] = [];
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      if (unit.active && !unit.reachedWall) {
        alive.push(unit);
      }
    }
    if (alive.length === 0) {
      return null;
    }
    const unit = alive[Phaser.Math.Between(0, alive.length - 1)];
    return unit ? unit.hitCenter() : null;
  }

  // Купол уже погас. Пехота и техника стоят. Ракеты и ударные дроны рвутся без урона по танку.
  private pulseEmp(ms: number): void {
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      if (!unit.active || unit.reachedWall) {
        continue;
      }
      unit.hold(ms);
    }
    if (this.burstRockets()) {
      this.effects.rocketBurst.play();
    }
    if (this.burstDrones()) {
      playBoom(this.scene);
    }
  }

  // Ударные дроны. Картинка на каждом, разрыв артиллерии один на пачку.
  private burstDrones(): boolean {
    let burst = false;
    for (const obj of [...this.enemyShots.getChildren()]) {
      if (!(obj instanceof StrikeDrone) || !obj.active) {
        continue;
      }
      const x = obj.x;
      const y = obj.y;
      obj.destroy();
      StrikeDrone.burstAt(this.scene, x, y, false);
      burst = true;
    }
    return burst;
  }

  // Ракеты защиты и нападения. Пули и снаряд тяжёлого танка не ракеты: они летят дальше.
  private burstRockets(): boolean {
    let burst = false;
    const salvo = this.purchases.salvo?.burstInFlight() ?? [];
    for (const point of salvo) {
      burst = true;
      airBurstAt(this.scene, point.x, point.y);
    }
    for (const obj of [...this.enemyShots.getChildren()]) {
      if (!(obj instanceof Rocket) || !obj.active) {
        continue;
      }
      const x = obj.x;
      const y = obj.y;
      obj.destroy();
      airBurstAt(this.scene, x, y);
      burst = true;
    }
    return burst;
  }

  // Высота — случайный живой. Пустое поле берёт случайную высоту в той же полосе.
  private bomberHeight(): number {
    const field = BomberStrike.field;
    const living = (this.infantry.getChildren() as Infantry[]).filter((unit) => unit.active && !unit.reachedWall);
    if (living.length === 0) {
      return Phaser.Math.Between(field.minY, field.maxY);
    }
    const unit = living[Phaser.Math.Between(0, living.length - 1)];
    return unit.y;
  }

  // Луч не передаёт центр разрыва: убитый режется пополам, а не разлетается осколками.
  private hurtIon(unit: Infantry, angle: number): void {
    if (unit.reachedWall || !unit.takes('ion')) {
      return;
    }
    if (!unit.hit(this.ionDamage())) {
      return;
    }
    if (this.isVehicle(unit)) {
      this.effects.vehicleExplosion.play();
    } else {
      this.effects.infantryDeath.play();
    }
    unit.sever(angle);
    this.callbacks.onKill(unit.coinReward, unit.scoreReward);
  }

  // Полоса корпуса на всю высоту поля: мина не садится ни на танк, ни выше или ниже него.
  // Проволока добавляется, только когда она уже куплена. Отступ — половина корпуса мины.
  private mineKeepOut(): MineKeepOut[] {
    const pad = Mines.footprint;
    const hull = Tank.hullBox();
    const left = this.tank.x + hull.x;
    const field = Mines.field;
    const zones: MineKeepOut[] = [
      {
        minX: left - pad,
        maxX: left + hull.w + pad,
        minY: field.minY,
        maxY: field.maxY,
      },
    ];
    if (this.purchases.wire) {
      const bounds = BarbedWire.bounds;
      // Центр мины так, чтобы общая чаша не ушла за проволоку.
      zones.push({
        minX: bounds.x - pad,
        maxX: Math.ceil(bounds.face + craterReach()),
        minY: bounds.top - pad,
        maxY: bounds.bottom + pad,
      });
    }
    return zones;
  }

  // Ширина хитбокса, не доля картинки. У пикапа нос далеко впереди якоря:
  // мина под бампером уже на корпусе, пока точка ног ещё в стороне.
  private stepsOn(mine: PlantedMine): boolean {
    const pad = Mines.footprint;
    return (this.infantry.getChildren() as Infantry[]).some((unit) => {
      if (!unit.active || unit.reachedWall) {
        return false;
      }
      const dx = this.hullGapX(unit, mine.x);
      const dy = Math.abs(unit.y - mine.y);
      return dx <= pad && dy <= 22 + pad;
    });
  }

  private blastInfantry(x: number, y: number, radius: number, damage: number): void {
    (this.infantry.getChildren() as Infantry[]).forEach((unit) => {
      if (!unit.active || unit.reachedWall) {
        return;
      }
      if (this.inBlast(unit, x, y, radius)) {
        this.hurtInfantry(unit, damage, false, { x, y });
      }
    });
  }

  // Круг до корпуса, не до одной точки торса. Нос пикапа впереди якоря и иначе выпадает из взрыва.
  private inBlast(unit: Infantry, x: number, y: number, radius: number): boolean {
    const gap = this.hullGapX(unit, x);
    const torso = this.torsoPoint(unit);
    return Math.hypot(gap, unit.y - y) <= radius || Math.hypot(gap, torso.y - y) <= radius;
  }

  // 0 — вертикаль точки уже над силуэтом. Иначе расстояние до ближайшего края хитбокса.
  // Ширину берём из setSize и масштаба спрайта: body.width до первого шага физики ещё без масштаба.
  private hullGapX(unit: Infantry, x: number): number {
    const body = unit.body as Phaser.Physics.Arcade.Body;
    const left = unit.x + unit.scaleX * (body.offset.x - unit.displayOriginX);
    const right = left + body.sourceWidth * Math.abs(unit.scaleX);
    if (x < left) {
      return left - x;
    }
    if (x > right) {
      return x - right;
    }
    return 0;
  }

  captureMines(): { x: number; y: number }[] {
    return this.mines.capture();
  }

  restoreMines(spots: { x: number; y: number }[]): void {
    this.mines.restore(spots);
  }

  pullMines(): void {
    this.mines.pullInside();
  }

  // Холст стал уже. Кто шёл или летел правее нового края, остаётся на той же доле ширины.
  // Иначе после закрытия широкого окна юнит продолжает шаг за экраном.
  pullField(previousWidth: number): void {
    if (previousWidth <= GAME.width) {
      return;
    }
    const edge = GAME.width;
    const scale = edge / previousWidth;
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      unit.followWidth(previousWidth);
    }
    this.scalePastEdge(this.enemyShots, scale, edge);
    this.scalePastEdge(this.shells, scale, edge);
    this.scalePastEdge(this.mgShots, scale, edge);
  }

  // Снаряд за новым краем уборка стирает, хотя на широком поле он ещё был в кадре.
  private scalePastEdge(group: Phaser.Physics.Arcade.Group, scale: number, edge: number): void {
    for (const obj of group.getChildren()) {
      const sprite = obj as Phaser.GameObjects.Sprite;
      if (!sprite.active || sprite.x <= edge) {
        continue;
      }
      const next = sprite.x * scale;
      const dx = sprite.x - next;
      sprite.x = next;
      const body = sprite.body as Phaser.Physics.Arcade.Body | null;
      if (body) {
        body.x -= dx;
        body.updateCenter();
      }
    }
  }

  private detonateNuclear(): void {
    (this.infantry.getChildren() as Infantry[]).forEach((unit) => {
      if (!this.onScreen(unit)) {
        return;
      }
      // Крик на каждого солдата забил бы взрыв. Монеты всё равно начисляются.
      if (!unit.takes('nuclear')) {
        return;
      }
      if (unit.hit(1_000_000)) {
        unit.kill();
        this.callbacks.onKill(unit.coinReward, unit.scoreReward);
      }
    });
    for (const obj of [...this.enemyShots.getChildren()]) {
      if (obj instanceof StrikeDrone && obj.active) {
        obj.destroy();
      }
    }
  }

  // Правее кадра враг ещё не вошёл: взрыв его не берёт. Труп уже не боец.
  private onScreen(unit: Infantry): boolean {
    if (!unit.active || unit.reachedWall) {
      return false;
    }
    const left = unit.x - unit.displayWidth * unit.originX;
    const right = left + unit.displayWidth;
    const top = unit.y - unit.displayHeight * unit.originY;
    const bottom = top + unit.displayHeight;
    return right > 0 && left < GAME.width && bottom > 0 && top < GAME.bannerY;
  }

  tick(delta: number, allowFire = true): void {
    if (allowFire) {
      this.handleFireInput(this.scene.input.activePointer);
    }
    this.resolveShellHits();
    this.cleanupShells();
    this.tickMachineGun(delta);
    this.tickLaser(delta);
    this.tickFlame(delta);
    this.tickSalvo(delta);
    this.resolveMgHits();
    this.cleanupMgShots();
    this.resolveRicochetHits();
    this.snareOnWire(delta);
    this.checkBaseReach();
  }

  detonateShell(shell: Phaser.Physics.Arcade.Image, direct?: Infantry): void {
    if (!shell.active) {
      return;
    }

    const passed = this.shellFlights.get(shell)?.passed ?? null;
    this.shellFlights.delete(shell);
    const x = shell.x;
    const y = shell.y;
    shell.destroy();
    this.playBlast(x, y);
    // Один удар на снаряд. Осколки взрыва второй раз не звенят.
    this.effects.impacts.play();

    if (direct) {
      this.shellHit(direct);
    }

    const blastRadius = this.blastRadius();
    if (blastRadius <= 0) {
      return;
    }

    (this.infantry.getChildren() as Infantry[]).forEach((unit) => {
      if (unit === direct || unit === passed || !unit.active || unit.reachedWall) {
        return;
      }
      const torso = this.torsoPoint(unit);
      if (Phaser.Math.Distance.Between(x, y, torso.x, torso.y) <= blastRadius) {
        this.shellHit(unit);
      }
    });
    this.blastDrones(x, y, blastRadius);
  }

  // Осколки сбивают ударный дрон, чей центр в радиусе. Разрыв снаряда уже звучит.
  private blastDrones(x: number, y: number, radius: number): void {
    for (const obj of [...this.enemyShots.getChildren()]) {
      if (!(obj instanceof StrikeDrone) || !obj.active) {
        continue;
      }
      if (Phaser.Math.Distance.Between(x, y, obj.x, obj.y) > radius) {
        continue;
      }
      this.downDrone(obj, false);
    }
  }

  // Пушка сбивает дрон. Свой разрыв звучит только у прошивки: обычный снаряд уже играет попадание.
  private downDrone(drone: StrikeDrone, sound: boolean): void {
    if (!drone.active) {
      return;
    }
    const x = drone.x;
    const y = drone.y;
    drone.destroy();
    StrikeDrone.burstAt(this.scene, x, y, sound);
  }

  // Урон снаряда и отталкивание из магазинов. Сдвиг до удара: добитый тоже уезжает,
  // и труп, таяние или обломки остаются уже справа. Дошедшего до базы не толкаем.
  private shellHit(unit: Infantry): void {
    if (!unit.active || unit.reachedWall) {
      return;
    }
    const push = this.shellKnockback();
    if (push > 0) {
      unit.knockBack(push);
    }
    this.hurtInfantry(unit, this.shellDamage(), false, undefined, 'shell');
  }

  private resolveShellHits(): void {
    const shells = this.shells.getChildren() as Phaser.Physics.Arcade.Image[];
    const units = this.infantry.getChildren() as Infantry[];

    for (const shell of shells) {
      if (!shell.active) {
        continue;
      }
      const flight = this.shellFlights.get(shell);
      const step = this.mgStep(shell);
      const hit: ShellStrike[] = [];
      for (const unit of units) {
        if (!unit.active || unit.reachedWall) {
          continue;
        }
        if (flight?.passed === unit) {
          continue;
        }
        if (!this.shellHitsUnit(shell, unit)) {
          continue;
        }
        const center = unit.hitCenter();
        const at = this.reachAlong(step, center.x, center.y, unit.shellRadius());
        hit.push({ kind: 'unit', unit, dist: this.hitDistance(shell, unit), along: at ?? 1 });
      }
      for (const obj of this.enemyShots.getChildren()) {
        if (!(obj instanceof StrikeDrone) || !obj.active) {
          continue;
        }
        const along = this.reachAlong(step, obj.x, obj.y, StrikeDrone.reach);
        const dist = Phaser.Math.Distance.Between(shell.x, shell.y, obj.x, obj.y);
        if (along === null && dist > StrikeDrone.reach) {
          continue;
        }
        hit.push({ kind: 'drone', drone: obj, dist, along: along ?? 1 });
      }
      // Без дрона порядок прежний: ближний к снаряду. С дроном раньше тот, кого отрезок полёта задел первым.
      const orderByPath = hit.some((strike) => strike.kind === 'drone');
      hit.sort((a, b) => (orderByPath ? a.along - b.along || a.dist - b.dist : a.dist - b.dist));
      for (const strike of hit) {
        if (!shell.active) {
          break;
        }
        if (strike.kind === 'unit') {
          this.deliverShell(shell, strike.unit);
        } else {
          this.deliverShellDrone(shell, strike.drone);
        }
      }
    }
  }

  // Прошивка тратится на дрона и рвёт его без взрыва снаряда. Обычное касание взрывается на дроне.
  private deliverShellDrone(shell: Phaser.Physics.Arcade.Image, drone: StrikeDrone): void {
    if (!shell.active || !drone.active) {
      return;
    }
    const flight = this.shellFlights.get(shell);
    if (flight?.pierce) {
      flight.pierce = false;
      this.downDrone(drone, true);
      return;
    }
    // Кадр мог пронести снаряд сквозь круг. Разрыв остаётся на дроне, а не в конце шага.
    shell.setPosition(drone.x, drone.y);
    this.downDrone(drone, false);
    this.detonateShell(shell);
  }

  // Прошивка тратит заряд и не рвёт снаряд. Обычное касание взрывается как раньше.
  private deliverShell(shell: Phaser.Physics.Arcade.Image, unit: Infantry): void {
    if (!shell.active || !unit.active || unit.reachedWall) {
      return;
    }
    if (!this.shellHitsUnit(shell, unit)) {
      return;
    }
    const flight = this.shellFlights.get(shell);
    if (flight?.passed === unit) {
      return;
    }
    if (flight?.pierce) {
      flight.pierce = false;
      flight.passed = unit;
      this.hurtInfantry(unit, this.shellDamage(), false, undefined, 'shell');
      return;
    }
    this.detonateShell(shell, unit);
  }

  private cleanupShells(): void {
    this.shells.getChildren().forEach((obj) => {
      const shell = obj as Phaser.Physics.Arcade.Image;
      if (shell.x > GAME.width + 40 || shell.x < 0 || shell.y < 0 || shell.y > GAME.bannerY) {
        this.shellFlights.delete(shell);
        shell.destroy();
      }
    });
  }

  // Очередь вдоль ствола. Между пулями короткая пауза, после последней — перезарядка.
  // Без покупок это 3 с. Магазины укорачивают её до 0,20 с.
  private tickMachineGun(delta: number): void {
    const mg = this.purchases.machineGun;
    if (!mg) {
      return;
    }
    this.mgCooldown = Math.max(0, this.mgCooldown - delta);
    if (this.mgCooldown > 0 || !this.weaponLive('tank')) {
      return;
    }
    if (this.mgBurstLeft <= 0) {
      this.mgBurstLeft = this.bonuses.mgBullets;
    }
    this.mgBurstLeft -= 1;
    const shot = mg.muzzle();
    this.fireMgBullet(shot.x, shot.y, shot.angle);
    mg.dropCasing();
    this.effects.tankMgShot.play();
    this.mgCooldown = this.mgBurstLeft > 0
      ? MachineGun.burstGap
      : MachineGun.fireDelayFor(this.purchases.mgFireRateLevel, this.bonuses.mgSpeedLevel);
  }

  // Очередь лучей. Между лучами короткая пауза, после последнего — перезарядка установки.
  // Магазин очков укорачивает её до 1 с.
  // Каждый луч берёт другую ракету, которая уже летит minFlightMs: предыдущая уже сбита.
  // Пока очередь не начата, пустое небо перезарядку не тратит. Пустой слот уже начатой очереди проходит молча.
  private tickLaser(delta: number): void {
    const laser = this.purchases.laser;
    if (!laser) {
      return;
    }
    this.laserCooldown = Math.max(0, this.laserCooldown - delta);
    if (this.laserCooldown > 0 || !this.weaponLive('laser')) {
      return;
    }
    const target = this.randomAirTarget();
    if (this.laserBurstLeft <= 0) {
      if (!target) {
        return;
      }
      this.laserBurstLeft = this.bonuses.laserShots;
    }
    if (target) {
      this.shootLaser(laser, target);
    }
    this.laserBurstLeft -= 1;
    this.laserCooldown = this.laserBurstLeft > 0 ? LaserDefense.burstGap : this.bonuses.laserIntervalMs;
  }

  private shootLaser(laser: LaserDefense, target: AirShot): void {
    const x = target.x;
    const y = target.y;
    laser.fireAt(x, y);
    this.effects.laserShot.play();
    target.destroy();
    if (target instanceof StrikeDrone) {
      StrikeDrone.burstAt(this.scene, x, y);
      return;
    }
    airBurstAt(this.scene, x, y);
    this.effects.rocketBurst.play();
  }

  // Раз в 10 секунд башня ведёт струю сверху вниз на четверть длины поля.
  // Струя бьёт один раз и поджигает. Костёр поджигает того, кто ещё не горит.
  // Секунда горения снимает долю базового урона. Костры гаснут вместе, сжимаясь к основанию.
  private tickFlame(delta: number): void {
    this.hurtBurns(this.burns.tick(delta));
    const flame = this.purchases.flame;
    if (!flame) {
      this.stopFlame();
      return;
    }
    this.flameCooldownMs = Math.max(0, this.flameCooldownMs - delta);
    if (this.flameSweep) {
      this.advanceSweep(flame, delta);
    } else {
      this.easeAim(flame, delta);
      if (this.flameCooldownMs <= 0 && this.weaponLive('flame')) {
        this.flameCooldownMs = FlameTank.shop.fireIntervalMs;
        this.beginSweep(flame);
      }
    }
    this.tickPatch(delta);
  }

  private beginSweep(flame: FlameTank): void {
    const length = GAME.width * FlameTank.shop.reach;
    const muzzle = flame.muzzle();
    const from = this.aimAt(muzzle.y, length, 16);
    const to = this.aimAt(muzzle.y, length, GAME.bannerY - 8);
    this.clearPatch();
    this.flameSweep = { elapsed: 0, from, to, placed: 0, jets: [], hit: new Set() };
    this.advanceSweep(flame, 0);
  }

  private advanceSweep(flame: FlameTank, delta: number): void {
    const sweep = this.flameSweep;
    if (!sweep) {
      return;
    }
    sweep.elapsed += delta;
    const span = Math.max(1, FlameTank.shop.sweepMs);
    const along = Math.min(1, sweep.elapsed / span);
    this.dropFires(flame, sweep, along);
    const angle = Phaser.Math.Linear(sweep.from, sweep.to, along);
    this.flameAngle = angle;
    flame.setAim(angle);
    const from = flame.muzzle();
    const to = this.flameTip(from, angle);
    const length = GAME.width * FlameTank.shop.reach;
    sweep.jets = syncFlameStream(this.scene, sweep.jets, from, angle, length);
    this.scorchStream(from, to, sweep.hit);
    if (along < 1) {
      return;
    }
    sweep.jets.forEach((jet) => jet.destroy());
    this.flameSweep = undefined;
  }

  // Костёр встаёт на конце струи в момент, когда она доходит до этой точки дуги.
  private dropFires(flame: FlameTank, sweep: FlameSweep, along: number): void {
    const steps = 12;
    while (sweep.placed <= steps && along >= sweep.placed / steps) {
      const angle = Phaser.Math.Linear(sweep.from, sweep.to, sweep.placed / steps);
      flame.setAim(angle);
      const tip = this.flameTip(flame.muzzle(), angle);
      const [fire] = placeCampfires(this.scene, [tip], sweep.placed);
      if (fire) {
        if (!this.flamePatch) {
          this.flamePatch = {
            marks: [],
            points: [],
            hit: new Set(),
            earth: this.scene.add.container(0, 0).setDepth(1),
          };
        }
        this.flamePatch.marks.push({ point: tip, fire });
        this.flamePatch.points.push(tip);
        syncScorchedEarth(this.scene, this.flamePatch.earth, this.flamePatch.points);
      }
      sweep.placed += 1;
    }
  }

  private tickPatch(delta: number): void {
    const patch = this.flamePatch;
    if (!patch) {
      return;
    }
    if (this.flameSweep) {
      this.scorchPatch(patch);
      return;
    }
    const fade = FlameTank.shop.patchFadeMs;
    const earthFade = FlameTank.shop.earthFadeMs;
    if (patch.left === undefined) {
      patch.left = FlameTank.shop.patchMs + fade + earthFade;
    }
    patch.left -= delta;
    if (patch.left <= 0) {
      this.clearPatch();
      return;
    }
    if (patch.left > fade + earthFade) {
      this.scorchPatch(patch);
      return;
    }
    this.applyPatchLook();
  }

  // Сжатие костров и гашение земли по общему остатку. Восстановление из сохранения зовёт то же.
  private applyPatchLook(): void {
    const patch = this.flamePatch;
    if (!patch || patch.left === undefined) {
      return;
    }
    const fade = FlameTank.shop.patchFadeMs;
    const earthFade = FlameTank.shop.earthFadeMs;
    if (patch.left > earthFade) {
      const scale = Math.min(1, (patch.left - earthFade) / fade);
      for (const mark of patch.marks) {
        mark.fire.setScale(scale);
      }
      return;
    }
    for (const mark of patch.marks) {
      mark.fire.destroy();
    }
    patch.marks = [];
    patch.earth.setAlpha(Math.max(0, patch.left) / earthFade);
  }

  // Точки дуги и остаток срока. Пока струя ещё идёт, срок ещё не начат — пишем полный.
  captureFlameWall(): { points: FlamePoint[]; left: number } | null {
    const patch = this.flamePatch;
    if (!patch || patch.points.length === 0) {
      return null;
    }
    const full = FlameTank.shop.patchMs + FlameTank.shop.patchFadeMs + FlameTank.shop.earthFadeMs;
    const left = patch.left ?? full;
    if (left <= 0) {
      return null;
    }
    return {
      points: patch.points.map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) })),
      left: Math.round(left),
    };
  }

  restoreFlameWall(saved: { points: FlamePoint[]; left: number } | null): void {
    this.clearPatch();
    if (!saved || saved.points.length === 0 || saved.left <= 0) {
      return;
    }
    const earth = this.scene.add.container(0, 0).setDepth(1);
    const marks: FlameMark[] = [];
    if (saved.left > FlameTank.shop.earthFadeMs) {
      const fires = placeCampfires(this.scene, saved.points);
      saved.points.forEach((point, index) => {
        const fire = fires[index];
        if (fire) {
          marks.push({ point, fire });
        }
      });
    }
    this.flamePatch = {
      marks,
      points: saved.points.map((point) => ({ x: point.x, y: point.y })),
      hit: new Set(),
      earth,
      left: saved.left,
    };
    syncScorchedEarth(this.scene, earth, this.flamePatch.points);
    this.applyPatchLook();
  }

  private easeAim(flame: FlameTank, delta: number): void {
    const step = (delta / 1000) * 2.4;
    if (this.flameAngle > 0) {
      this.flameAngle = Math.max(0, this.flameAngle - step);
    } else if (this.flameAngle < 0) {
      this.flameAngle = Math.min(0, this.flameAngle + step);
    }
    flame.setAim(this.flameAngle);
  }

  private scorchStream(
    from: { x: number; y: number },
    to: { x: number; y: number },
    hit: Set<Infantry>,
  ): void {
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      if (!this.flameTarget(unit) || hit.has(unit) || !unit.takes('other')) {
        continue;
      }
      const center = unit.hitCenter();
      if (!inStream(center.x, center.y, from, to)) {
        continue;
      }
      hit.add(unit);
      this.hurtInfantry(unit, this.flameHit(FlameTank.shop.streamDamage));
      if (unit.active) {
        this.burns.ignite(unit);
      }
    }
  }

  private scorchPatch(patch: FlamePatch): void {
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      if (!this.flameTarget(unit) || patch.hit.has(unit) || !unit.takes('other')) {
        continue;
      }
      const center = unit.hitCenter();
      if (!inPatch(center.x, center.y, patch.points)) {
        continue;
      }
      patch.hit.add(unit);
      this.hurtInfantry(unit, this.flameHit(FlameTank.shop.patchDamage));
    }
    this.lightFromPatch(patch);
  }

  // Уже горящего костёр не продлевает: новое пламя только у того, кто погас.
  private lightFromPatch(patch: FlamePatch): void {
    for (const unit of this.infantry.getChildren() as Infantry[]) {
      if (!this.flameTarget(unit) || !unit.takes('other') || this.burns.isBurning(unit)) {
        continue;
      }
      const center = unit.hitCenter();
      if (!inPatch(center.x, center.y, patch.points)) {
        continue;
      }
      this.burns.ignite(unit);
    }
  }

  // Струя и пятно. База у них одна, сверху уровень партии и магазин очков.
  private flameHit(base: number): number {
    return base + this.purchases.flameDamageLevel + this.bonuses.flameDamage;
  }

  // Доля базы струи, вверх до целого. Покупки урона струи и пятна сюда не входят.
  private burnDamage(): number {
    return Math.ceil(FlameTank.shop.streamDamage * FlameTank.shop.burnShare);
  }

  private hurtBurns(units: readonly Infantry[]): void {
    const damage = this.burnDamage();
    for (const unit of units) {
      if (!this.flameTarget(unit) || !unit.takes('other')) {
        continue;
      }
      this.hurtInfantry(unit, damage);
    }
  }

  private flameTarget(unit: Infantry): boolean {
    return unit.active && !unit.reachedWall;
  }

  private flameTip(from: { x: number; y: number }, angle: number): { x: number; y: number } {
    const length = GAME.width * FlameTank.shop.reach;
    return {
      x: from.x + Math.cos(angle) * length,
      y: from.y + Math.sin(angle) * length,
    };
  }

  private aimAt(muzzleY: number, length: number, y: number): number {
    const dy = Phaser.Math.Clamp(y - muzzleY, -length, length);
    const angle = Math.asin(dy / Math.max(length, 1));
    return Phaser.Math.Clamp(angle, -FlameTank.aimLimit, FlameTank.aimLimit);
  }

  private clearPatch(): void {
    this.flamePatch?.marks.forEach((mark) => mark.fire.destroy());
    this.flamePatch?.earth.destroy();
    this.flamePatch = undefined;
  }

  private stopFlame(): void {
    this.flameSweep?.jets.forEach((jet) => jet.destroy());
    this.flameSweep = undefined;
    this.clearPatch();
    this.flameAngle = 0;
    this.purchases.flame?.setAim(0);
  }

  // Раз в fireIntervalMs три ракеты в случайные точки. Сейчас это 5 с. Дуга и огонь в шахтах — у установки.
  private tickSalvo(delta: number): void {
    const salvo = this.purchases.salvo;
    if (!salvo) {
      return;
    }
    this.salvoCooldown = Math.max(0, this.salvoCooldown - delta);
    if (this.salvoCooldown > 0 || !this.weaponLive('salvo')) {
      return;
    }
    salvo.fire(RocketSalvo.impacts(this.bonuses.salvoRockets), (x, y) => this.detonateSalvo(x, y));
    this.salvoCooldown = RocketSalvo.shop.fireIntervalMs;
  }

  // Тот же разрыв, что у артиллерии: кадры, воронка, звук и тряска камеры.
  private detonateSalvo(x: number, y: number): void {
    ArtilleryStrikeAbility.effects.boom(this.scene, x, y);
    this.blastInfantry(x, y, RocketSalvo.shop.blastRadius, this.salvoDamage());
  }

  // Ракета или ударный дрон, которые уже летят minFlightMs.
  private randomAirTarget(): AirShot | null {
    const flying: AirShot[] = [];
    for (const obj of this.enemyShots.getChildren()) {
      if (obj instanceof AirShot && obj.active && obj.flownMs() >= LaserDefense.shop.minFlightMs) {
        flying.push(obj);
      }
    }
    if (flying.length === 0) {
      return null;
    }
    return flying[Phaser.Math.Between(0, flying.length - 1)];
  }

  private fireMgBullet(x: number, y: number, angle: number): void {
    const bullet = this.scene.physics.add.image(x, y, MachineGun.textureKey);
    this.mgShots.add(bullet);
    bullet.setDepth(14);
    bullet.setBlendMode(Phaser.BlendModes.ADD);
    bullet.setRotation(angle);
    const speed = MachineGun.bulletSpeedFor(this.purchases.mgFlightLevel, this.bonuses.mgFlightLevel);
    bullet.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setCircle(6);
  }

  private resolveMgHits(): void {
    const bullets = this.mgShots.getChildren() as Phaser.Physics.Arcade.Image[];
    const units = this.infantry.getChildren() as Infantry[];
    for (const bullet of bullets) {
      if (!bullet.active) {
        continue;
      }
      // Картинка ещё в начале шага: тело физика уже сдвинула, и за длинный кадр шагов несколько.
      // Точка на спрайте такой отрезок не видит, и пуля проходит солдата между проверками.
      const step = this.mgStep(bullet);
      let struck: Infantry | null = null;
      let along = Infinity;
      for (const unit of units) {
        if (!unit.active || unit.reachedWall) {
          continue;
        }
        const center = unit.hitCenter();
        const at = this.reachAlong(step, center.x, center.y, unit.mgReach());
        if (at === null || at >= along) {
          continue;
        }
        // Ближний по полёту забирает пулю. Дальний на том же отрезке уже не считается.
        along = at;
        struck = unit;
      }
      let drone: StrikeDrone | null = null;
      let droneAlong = Infinity;
      for (const obj of this.enemyShots.getChildren()) {
        if (!(obj instanceof StrikeDrone) || !obj.active) {
          continue;
        }
        const at = this.reachAlong(step, obj.x, obj.y, StrikeDrone.reach);
        if (at === null || at >= droneAlong) {
          continue;
        }
        droneAlong = at;
        drone = obj;
      }
      if (!struck && !drone) {
        continue;
      }
      bullet.destroy();
      if (drone && (struck === null || droneAlong <= along)) {
        StrikeDrone.burstAt(this.scene, drone.x, drone.y);
        drone.destroy();
        continue;
      }
      // Пуля долетела до круга попадания.
      this.effects.impacts.play();
      this.hurtInfantry(struck as Infantry, this.mgDamage(), false, undefined, 'mg');
    }
  }

  // Куда пуля доедет к отрисовке этого кадра. На кадре выстрела отрезок ещё точка у дула.
  private mgStep(bullet: Phaser.Physics.Arcade.Image): { x0: number; y0: number; x1: number; y1: number } {
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    const dx = body.position.x - body.prevFrame.x;
    const dy = body.position.y - body.prevFrame.y;
    return { x0: bullet.x, y0: bullet.y, x1: bullet.x + dx, y1: bullet.y + dy };
  }

  // Доля пути от 0 до 1, где отрезок ближе всего к центру круга. null — круг не задет.
  private reachAlong(
    step: { x0: number; y0: number; x1: number; y1: number },
    cx: number,
    cy: number,
    radius: number,
  ): number | null {
    const abx = step.x1 - step.x0;
    const aby = step.y1 - step.y0;
    const acx = cx - step.x0;
    const acy = cy - step.y0;
    const lenSq = abx * abx + aby * aby;
    const t = lenSq === 0 ? 0 : Phaser.Math.Clamp((acx * abx + acy * aby) / lenSq, 0, 1);
    const dx = cx - (step.x0 + abx * t);
    const dy = cy - (step.y0 + aby * t);
    if (dx * dx + dy * dy > radius * radius) {
      return null;
    }
    return t;
  }

  // Отскочивший патрон и ракета ранят каждого на пути своим уроном и летят дальше.
  // Стрелявший ничем не выделен: круг попадания тот же, что у пули пулемёта.
  private resolveRicochetHits(): void {
    const units = [...this.infantry.getChildren()] as Infantry[];
    const live = new Set<EnemyShot>();
    for (const obj of [...this.enemyShots.getChildren()]) {
      const shot = obj as EnemyShot;
      if (!shot.active || !shot.hasBounced()) {
        continue;
      }
      live.add(shot);
      const step = this.mgStep(shot);
      let struck = this.ricochetStruck.get(shot);
      if (!struck) {
        struck = new Set();
        this.ricochetStruck.set(shot, struck);
      }
      const rocket = shot instanceof Rocket;
      for (const unit of units) {
        if (!unit.active || unit.reachedWall || struck.has(unit)) {
          continue;
        }
        const center = unit.hitCenter();
        if (this.reachAlong(step, center.x, center.y, unit.shellRadius()) === null) {
          continue;
        }
        struck.add(unit);
        if (rocket) {
          Rocket.burstAt(this.scene, center.x, center.y);
          this.effects.rocketSounds.playHit();
        } else {
          this.effects.impacts.play();
        }
        this.hurtInfantry(unit, shot.damage);
      }
    }
    for (const shot of this.ricochetStruck.keys()) {
      if (!live.has(shot)) {
        this.ricochetStruck.delete(shot);
      }
    }
  }

  private cleanupMgShots(): void {
    this.mgShots.getChildren().forEach((obj) => {
      const bullet = obj as Phaser.Physics.Arcade.Image;
      if (bullet.x > GAME.width + 40 || bullet.x < 0 || bullet.y < 0 || bullet.y > GAME.bannerY) {
        bullet.destroy();
      }
    });
  }

  private snareOnWire(delta: number): void {
    const wire = this.purchases.wire;
    if (!wire) {
      return;
    }
    (this.infantry.getChildren() as Infantry[]).forEach((unit) => {
      if (!wire.blocks(unit)) {
        return;
      }
      if (unit.snare(BarbedWire.bounds.face, delta, BarbedWire.shop.hurtIntervalMs)) {
        this.hurtInfantry(unit, this.wireDamage(), true);
      }
    });
  }

  private checkBaseReach(): void {
    this.infantry.getChildren().forEach((obj) => {
      const unit = obj as Infantry;
      if (!unit.active || unit.reachedWall || !unit.reachesBase) {
        return;
      }
      if (this.meetsTank(unit) || unit.x <= Infantry.baseReachX) {
        this.hitBase(unit);
      }
    });
  }

  // Нос спрайта смотрит к танку. Взрыв в момент, когда он входит в хитбокс,
  // а не когда центр солдата доходит до середины корпуса.
  private meetsTank(unit: Infantry): boolean {
    const nose = unit.x - unit.displayWidth * unit.originX;
    const top = unit.y - unit.displayHeight * unit.originY;
    const chest = unit.y - unit.displayHeight * 0.45;
    return (
      this.tank.containsPoint(nose, top) ||
      this.tank.containsPoint(nose, chest) ||
      this.tank.containsPoint(nose, unit.y)
    );
  }

  private shellHitsUnit(shell: Phaser.Physics.Arcade.Image, unit: Infantry): boolean {
    const center = unit.hitCenter();
    return Phaser.Math.Distance.Between(shell.x, shell.y, center.x, center.y) <= unit.shellRadius();
  }

  private torsoPoint(unit: Infantry): { x: number; y: number } {
    return {
      x: unit.x,
      y: unit.y - unit.displayHeight * 0.42,
    };
  }

  // Пикап, багги, вертолёт, тяжёлый танк, дрономатка и БТР делят один клип гибели. Пехота кричит отдельно.
  private isVehicle(unit: Infantry): boolean {
    return (
      unit instanceof PickupTruck ||
      unit instanceof RocketBuggy ||
      unit instanceof Helicopter ||
      unit instanceof HeavyTank ||
      unit instanceof DroneCarrier ||
      unit instanceof Btr
    );
  }

  // blastAt — центр мины, артиллерии или залпа. Пуля, огонь и проволока точку не передают:
  // от них солдат ложится целиком.
  private hurtInfantry(
    unit: Infantry,
    damage = this.shellDamage(),
    wire = false,
    blastAt?: WorldPoint,
    strike: 'shell' | 'mg' | 'ion' | 'nuclear' | 'other' = 'other',
  ): void {
    if (unit.reachedWall || !unit.takes(strike)) {
      return;
    }
    if (unit.hit(damage, wire)) {
      // Пикап — техника: свой взрыв, не крик пехоты.
      // Дошедший до базы сюда не попадает: его убивает hitBase.
      if (this.isVehicle(unit)) {
        this.effects.vehicleExplosion.play();
      } else {
        this.effects.infantryDeath.play();
      }
      unit.kill(blastAt);
      this.callbacks.onKill(unit.coinReward, unit.scoreReward);
    }
  }

  private hitBase(unit: Infantry): void {
    if (!unit.reachesBase) {
      return;
    }
    if (unit instanceof AssaultInfantry) {
      this.effects.assaultExplosion.play();
    }
    unit.kill();
    // Завеса забирает удар целиком: солдат всё равно сгорает о броню, здоровье базы стоит.
    if (this.wall.up()) {
      return;
    }
    this.callbacks.onBaseHit(unit.touchDamage());
  }

  private shellDamage(): number {
    return Infantry.shellDamage + this.purchases.damageLevel + this.bonuses.damage;
  }

  private mgDamage(): number {
    return MachineGun.shop.damage + this.purchases.mgDamageLevel + this.bonuses.mgDamage;
  }

  // База ракеты плюс покупки партии и постоянный урон из магазина очков.
  private salvoDamage(): number {
    return RocketSalvo.shop.damage + this.purchases.salvoDamageLevel + this.bonuses.salvoDamage;
  }

  private artilleryDamage(): number {
    return ArtilleryStrikeAbilityConfig.shop.damage + this.purchases.artilleryDamageLevel + this.bonuses.artilleryDamage;
  }

  private minesDamage(): number {
    return Mines.shop.damage + this.purchases.minesDamageLevel + this.bonuses.minesDamage;
  }

  private ionDamage(): number {
    return IonCannon.shop.damage + this.purchases.ionDamageLevel + this.bonuses.ionDamage;
  }

  private bomberDamage(): number {
    return BomberStrike.shop.damage + this.purchases.bomberDamageLevel + this.bonuses.bomberDamage;
  }

  // База проволоки плюс покупки партии и постоянный урон из магазина очков.
  private wireDamage(): number {
    return BarbedWire.shop.damage + this.purchases.wireDamageLevel + this.bonuses.wireDamage;
  }

  protected blastRadius(): number {
    return Tank.blastRadiusFor(this.purchases.blastLevel + this.bonuses.blast);
  }

  private shellKnockback(): number {
    return Tank.knockbackPxFor(this.purchases.knockbackLevel, this.bonuses.knockback);
  }

  // Шанс берётся один раз, в момент выстрела. Прошитый враг заряд тратит.
  private rollPierce(): boolean {
    const chance = Tank.pierceChanceFor(this.purchases.pierceLevel, this.bonuses.pierce);
    if (chance <= 0) {
      return false;
    }
    return Math.random() * 100 < chance;
  }

  // Дебаг читает это, чтобы подписать снаряд. На попадание подпись не влияет.
  protected shellPierces(shell: Phaser.Physics.Arcade.Image): boolean {
    return this.shellFlights.get(shell)?.pierce === true;
  }

  private hitDistance(shell: Phaser.Physics.Arcade.Image, unit: Infantry): number {
    const center = unit.hitCenter();
    return Phaser.Math.Distance.Between(shell.x, shell.y, center.x, center.y);
  }

  private playBlast(x: number, y: number): void {
    const radius = this.blastRadius();
    this.blast.emitParticleAt(x, y, radius > 0 ? 16 : 8);
    const flash = this.scene.add.image(x, y, 'muzzle').setDepth(16).setBlendMode(Phaser.BlendModes.ADD);
    flash.setScale(radius > 0 ? 1 : 0.55);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scale: radius > 0 ? 2.2 : 1.1,
      duration: radius > 0 ? 160 : 90,
      onComplete: () => flash.destroy(),
    });
  }

  private fireShell(x: number, y: number, angle: number): void {
    const shell = this.scene.physics.add.image(x, y, 'shell');
    this.shells.add(shell);
    this.shellFlights.set(shell, { pierce: this.rollPierce(), passed: null });
    shell.setDepth(15);
    shell.setBlendMode(Phaser.BlendModes.ADD);
    shell.setRotation(angle);
    const speed = Tank.shellSpeedFor(this.purchases.flightLevel, this.bonuses.flightLevel);
    shell.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    const body = shell.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setCircle(18);

    const flash = this.scene.add.image(x, y, 'muzzle').setDepth(26).setBlendMode(Phaser.BlendModes.ADD);
    flash.setRotation(angle);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scale: Tank.muzzleFlash.scale,
      duration: Tank.muzzleFlash.ms,
      onComplete: () => flash.destroy(),
    });
  }

  private asImage(
    obj:
      | Phaser.Types.Physics.Arcade.GameObjectWithBody
      | Phaser.Physics.Arcade.Body
      | Phaser.Physics.Arcade.StaticBody
      | Phaser.Tilemaps.Tile,
  ): Phaser.Physics.Arcade.Image | null {
    const go = 'gameObject' in obj && obj.gameObject ? obj.gameObject : obj;
    if (!(go instanceof Phaser.Physics.Arcade.Image) || !go.active) {
      return null;
    }
    return go;
  }

  private asInfantry(
    obj:
      | Phaser.Types.Physics.Arcade.GameObjectWithBody
      | Phaser.Physics.Arcade.Body
      | Phaser.Physics.Arcade.StaticBody
      | Phaser.Tilemaps.Tile,
  ): Infantry | null {
    const go = 'gameObject' in obj && obj.gameObject ? obj.gameObject : obj;
    if (!(go instanceof Infantry) || !go.active || go.reachedWall) {
      return null;
    }
    return go;
  }
}
