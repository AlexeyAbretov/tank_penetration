// Оружие танка и построек, выбор целей, попадания, урон и награды одного боя.

import Phaser from 'phaser';
import type { AbilityId } from '@/abilities/abilityIds';
import { ArtilleryAbility } from '@/abilities/artillery/ArtilleryAbility';
import { artilleryRules } from '@/abilities/artillery/artilleryRules';
import { BomberAbility } from '@/abilities/bomber/BomberAbility';
import { EmpAbility } from '@/abilities/emp/EmpAbility';
import { PushAbility } from '@/abilities/push/PushAbility';
import { NapalmAbility } from '@/abilities/napalm/NapalmAbility';
import { IonAbility } from '@/abilities/ion/IonAbility';
import { MinesAbility } from '@/abilities/mines/MinesAbility';
import { NuclearAbility } from '@/abilities/nuclear/NuclearAbility';
import { WallAbility } from '@/abilities/wall/WallAbility';
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { BarbedWire } from '@/entities/BarbedWire';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { FlameTank } from '@/entities/FlameTank';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines, type PlantedMine, type MineKeepOut } from '@/abilities/mines/Mines';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { AssaultInfantry } from '@/entities/enemies/AssaultInfantry';
import { Btr } from '@/entities/enemies/Btr';
import { EnemyUnit, type Strike } from '@/entities/enemies/EnemyUnit';
import { HeavyTank } from '@/entities/enemies/HeavyTank';
import { PickupTruck } from '@/entities/enemies/pickup/PickupTruck';
import { FlyingEnemy } from '@/entities/enemies/FlyingEnemy';
import { AirShot } from '@/entities/projectiles/AirShot';
import { EnemyShot } from '@/entities/projectiles/EnemyShot';
import { Rocket } from '@/entities/projectiles/Rocket';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import { Tank } from '@/entities/tank/Tank';
import { GAME } from '@/gameConfig';
import { airBurstAt } from '@/gfx/airBurst';
import { craterHalfHeight, craterReach } from '@/gfx/craters';
import { inPatch, inStream, patchHitsRect, PATCH_REACH, placeCampfires, streamHitsRect, syncFlameStream, syncScorchedEarth } from '@/gfx/flame';
import { createShellBlast } from '@/gfx/particles';
import {
  createBloodSpray,
  createPierceSparks,
  emitBloodSpray,
  emitPierceSparks,
} from '@/gfx/pierceExit';
import { playBoom } from '@/sounds/BoomSounds';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { SpecializationBuild } from '@/specializations/specializationBuild';
import {
  CASSETTE_FLIGHT_MAX_PX,
  CASSETTE_FLIGHT_MIN_PX,
  DOUBLE_SHOT_GAP_MS,
  cassetteFanAngles,
  incendiaryPatchRadius,
  incendiaryTickDamage,
  rankStats,
  roundDamage,
} from '@/specializations/specializationRules';
import {
  fragmentHitRaw,
  pierceLeftForShot,
  rollChance,
  shellHitRaw,
  shotBlastRadius,
  shotReloadMs,
  shotShellDamage,
  specializationShot,
  spreadOffset,
  takeShellDamage,
  type SpecializationShot,
} from '@/specializations/specializationShot';
import type { WorldPoint } from '@/types/WorldPoint';
import type { CombatCallbacks } from './CombatCallbacks';
import type { CombatPort } from './CombatPort';
import type { CombatBonuses } from './combatBonuses';
import { BattleAbilities } from './BattleAbilities';
import { BurnSystem } from './BurnSystem';
import { IncendiaryPatches } from './IncendiaryPatches';
import { rectAlong, resolveShellHits, shellExit, type ShellHitbox } from './resolveShellHits';

// pierceLeft — сколько целей на пути ещё получат урон без взрыва, снаряд полетит дальше.
// passed — кого этот снаряд уже прошил. Повторно его не бьём и осколками того же разрыва не задеваем.
// piercedAny — была хотя бы одна прошивка: бронебойный тогда рвётся у края, если дальше никого нет.
// crit — один бросок на весь полёт: пробитие, прямое попадание и осколки.
// fire — один бросок зажигательного на весь полёт: пятно и поджог воздуха.
type ShellFlight = {
  pierceLeft: number;
  passed: EnemyUnit[];
  piercedAny: boolean;
  crit: boolean;
  fire: boolean;
};

// Осколок кассеты проходит первую цель, летит свой короткий путь за ней, рвётся своим радиусом и больше не распадается.
type CassetteShard = {
  sprite: Phaser.GameObjects.Image;
  angle: number;
  leftPx: number;
  speed: number;
  radius: number;
  crit: boolean;
  ignore: EnemyUnit | null;
};

type FlamePoint = { x: number; y: number };

type FlameSweep = {
  elapsed: number;
  from: number;
  to: number;
  // Сколько костров дуги уже поставлено. Следующий встаёт, когда струя доходит до его места.
  placed: number;
  jets: Phaser.GameObjects.Sprite[];
  hit: Set<EnemyUnit>;
};

type FlameMark = {
  point: FlamePoint;
  fire: Phaser.GameObjects.Sprite;
};

type FlamePatch = {
  marks: FlameMark[];
  // Основания дуги. Остаются, когда костры уже сжались и гаснет только земля.
  points: FlamePoint[];
  hit: Set<EnemyUnit>;
  earth: Phaser.GameObjects.Container;
  // Общий остаток всей дуги. Пока струя идёт, поле пустое и костры не стареют.
  left?: number;
};

export class CombatSystem implements CombatPort {
  private readonly blast: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly bloodSpray: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly pierceSparks: Phaser.GameObjects.Particles.ParticleEmitter;
  protected readonly shells: Phaser.Physics.Arcade.Group;
  private readonly shellFlights = new Map<Phaser.Physics.Arcade.Image, ShellFlight>();
  // Второй снаряд ждёт 0,08 с после первого. Магазин это ожидание снимает.
  private pendingSecondShotMs = 0;
  private readonly cassetteShards: CassetteShard[] = [];
  // Кого отскочивший выстрел уже ранил. Пока он летит сквозь фигуру, удар не повторяется.
  private readonly ricochetStruck = new Map<EnemyShot, Set<EnemyUnit>>();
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
  private readonly incendiaryPatches: IncendiaryPatches;
  readonly abilities: BattleAbilities;
  private readonly mines: MinesAbility;
  private readonly nuclear: NuclearAbility;
  private readonly bomber: BomberAbility;
  private readonly wall: EnergyWall;
  // Кого башня держит при автонаведении. Ближний новичок не перебивает, пока этот жив.
  private aimLock: EnemyUnit | null = null;
  // Дробный остаток урона снаряда. Прямое попадание фугаса копится отдельно от осколков и прошивки.
  private shellRemainder = 0;
  private directRemainder = 0;

  constructor(
    protected readonly scene: Phaser.Scene,
    protected readonly tank: Tank,
    protected readonly enemies: Phaser.Physics.Arcade.Group,
    protected readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly callbacks: CombatCallbacks,
    private readonly effects: BattleEffects,
    private readonly specializations?: SpecializationBuild,
  ) {
    this.blast = createShellBlast(scene);
    this.bloodSpray = createBloodSpray(scene);
    this.pierceSparks = createPierceSparks(scene);
    this.shells = scene.physics.add.group();
    this.mgShots = scene.physics.add.group();
    this.wall = new EnergyWall(scene);
    const wallX = BarbedWire.bounds.face + EnergyWall.ahead;
    this.mines = new MinesAbility(
      scene, purchases, bonuses, () => this.mineKeepOut(), (mine) => this.stepsOn(mine),
      (x, y) => this.blastEnemies(x, y, Mines.shop.blastRadius, this.minesDamage()),
    );
    this.nuclear = new NuclearAbility(
      scene, purchases, bonuses, () => this.detonateNuclear(), () => this.shouldDropNuclear(),
    );
    this.bomber = new BomberAbility(
      scene, purchases, bonuses, EnergyWall.outerFace(wallX), (automatic) => this.bomberHeight(automatic),
      (x, y) => this.blastEnemies(x, y, BomberStrike.shop.blastRadius, this.bomberDamage()),
      () => this.shouldFlyBomber(),
    );
    // ЭМИ проверяется первым. Уже начатый эффект блокирует только автопуск второго.
    const emp: EmpAbility = new EmpAbility(
      scene, purchases, bonuses, effects, (ms) => this.pulseEmp(ms),
      () => !push.sweeping && this.shouldPulseEmp(),
    );
    const push: PushAbility = new PushAbility(
      scene, purchases, bonuses,
      (automatic) => {
        if (automatic && (this.nuclear.falling || emp.flashing)) return [];
        return (enemies.getChildren() as EnemyUnit[]).filter(unit => this.onScreen(unit) && unit.hp > 0);
      },
      () => effects.forceField.play(),
    );
    this.abilities = new BattleAbilities(scene.input.keyboard, {
      artillery: new ArtilleryAbility(
        scene, purchases, bonuses, () => Math.ceil(BarbedWire.bounds.face + craterReach()),
        (x, y) => this.blastEnemies(x, y, artilleryRules.blastRadius, this.artilleryDamage()),
        () => this.shouldFireArtillery(),
      ),
      mines: this.mines,
      nuclear: this.nuclear,
      ion: new IonAbility(scene, purchases, bonuses, effects, {
        wireFace: BarbedWire.bounds.face,
        mark: (automatic) => this.ionMark(automatic),
        targets: () => enemies.getChildren() as EnemyUnit[],
        onHit: (unit, angle) => this.hurtIon(unit, angle),
      }, () => this.shouldFireIon()),
      wall: new WallAbility(this.wall, purchases, bonuses, wallX, enemyShots, effects),
      bomber: this.bomber,
      emp,
      push,
      napalm: new NapalmAbility(
        scene, purchases, bonuses, () => enemies.getChildren() as EnemyUnit[],
        unit => this.flameTarget(unit) && unit.hp > 0 && unit.takes('other'),
        (unit, left, right) => this.hullOverlapsStrip(unit, left, right),
        (unit, damage) => this.hurtEnemy(unit, damage),
        (center, width) => this.callbacks.onFieldImpact?.({ kind: 'napalm', center, width }),
      ),
    }, () => this.purchases.ownedAbilities(), (id) => this.acceptAbilityRequest(id));
    this.burns = new BurnSystem(scene);
    this.incendiaryPatches = new IncendiaryPatches(scene);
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
    if (locked && locked.active && !locked.outOfCombat) {
      return locked.hitCenter();
    }
    this.aimLock = this.nearestEnemy();
    return this.aimLock ? this.aimLock.hitCenter() : null;
  }

  private nearestEnemy(): EnemyUnit | null {
    let best: EnemyUnit | null = null;
    let bestDistance = Infinity;
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!unit.active || unit.outOfCombat) {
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
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      unit.dropHold();
    }
    this.shells.clear(true, true);
    this.shellFlights.clear();
    this.dropPendingShot();
    this.clearCassetteShards();
    this.mgShots.clear(true, true);
    this.mgBurstLeft = 0;
    this.stopFlame();
    this.burns.clear();
    this.incendiaryPatches?.clear();
  }

  wreckGear(): void {
    this.purchases.salvo?.wreck();
    this.purchases.flame?.wreck();
    this.purchases.laser?.wreck();
    this.purchases.machineGun?.wreck();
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
    const delay = shotReloadMs(
      Tank.fireDelayFor(this.purchases.fireRateLevel, this.bonuses.speedLevel),
      this.ownedSpecializations(),
    );
    const shot = this.tank.tryFire(this.purchases.fireRateLevel, this.bonuses.speedLevel, delay);
    if (shot) {
      this.fireShell(shot.x, shot.y, shot.angle);
      this.effects.tankShot.play();
      this.callbacks.onTankShot?.();
      this.queueSecondShot();
    }
  }

  protected handleFireInput(pointer: Phaser.Input.Pointer, autoFire: boolean): void {
    if (autoFire || pointer.leftButtonDown()) {
      this.shoot();
    }
  }

  // Место одного живого врага. Пушка проводит через него прямую и дальше эту точку не спрашивает.
  // Автолуч берёт врага, через которого прямая накроет больше живых.
  private ionMark(automatic = false): WorldPoint | null {
    const alive: EnemyUnit[] = [];
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (unit.active && !unit.outOfCombat) {
        alive.push(unit);
      }
    }
    if (alive.length === 0) {
      return null;
    }
    if (!automatic) {
      const unit = alive[Phaser.Math.Between(0, alive.length - 1)];
      return unit ? unit.hitCenter() : null;
    }
    const visible = alive.filter((unit) => this.onScreen(unit) && unit.hp > 0);
    const pool = visible.length > 0 ? visible : alive;
    let best = pool[0];
    let bestHits = -1;
    for (const candidate of pool) {
      const hits = this.ionCoverCount(candidate, pool);
      if (hits > bestHits) {
        best = candidate;
        bestHits = hits;
      }
    }
    return best ? best.hitCenter() : null;
  }

  private ionCoverCount(through: EnemyUnit, alive: EnemyUnit[]): number {
    const course = IonCannon.course(
      this.purchases.wireOwned ? BarbedWire.bounds.face : 0,
      through.hitCenter(),
      this.bonuses.ionWidthLevel,
      Math.ceil(craterReach()),
      Math.ceil(craterHalfHeight()),
    );
    let hits = 0;
    for (const unit of alive) {
      if (IonCannon.covers(unit.hitCenter(), course.from, course.to, this.ionReach(unit))) {
        hits++;
      }
    }
    return hits;
  }

  private ionReach(unit: EnemyUnit): number {
    const sole = IonCannon.reach(this.bonuses.ionWidthLevel);
    const body = unit.ionSole();
    return body === null ? sole : Math.max(sole, body);
  }

  private shouldDropNuclear(): boolean {
    const critical = this.callbacks.baseHealthRatio() < 0.3;
    let count = 0;
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!this.onScreen(unit) || unit.hp <= 0) continue;
      count++;
      if (count >= 20 || (critical && (count >= 5 || unit.bossPhase !== undefined))) return true;
    }
    return false;
  }

  private shouldPulseEmp(): boolean {
    // В порядке ABILITY_IDS бомба уже могла стартовать в этом кадре.
    // После удара считаем уцелевших заново, даже если облако ещё видно.
    if (this.nuclear.falling) return false;
    let count = 0;
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!this.onScreen(unit) || unit.hp <= 0) continue;
      count++;
      if (count >= 10 || unit.bossPhase === 'attack') return true;
    }
    let flying = 0;
    for (const shot of this.enemyShots.getChildren()) {
      if (!(shot instanceof AirShot) || !shot.active || shot.hasBounced()) continue;
      flying++;
      if (flying >= 3) return true;
    }
    return false;
  }

  // Купол уже погас. Пехота и техника стоят. Ракеты и ударные дроны рвутся без урона по танку.
  private pulseEmp(ms: number): void {
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!unit.active || unit.outOfCombat) {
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
  // Автопролёт берёт высоту самой плотной наземной линии. Воздух бомбы не берут.
  private bomberHeight(automatic = false): number {
    const field = BomberStrike.field;
    const living = automatic
      ? this.livingOnScreen().filter((unit) => unit.takes('other'))
      : (this.enemies.getChildren() as EnemyUnit[]).filter((unit) => unit.active && !unit.outOfCombat);
    if (living.length === 0) {
      return Phaser.Math.Between(field.minY, field.maxY);
    }
    if (!automatic) {
      const unit = living[Phaser.Math.Between(0, living.length - 1)];
      return unit.y;
    }
    let best = living[0];
    let bestHits = -1;
    for (const candidate of living) {
      let hits = 0;
      for (const unit of living) {
        if (Math.abs(unit.y - candidate.y) <= BomberStrike.shop.blastRadius) {
          hits++;
        }
      }
      if (hits > bestHits) {
        best = candidate;
        bestHits = hits;
      }
    }
    return best.y;
  }

  // Пока бомба падает, автозалп, автолуч и автопролёт ждут: иначе удар уйдёт в поле, которое взрыв сейчас очистит.
  private holdStrikeAuto(): boolean {
    return this.nuclear.falling;
  }

  private livingOnScreen(): EnemyUnit[] {
    return (this.enemies.getChildren() as EnemyUnit[]).filter((unit) => this.onScreen(unit) && unit.hp > 0);
  }

  private inArtilleryBand(unit: EnemyUnit): boolean {
    const minX = Math.ceil(BarbedWire.bounds.face + craterReach());
    return unit.x >= minX && unit.x <= ArtilleryAbility.field.maxX
      && unit.y >= ArtilleryAbility.field.minY && unit.y <= ArtilleryAbility.field.maxY;
  }

  private shouldFireArtillery(): boolean {
    if (this.holdStrikeAuto()) {
      return false;
    }
    const critical = this.callbacks.baseHealthRatio() < artilleryRules.autoCritical;
    let count = 0;
    for (const unit of this.livingOnScreen()) {
      // Разрыв идёт как обычный удар. Вертолёт и дрономатка его не принимают.
      if (!this.inArtilleryBand(unit) || !unit.takes('other')) {
        continue;
      }
      count++;
      if (count >= artilleryRules.autoCrowd || unit.bossPhase !== undefined || (critical && count >= 1)) {
        return true;
      }
    }
    return false;
  }

  private shouldFireIon(): boolean {
    if (this.holdStrikeAuto()) {
      return false;
    }
    const living = this.livingOnScreen();
    if (living.length === 0) {
      return false;
    }
    if (living.length >= IonCannon.shop.autoCrowd || this.callbacks.baseHealthRatio() < IonCannon.shop.autoCritical) {
      return true;
    }
    return living.some((unit) => unit.bossPhase !== undefined || this.ionHeavy(unit));
  }

  private ionHeavy(unit: EnemyUnit): boolean {
    return unit instanceof PickupTruck || unit instanceof Btr || unit instanceof HeavyTank;
  }

  private shouldFlyBomber(): boolean {
    if (this.holdStrikeAuto()) {
      return false;
    }
    // Бомбы идут как обычный удар. Вертолёт и дрономатка их не принимают.
    const living = this.livingOnScreen().filter((unit) => unit.takes('other'));
    if (living.length === 0) {
      return false;
    }
    if (
      living.length >= BomberStrike.shop.autoCrowd
      || this.callbacks.baseHealthRatio() < BomberStrike.shop.autoCritical
      || living.some((unit) => unit.bossPhase !== undefined)
    ) {
      return true;
    }
    const height = this.bomberHeight(true);
    let line = 0;
    for (const unit of living) {
      if (Math.abs(unit.y - height) <= BomberStrike.shop.blastRadius) {
        line++;
      }
    }
    return line >= BomberStrike.shop.autoLine;
  }

  // Луч не передаёт центр разрыва: убитый режется пополам, а не разлетается осколками.
  private hurtIon(unit: EnemyUnit, angle: number): void {
    if (unit.outOfCombat || !unit.takes('ion')) {
      return;
    }
    if (!unit.hit(this.ionDamage())) {
      return;
    }
    this.playEnemyDeath(unit);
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
    return (this.enemies.getChildren() as EnemyUnit[]).some((unit) => {
      if (!unit.active || unit.outOfCombat) {
        return false;
      }
      const dx = this.hullGapX(unit, mine.x);
      const dy = Math.abs(unit.y - mine.y);
      return dx <= pad && dy <= 22 + pad;
    });
  }

  private blastEnemies(x: number, y: number, radius: number, damage: number): void {
    this.callbacks.onFieldImpact?.({ kind: 'blast', x, y, radius });
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (!unit.active || unit.outOfCombat) {
        return;
      }
      if (this.inBlast(unit, x, y, radius)) {
        this.hurtEnemy(unit, damage, false, { x, y });
      }
    });
  }

  // Круг до корпуса, не до одной точки торса. Нос пикапа впереди якоря и иначе выпадает из взрыва.
  private inBlast(unit: EnemyUnit, x: number, y: number, radius: number): boolean {
    if (unit.hitRect()) {
      return this.blastReaches(unit, x, y, radius);
    }
    const gap = this.hullGapX(unit, x);
    const torso = this.torsoPoint(unit);
    return Math.hypot(gap, unit.y - y) <= radius || Math.hypot(gap, torso.y - y) <= radius;
  }

  // 0 — вертикаль точки уже над силуэтом. Иначе расстояние до ближайшего края хитбокса.
  // Ширину берём из setSize и масштаба спрайта: body.width до первого шага физики ещё без масштаба.
  private hullGapX(unit: EnemyUnit, x: number): number {
    const { left, right } = this.hullSpanX(unit);
    if (x < left) {
      return left - x;
    }
    if (x > right) {
      return x - right;
    }
    return 0;
  }

  // Полоса напалма берёт корпус: нос уже в огне, пока якорь спрайта ещё снаружи.
  private hullOverlapsStrip(unit: EnemyUnit, left: number, right: number): boolean {
    const hull = this.hullSpanX(unit);
    return hull.right >= left && hull.left <= right;
  }

  private hullSpanX(unit: EnemyUnit): { left: number; right: number } {
    const body = unit.body as Phaser.Physics.Arcade.Body;
    const left = unit.x + unit.scaleX * (body.offset.x - unit.displayOriginX);
    return { left, right: left + body.sourceWidth * Math.abs(unit.scaleX) };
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
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      unit.followWidth(previousWidth);
    }
    this.scalePastEdge(this.enemyShots, scale, edge);
    this.scalePastEdge(this.shells, scale, edge);
    this.scalePastEdge(this.mgShots, scale, edge);
    for (const shard of this.cassetteShards) {
      if (shard.sprite.active && shard.sprite.x > edge) {
        shard.sprite.x *= scale;
      }
    }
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
    this.callbacks.onFieldImpact?.({ kind: 'nuclear' });
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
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
  private onScreen(unit: EnemyUnit): boolean {
    if (!unit.active || unit.outOfCombat) {
      return false;
    }
    const left = unit.x - unit.displayWidth * unit.originX;
    const right = left + unit.displayWidth;
    const top = unit.y - unit.displayHeight * unit.originY;
    const bottom = top + unit.displayHeight;
    return right > 0 && left < GAME.width && bottom > 0 && top < GAME.bannerY;
  }

  tick(delta: number, allowFire: boolean, autoFire: boolean): void {
    if (allowFire) {
      this.handleFireInput(this.scene.input.activePointer, autoFire);
    }
    this.tickPendingSecondShot(delta);
    this.tickShells();
    this.tickCassetteShards(delta);
    this.tickIncendiary(delta);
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

  private detonateShell(
    shell: Phaser.Physics.Arcade.Image,
    x: number,
    y: number,
    direct?: EnemyUnit,
    ground = true,
  ): void {
    if (!shell.active) {
      return;
    }

    const flight = this.shellFlights.get(shell);
    const passed = flight?.passed ?? [];
    const crit = flight?.crit === true;
    const fire = flight?.fire === true;
    const angle = shell.rotation;
    this.shellFlights.delete(shell);
    shell.destroy();
    this.playBlast(x, y, crit);
    // Один удар на снаряд. Осколки взрыва второй раз не звенят.
    this.effects.impacts.play();

    const blastRadius = this.blastRadius();
    if (direct) {
      if (!(direct instanceof FlyingEnemy)) {
        this.callbacks.markGround?.('shell', x, y, blastRadius);
        this.callbacks.onFieldImpact?.({ kind: 'blast', x, y, radius: blastRadius });
      }
      this.shellHit(direct, true, crit, fire);
    }

    if (blastRadius > 0) {
      (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
        if (unit === direct || passed.includes(unit) || !unit.active || unit.outOfCombat) {
          return;
        }
        if (this.blastReaches(unit, x, y, blastRadius)) {
          this.shellHit(unit, false, crit, fire);
        }
      });
      this.blastDrones(x, y, blastRadius);
    }

    this.splitCassette(x, y, angle, crit, direct);
    // Огонь остаётся только после удачного броска и наземного разрыва. Осколок кассеты землю не поджигает.
    this.leaveIncendiary(x, y, fire && ground && !(direct instanceof FlyingEnemy));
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
  private shellHit(unit: EnemyUnit, direct: boolean, crit: boolean, fire: boolean): void {
    if (!unit.active || unit.outOfCombat) {
      return;
    }
    const push = this.shellKnockback();
    if (push > 0) {
      unit.knockBack(push);
    }
    this.hurtShell(unit, direct, crit, fire);
  }

  private tickShells(): void {
    const shells = this.shells.getChildren() as Phaser.Physics.Arcade.Image[];
    if (shells.length === 0) {
      return;
    }
    const units = this.enemies.getChildren() as EnemyUnit[];
    const shots = this.enemyShots.getChildren();

    for (const shell of shells) {
      if (!shell.active) {
        continue;
      }
      const flight = this.shellFlights.get(shell);
      const step = this.projectileStep(shell);
      // Предыдущий снаряд мог сдвинуть или уничтожить цель. При равном входе юниты идут раньше дронов.
      const hitboxes: ShellHitbox<EnemyUnit | StrikeDrone>[] = [];
      for (const unit of units) {
        if (unit.active && !unit.outOfCombat && !flight?.passed.includes(unit)) {
          hitboxes.push(this.unitHitbox(unit));
        }
      }
      for (const shot of shots) {
        if (shot instanceof StrikeDrone && shot.active) {
          hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: StrikeDrone.reach });
        }
      }

      for (const { target, along } of resolveShellHits(step, hitboxes)) {
        if (flight && flight.pierceLeft > 0) {
          flight.pierceLeft -= 1;
          flight.piercedAny = true;
          if (target instanceof StrikeDrone) {
            const box = { target, x: target.x, y: target.y, radius: StrikeDrone.reach };
            this.downDrone(target, true);
            this.sprayPierceExit(step, box, true, shell.rotation);
          } else {
            flight.passed.push(target);
            // Тело читаем до удара: гибель выключает физику, а кровь всё равно нужна на корпусе.
            const sprayBox = this.pierceSprayBox(target);
            const vehicle = target.mechanical();
            this.hurtShell(target, false, flight.crit, flight.fire);
            this.sprayPierceExit(step, sprayBox, vehicle, shell.rotation);
          }
          continue;
        }

        // Дрон рвётся в своём центре. По юниту осколки расходятся от точки входа в фигуру.
        if (target instanceof StrikeDrone) {
          const { x, y } = target;
          this.downDrone(target, false);
          this.detonateShell(shell, x, y, undefined, false);
        } else {
          const x = step.x0 + (step.x1 - step.x0) * along;
          const y = step.y0 + (step.y1 - step.y0) * along;
          this.detonateShell(shell, x, y, target);
        }
        break;
      }

      // Даже на последнем шаге снаряд мог задеть цель до вылета за край.
      const { x1, y1 } = step;
      if (shell.active && (x1 > GAME.width + 40 || x1 < 0 || y1 < 0 || y1 > GAME.bannerY)) {
        // Бронебойный после прошивки рвётся у края, если за последней целью никого нет.
        if (flight?.piercedAny && this.shot().explodeAtEdge) {
          this.detonateShell(shell, x1, y1);
        } else {
          this.shellFlights.delete(shell);
          shell.destroy();
        }
      }
    }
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
        this.callbacks.markGround?.('fire', tip.x, tip.y);
        this.callbacks.onFieldImpact?.({ kind: 'fire', x: tip.x, y: tip.y, radius: PATCH_REACH });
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
    hit: Set<EnemyUnit>,
  ): void {
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!this.flameTarget(unit) || hit.has(unit) || !unit.takes('other')) {
        continue;
      }
      if (!this.flameInStream(unit, from, to)) {
        continue;
      }
      hit.add(unit);
      this.hurtEnemy(unit, this.flameHit(FlameTank.shop.streamDamage));
      if (unit.active) {
        this.burns.ignite(unit);
      }
    }
  }

  private scorchPatch(patch: FlamePatch): void {
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!this.flameTarget(unit) || patch.hit.has(unit) || !unit.takes('other')) {
        continue;
      }
      if (!this.flameInPatch(unit, patch.points)) {
        continue;
      }
      patch.hit.add(unit);
      this.hurtEnemy(unit, this.flameHit(FlameTank.shop.patchDamage));
    }
    this.lightFromPatch(patch);
  }

  // Уже горящего костёр не продлевает: новое пламя только у того, кто погас.
  private lightFromPatch(patch: FlamePatch): void {
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!this.flameTarget(unit) || !unit.takes('other') || this.burns.isBurning(unit)) {
        continue;
      }
      if (!this.flameInPatch(unit, patch.points)) {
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

  private hurtBurns(units: readonly EnemyUnit[]): void {
    const damage = this.burnDamage();
    for (const unit of units) {
      if (!this.flameTarget(unit) || !unit.takes('other')) {
        continue;
      }
      this.hurtEnemy(unit, damage);
    }
  }

  private flameTarget(unit: EnemyUnit): boolean {
    return unit.active && !unit.outOfCombat;
  }

  // Зажигательный жжёт землю после удачного броска. Контакт поджигает, после выхода цель догорает.
  // Попадание по вертолёту и дрономатке поджигает их без пятна.
  private tickIncendiary(delta: number): void {
    if (!this.incendiaryPatches) {
      return;
    }
    const hits = this.incendiaryPatches.tick(
      delta,
      this.enemies.getChildren() as EnemyUnit[],
      (unit, patch) => this.incendiaryCovers(unit, patch),
      (unit) => this.incendiaryTarget(unit),
    );
    for (const hit of hits) {
      // Вертолёт и дрономатка принимают урон снаряда, но не удар категории other.
      this.hurtEnemy(hit.unit, hit.damage, false, undefined, 'shell');
    }
  }

  private leaveIncendiary(x: number, y: number, ground: boolean): void {
    if (!ground || !this.incendiaryPatches) {
      return;
    }
    const slot = this.ownedSpecializations().find((entry) => entry.id === 'incendiary');
    if (!slot) {
      return;
    }
    const stats = rankStats('incendiary', slot.rank);
    const radius = incendiaryPatchRadius(this.blastRadius(), slot.rank);
    const tick = incendiaryTickDamage(
      shotShellDamage(this.shellDamage(), this.ownedSpecializations()),
      slot.rank,
    );
    this.incendiaryPatches.leave(x, y, radius, stats.burnMs, tick);
    this.callbacks.onFieldImpact?.({ kind: 'fire', x, y, radius });
  }

  private igniteAir(unit: EnemyUnit): void {
    if (!(unit instanceof FlyingEnemy) || !this.incendiaryPatches) {
      return;
    }
    const slot = this.ownedSpecializations().find((entry) => entry.id === 'incendiary');
    if (!slot) {
      return;
    }
    this.incendiaryPatches.ignite(
      unit,
      rankStats('incendiary', slot.rank).burnMs,
      incendiaryTickDamage(shotShellDamage(this.shellDamage(), this.ownedSpecializations()), slot.rank),
    );
  }

  private incendiaryTarget(unit: EnemyUnit): boolean {
    if (!this.flameTarget(unit)) {
      return false;
    }
    // Воздух не берёт other: горение от снаряда они принимают как удар shell.
    return unit.takes('other') || (unit instanceof FlyingEnemy && unit.takes('shell'));
  }

  // Пятно на земле воздух не берёт: вертолёт и дрономатка горят только от попадания снаряда.
  private incendiaryCovers(unit: EnemyUnit, patch: { x: number; y: number; radius: number }): boolean {
    return !(unit instanceof FlyingEnemy) && this.blastReaches(unit, patch.x, patch.y, patch.radius);
  }

  // Прямоугольный корпус засчитывается целиком: нос БТР уже в огне, пока середина ещё справа.
  private flameInStream(
    unit: EnemyUnit,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): boolean {
    const rect = unit.hitRect();
    if (rect) {
      return streamHitsRect(from, to, rect);
    }
    const center = unit.hitCenter();
    return inStream(center.x, center.y, from, to);
  }

  private flameInPatch(unit: EnemyUnit, points: { x: number; y: number }[]): boolean {
    const rect = unit.hitRect();
    if (rect) {
      return patchHitsRect(rect, points);
    }
    const center = unit.hitCenter();
    return inPatch(center.x, center.y, points);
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
    ArtilleryAbility.effects.boom(this.scene, x, y);
    this.blastEnemies(x, y, RocketSalvo.shop.blastRadius, this.salvoDamage());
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
    const units = this.enemies.getChildren() as EnemyUnit[];
    for (const bullet of bullets) {
      if (!bullet.active) {
        continue;
      }
      // Картинка ещё в начале шага: тело физика уже сдвинула, и за длинный кадр шагов несколько.
      // Точка на спрайте такой отрезок не видит, и пуля проходит солдата между проверками.
      const step = this.projectileStep(bullet);
      let struck: EnemyUnit | null = null;
      let along = Infinity;
      for (const unit of units) {
        if (!unit.active || unit.outOfCombat) {
          continue;
        }
        const at = this.hitAlong(step, unit, unit.mgReach());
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
      // Пуля долетела до фигуры попадания.
      this.effects.impacts.play();
      this.hurtEnemy(struck as EnemyUnit, this.mgDamage(), false, undefined, 'mg');
    }
  }

  // До postUpdate спрайт ещё в начале пути. Arcade прибавит к нему сдвиг тела за весь кадр.
  // Разность координат не зависит от смещения тела относительно спрайта. У дула она равна нулю.
  private projectileStep(bullet: Phaser.Physics.Arcade.Image): { x0: number; y0: number; x1: number; y1: number } {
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

  // Рикошет наносит исходный урон каждому врагу на пути ровно один раз, в том числе в воздухе.
  // Стрелявший ничем не выделен: фигура попадания та же, что у пули пулемёта.
  private resolveRicochetHits(): void {
    const units = [...this.enemies.getChildren()] as EnemyUnit[];
    const live = new Set<EnemyShot>();
    for (const obj of [...this.enemyShots.getChildren()]) {
      const shot = obj as EnemyShot;
      if (!shot.active || !shot.hasBounced()) {
        continue;
      }
      live.add(shot);
      const step = this.projectileStep(shot);
      let struck = this.ricochetStruck.get(shot);
      if (!struck) {
        struck = new Set();
        this.ricochetStruck.set(shot, struck);
      }
      const rocket = shot instanceof Rocket;
      for (const unit of units) {
        if (!unit.active || unit.outOfCombat || struck.has(unit)) {
          continue;
        }
        if (this.hitAlong(step, unit, unit.shellRadius()) === null) {
          continue;
        }
        struck.add(unit);
        if (rocket) {
          const center = unit.hitCenter();
          Rocket.burstAt(this.scene, center.x, center.y);
          this.effects.rocketSounds.playHit();
        } else {
          this.effects.impacts.play();
        }
        this.hurtEnemy(unit, shot.damage, false, undefined, 'ricochet');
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
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (!wire.blocks(unit)) {
        return;
      }
      if (unit.snare(BarbedWire.bounds.face, delta, BarbedWire.shop.hurtIntervalMs)) {
        this.hurtEnemy(unit, this.wireDamage(), true);
      }
    });
  }

  private checkBaseReach(): void {
    this.enemies.getChildren().forEach((obj) => {
      const unit = obj as EnemyUnit;
      if (!unit.active || unit.outOfCombat || !unit.reachesBase) {
        return;
      }
      if (this.meetsTank(unit) || unit.x <= EnemyUnit.baseReachX) {
        this.hitBase(unit);
      }
    });
  }

  // Нос спрайта смотрит к танку. Взрыв в момент, когда он входит в хитбокс,
  // а не когда центр солдата доходит до середины корпуса.
  private meetsTank(unit: EnemyUnit): boolean {
    const nose = unit.x - unit.displayWidth * unit.originX;
    const top = unit.y - unit.displayHeight * unit.originY;
    const chest = unit.y - unit.displayHeight * 0.45;
    return (
      this.tank.containsPoint(nose, top) ||
      this.tank.containsPoint(nose, chest) ||
      this.tank.containsPoint(nose, unit.y)
    );
  }

  // Пехота и суперсолдат дают кровь с прямоугольника тела. Техника — искры с фигуры попадания.
  private pierceSprayBox(unit: EnemyUnit): ShellHitbox<EnemyUnit> {
    if (unit.mechanical()) {
      return this.unitHitbox(unit);
    }
    const body = unit.body as Phaser.Physics.Arcade.Body | null;
    if (!body || body.width <= 0 || body.height <= 0) {
      return this.unitHitbox(unit);
    }
    return {
      target: unit,
      left: body.x,
      top: body.y,
      right: body.x + body.width,
      bottom: body.y + body.height,
    };
  }

  // Бронебойный в точке выхода из прошитой цели: у пехоты кровь, у техники искры.
  private sprayPierceExit(
    step: { x0: number; y0: number; x1: number; y1: number },
    box: ShellHitbox<EnemyUnit | StrikeDrone>,
    vehicle: boolean,
    travelFallback: number,
  ): void {
    if (!(this.shot().firstPierceChance > 0)) {
      return;
    }
    const exit = shellExit(step, box, travelFallback) ?? this.bodyRearExit(step, box, travelFallback);
    if (!exit) {
      return;
    }
    if (vehicle) {
      emitPierceSparks(this.pierceSparks, exit.x, exit.y, exit.travel);
    } else {
      emitBloodSpray(this.bloodSpray, exit.x, exit.y, exit.travel);
    }
  }

  // Снаряд мог задеть круг попадания и пройти мимо тела. Кровь тогда садится на дальнюю грань тела.
  private bodyRearExit(
    step: { x0: number; y0: number; x1: number; y1: number },
    box: ShellHitbox<EnemyUnit | StrikeDrone>,
    travelFallback: number,
  ): { x: number; y: number; travel: number } | null {
    if (!('left' in box)) {
      return null;
    }
    const dx = step.x1 - step.x0;
    const dy = step.y1 - step.y0;
    const travel = dx === 0 && dy === 0 ? travelFallback : Math.atan2(dy, dx);
    const y = Math.min(box.bottom, Math.max(box.top, step.y0));
    return {
      x: Math.cos(travel) >= 0 ? box.right : box.left,
      y,
      travel,
    };
  }

  private unitHitbox(unit: EnemyUnit): ShellHitbox<EnemyUnit> {
    const rect = unit.hitRect();
    if (rect) {
      return { target: unit, ...rect };
    }
    return { target: unit, ...unit.hitCenter(), radius: unit.shellRadius() };
  }

  // Доля пути до фигуры попадания. У прямоугольного корпуса круг по ширине не используем.
  private hitAlong(
    step: { x0: number; y0: number; x1: number; y1: number },
    unit: EnemyUnit,
    radius: number,
  ): number | null {
    const rect = unit.hitRect();
    if (rect) {
      return rectAlong(step, rect);
    }
    const center = unit.hitCenter();
    return this.reachAlong(step, center.x, center.y, radius);
  }

  // Осколки достают ближайшую точку той же фигуры, в которую входит снаряд:
  // край круга попадания или грань прямоугольника корпуса.
  private blastReaches(unit: EnemyUnit, x: number, y: number, radius: number): boolean {
    const rect = unit.hitRect();
    if (rect) {
      const cx = Math.min(rect.right, Math.max(rect.left, x));
      const cy = Math.min(rect.bottom, Math.max(rect.top, y));
      return Math.hypot(x - cx, y - cy) <= radius;
    }
    const torso = this.torsoPoint(unit);
    return Phaser.Math.Distance.Between(x, y, torso.x, torso.y) <= radius + unit.shellRadius();
  }

  // Осколки круглой цели меряют ту же точку, что круг попадания.
  private torsoPoint(unit: EnemyUnit): { x: number; y: number } {
    return unit.hitCenter();
  }

  // Атомный удар и столкновение с базой звучат отдельно.
  private playEnemyDeath(unit: EnemyUnit): void {
    const sound = unit.mechanical() ? this.effects.vehicleExplosion : this.effects.infantryDeath;
    sound.play();
  }

  // blastAt — центр мины, артиллерии или залпа. Пуля, огонь и проволока точку не передают:
  // от них солдат ложится целиком.
  private hurtEnemy(
    unit: EnemyUnit,
    damage = this.shellDamage(),
    wire = false,
    blastAt?: WorldPoint,
    strike: Strike = 'other',
    crit = false,
  ): void {
    if (unit.outOfCombat || !unit.takes(strike)) {
      return;
    }
    if (unit.hit(damage, wire, crit)) {
      this.playEnemyDeath(unit);
      unit.kill(blastAt);
      this.callbacks.onKill(unit.coinReward, unit.scoreReward);
    }
  }

  private hitBase(unit: EnemyUnit): void {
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
    return EnemyUnit.shellDamage + this.purchases.damageLevel + this.bonuses.damage;
  }

  private ownedSpecializations() {
    return this.specializations?.owned() ?? [];
  }

  private shot(): SpecializationShot {
    return specializationShot(this.ownedSpecializations());
  }

  // Прошивка, прямое попадание и осколки берут один крит полёта. Нулевой остаток удар не рисует.
  private hurtShell(unit: EnemyUnit, direct: boolean, crit: boolean, fire: boolean): void {
    const raw = shellHitRaw(this.shellDamage(), this.shot(), {
      direct,
      vehicle: unit.mechanical(),
      boss: unit.bossPhase !== undefined,
      crit,
    });
    const slot = direct && this.shot().directHitMul !== 1 ? 'direct' : 'shell';
    const taken = takeShellDamage(raw, slot === 'direct' ? this.directRemainder : this.shellRemainder);
    if (slot === 'direct') {
      this.directRemainder = taken.remainder;
    } else {
      this.shellRemainder = taken.remainder;
    }
    if (taken.damage <= 0) {
      return;
    }
    this.hurtEnemy(unit, taken.damage, false, undefined, 'shell', crit);
    if (fire) {
      this.igniteAir(unit);
    }
  }

  private mgDamage(): number {
    return MachineGun.shop.damage + this.purchases.mgDamageLevel + this.bonuses.mgDamage;
  }

  // База ракеты плюс покупки партии и постоянный урон из магазина очков.
  private salvoDamage(): number {
    return RocketSalvo.shop.damage + this.purchases.salvoDamageLevel + this.bonuses.salvoDamage;
  }

  private artilleryDamage(): number {
    return artilleryRules.shop.damage + this.purchases.artilleryDamageLevel + this.bonuses.artilleryDamage;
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
    return shotBlastRadius(
      Tank.blastRadiusFor(this.purchases.blastLevel + this.bonuses.blast),
      this.ownedSpecializations(),
    );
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
    return (this.shellFlights.get(shell)?.pierceLeft ?? 0) > 0;
  }

  // Один бросок крита на весь полёт снаряда.
  private rollCrit(): boolean {
    return rollChance(this.shot().critChance);
  }

  // Второй снаряд двойного выстрела. Шанс ранга, отдельно от перезарядки.
  private rollSecondShot(): boolean {
    return rollChance(this.shot().secondChance);
  }

  // Распад кассеты после основного разрыва. Осколок этот бросок не повторяет.
  private rollCassetteSplit(): boolean {
    return rollChance(this.shot().splitChance);
  }

  // Один бросок зажигательного на весь полёт снаряда.
  private rollIncendiary(): boolean {
    return rollChance(this.shot().fireChance);
  }

  dropPendingShot(): void {
    this.pendingSecondShotMs = 0;
  }

  private playBlast(x: number, y: number, crit = false, radius = this.blastRadius()): void {
    const spark = Tank.blastSparkScale(radius);
    // Скорость искр задаём до выброса: эмиттер один на все разрывы партии.
    this.blast.speed = { min: 60 * spark, max: 280 * spark };
    // Эмиттер один на партию: после крита следующий разрыв снова белый.
    this.blast.setParticleTint(crit ? Tank.critBlastTint : 0xffffff);
    this.blast.emitParticleAt(x, y, radius > 0 ? 16 : 8);
    const flash = this.scene.add.image(x, y, 'muzzle').setDepth(16).setBlendMode(Phaser.BlendModes.ADD);
    if (crit) {
      // Крит красит хлопок разрыва красным.
      flash.setTint(Tank.critBlastTint).setTintMode(Phaser.TintModes.FILL);
    }
    const flashScale = Tank.blastFlashScale(radius) * (crit ? 1.35 : 1);
    flash.setScale(flashScale);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scale: flashScale * (radius > 0 ? Tank.blastFlashGrow : 2),
      duration: radius > 0 ? 160 : 90,
      onComplete: () => flash.destroy(),
    });
  }

  private fireShell(x: number, y: number, angle: number): void {
    const shell = this.scene.physics.add.image(x, y, 'shell');
    this.shells.add(shell);
    const shot = this.shot();
    this.shellFlights.set(shell, {
      pierceLeft: pierceLeftForShot(shot, this.rollPierce()),
      passed: [],
      piercedAny: false,
      crit: this.rollCrit(),
      fire: this.rollIncendiary(),
    });
    shell.setDepth(15);
    shell.setBlendMode(Phaser.BlendModes.ADD);
    shell.setRotation(angle);
    const speed = Tank.shellSpeedFor(this.purchases.flightLevel, this.bonuses.flightLevel);
    shell.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    const body = shell.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);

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

  // Второй снаряд не сбивает перезарядку и не роняет вторую гильзу.
  private queueSecondShot(): void {
    if (!this.rollSecondShot()) {
      return;
    }
    this.pendingSecondShotMs = DOUBLE_SHOT_GAP_MS;
  }

  private tickPendingSecondShot(delta: number): void {
    if (!(this.pendingSecondShotMs > 0)) {
      return;
    }
    this.pendingSecondShotMs = Math.max(0, this.pendingSecondShotMs - delta);
    if (this.pendingSecondShotMs > 0 || this.tank.isDead) {
      return;
    }
    const muzzle = this.tank.currentMuzzle();
    const angle = muzzle.angle + spreadOffset(this.shot().spreadDeg);
    this.fireShell(muzzle.x, muzzle.y, angle);
    this.effects.tankShot.play();
  }

  // Распад только у основного разрыва. Осколок снова не делится и землю кампании не метит.
  private splitCassette(
    x: number,
    y: number,
    angle: number,
    crit: boolean,
    direct?: EnemyUnit,
  ): void {
    const shot = this.shot();
    if (shot.fragmentCount <= 0 || !this.rollCassetteSplit()) {
      return;
    }
    const speed = Tank.shellSpeedFor(this.purchases.flightLevel, this.bonuses.flightLevel);
    for (const fan of cassetteFanAngles(shot.fragmentCount, angle)) {
      const sprite = this.scene.add.image(x, y, 'shell');
      sprite.setDepth(15);
      sprite.setBlendMode(Phaser.BlendModes.ADD);
      sprite.setRotation(fan);
      sprite.setScale(0.55);
      this.cassetteShards.push({
        sprite,
        angle: fan,
        // Сначала выход из первой цели: иначе на длинном корпусе осколок рвётся внутри неё.
        leftPx: this.cassetteClearPx(x, y, fan, direct)
          + Phaser.Math.FloatBetween(CASSETTE_FLIGHT_MIN_PX, CASSETTE_FLIGHT_MAX_PX),
        speed,
        radius: shot.fragmentRadius,
        crit,
        ignore: direct ?? null,
      });
    }
  }

  // Первая цель уже получила основной разрыв. Осколок проходит её фигуру, свой короткий путь считает за ней.
  private cassetteClearPx(x: number, y: number, angle: number, direct?: EnemyUnit): number {
    if (!direct) {
      return 0;
    }
    const exit = shellExit(
      { x0: x, y0: y, x1: x + Math.cos(angle), y1: y + Math.sin(angle) },
      this.unitHitbox(direct),
      angle,
    );
    if (!exit) {
      return 0;
    }
    return Math.hypot(exit.x - x, exit.y - y);
  }

  private tickCassetteShards(delta: number): void {
    if (!this.cassetteShards?.length) {
      return;
    }
    const units = this.enemies.getChildren() as EnemyUnit[];
    const shots = this.enemyShots.getChildren();
    for (const shard of [...this.cassetteShards]) {
      if (!shard.sprite.active) {
        this.removeCassetteShard(shard);
        continue;
      }
      const stepPx = Math.min(shard.leftPx, shard.speed * (delta / 1000));
      const x0 = shard.sprite.x;
      const y0 = shard.sprite.y;
      const x1 = x0 + Math.cos(shard.angle) * stepPx;
      const y1 = y0 + Math.sin(shard.angle) * stepPx;
      shard.sprite.setPosition(x1, y1);
      shard.leftPx -= stepPx;

      const hitboxes: ShellHitbox<EnemyUnit | StrikeDrone>[] = [];
      for (const unit of units) {
        if (unit.active && !unit.outOfCombat && unit !== shard.ignore) {
          hitboxes.push(this.unitHitbox(unit));
        }
      }
      for (const shot of shots) {
        if (shot instanceof StrikeDrone && shot.active) {
          hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: StrikeDrone.reach });
        }
      }
      const hit = resolveShellHits({ x0, y0, x1, y1 }, hitboxes)[0];
      if (hit) {
        const hx = x0 + (x1 - x0) * hit.along;
        const hy = y0 + (y1 - y0) * hit.along;
        if (hit.target instanceof StrikeDrone) {
          this.downDrone(hit.target, false);
          this.detonateCassetteShard(shard, hit.target.x, hit.target.y);
        } else {
          this.detonateCassetteShard(shard, hx, hy, hit.target);
        }
        continue;
      }

      if (shard.leftPx <= 0 || x1 > GAME.width + 40 || x1 < 0 || y1 < 0 || y1 > GAME.bannerY) {
        this.detonateCassetteShard(shard, x1, y1);
      }
    }
  }

  private detonateCassetteShard(
    shard: CassetteShard,
    x: number,
    y: number,
    direct?: EnemyUnit,
  ): void {
    this.playBlast(x, y, shard.crit, shard.radius);
    if (direct) {
      this.shardHit(direct, true, shard.crit);
    }
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (unit === direct || unit === shard.ignore || !unit.active || unit.outOfCombat) {
        return;
      }
      if (this.blastReaches(unit, x, y, shard.radius)) {
        this.shardHit(unit, false, shard.crit);
      }
    });
    this.blastDrones(x, y, shard.radius);
    this.removeCassetteShard(shard);
  }

  // Осколок не пробивает: прямое касание и свой маленький радиус бьют одной долей урона.
  private shardHit(unit: EnemyUnit, _direct: boolean, crit: boolean): void {
    if (!unit.active || unit.outOfCombat) {
      return;
    }
    const push = this.shellKnockback();
    if (push > 0) {
      unit.knockBack(push);
    }
    const raw = fragmentHitRaw(this.shellDamage(), this.shot(), {
      vehicle: unit.mechanical(),
      boss: unit.bossPhase !== undefined,
      crit,
    });
    const damage = roundDamage(raw);
    this.hurtEnemy(unit, damage, false, undefined, 'shell', crit);
  }

  private removeCassetteShard(shard: CassetteShard): void {
    const index = this.cassetteShards.indexOf(shard);
    if (index >= 0) {
      this.cassetteShards.splice(index, 1);
    }
    if (shard.sprite.active) {
      shard.sprite.destroy();
    }
  }

  private clearCassetteShards(): void {
    for (const shard of [...this.cassetteShards]) {
      this.removeCassetteShard(shard);
    }
  }
}
