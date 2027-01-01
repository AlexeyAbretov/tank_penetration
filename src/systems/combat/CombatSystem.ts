// Оружие танка и построек, попадания, урон и награды одного боя. Выбор целей способностей отдаёт AbilityAim. Полёт снаряда танка ведёт ShellCombat. Пулемёт, лазер, огнемёт, РСЗО и рикошет ведут свои классы. Урон, убийство и удар по базе бой сообщает в CombatStats, если сцена передала этот порт.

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
import { IonCannon } from '@/abilities/ion/IonCannon';
import { Mines } from '@/abilities/mines/Mines';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { AssaultInfantry } from '@/entities/enemies/AssaultInfantry';
import { EnemyFactory } from '@/entities/enemies/EnemyFactory';
import { EnemyUnit, type Strike } from '@/entities/enemies/EnemyUnit';
import { RocketInfantry } from '@/entities/enemies/RocketInfantry';
import { Rocket } from '@/entities/projectiles/Rocket';
import { HowitzerShell } from '@/entities/projectiles/HowitzerShell';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import { Tank } from '@/entities/tank/Tank';
import { GAME } from '@/gameConfig';
import { airBurstAt } from '@/gfx/airBurst';
import { craterReach } from '@/gfx/craters';
import { playBoom } from '@/sounds/BoomSounds';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { DamageSource } from '@/saves/runStatsSave';
import type { SpecializationBuild } from '@/specializations/specializationBuild';
import type { WorldPoint } from '@/types/WorldPoint';
import type { CombatCallbacks } from './CombatCallbacks';
import type { CombatPort } from './CombatPort';
import type { CombatBonuses } from './combatBonuses';
import { AbilityAim } from './AbilityAim';
import { BattleAbilities } from './BattleAbilities';
import { BurnSystem } from './BurnSystem';
import { FlameCombat } from './FlameCombat';
import { LaserCombat } from './LaserCombat';
import { MachineGunCombat } from './MachineGunCombat';
import { RicochetHits } from './RicochetHits';
import { ASSAULT_GAP, ASSAULT_SCARE, pathHitsPatch, pickAssaultLane } from './assaultLane';
import { pickRocketPost } from './rocketPost';
import { SalvoCombat } from './SalvoCombat';
import { ShellCombat } from './ShellCombat';
import { critBeamFieldReach, critBeamReach } from './critBeamReach';
import type { ShellHitbox } from './resolveShellHits';
import {
  hullOverlapsStrip,
  inBlast,
  onScreen,
  unitHitbox,
} from './unitHit';

export class CombatSystem implements CombatPort {
  private readonly shell: ShellCombat;
  // Дебаг читает группу снарядов. Сам полёт ведёт ShellCombat.
  protected get shells(): Phaser.Physics.Arcade.Group {
    return this.shell.shells;
  }
  private readonly machineGun: MachineGunCombat;
  private readonly laser: LaserCombat;
  private readonly salvo: SalvoCombat;
  private readonly ricochet: RicochetHits;
  private readonly burns: BurnSystem;
  private readonly flame: FlameCombat;
  readonly abilities: BattleAbilities;
  private readonly mines: MinesAbility;
  private readonly nuclear: NuclearAbility;
  private readonly bomber: BomberAbility;
  private readonly wall: EnergyWall;
  // Кого башня держит при автонаведении. Ближний новичок не перебивает, пока этот в кадре и жив.
  private aimLock: EnemyUnit | null = null;

  constructor(
    protected readonly scene: Phaser.Scene,
    protected readonly tank: Tank,
    protected readonly enemies: Phaser.Physics.Arcade.Group,
    protected readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly callbacks: CombatCallbacks,
    private readonly effects: BattleEffects,
    specializations?: SpecializationBuild,
  ) {
    this.wall = new EnergyWall(scene);
    const wallX = BarbedWire.bounds.face + EnergyWall.ahead;
    const aim = new AbilityAim(
      tank, enemies, enemyShots, purchases, bonuses, callbacks,
      () => this.nuclear.falling,
    );
    this.mines = new MinesAbility(
      scene, purchases, bonuses, () => aim.mineKeepOut(), (mine) => aim.stepsOn(mine),
      (x, y) => this.blastEnemies(x, y, Mines.shop.blastRadius, this.minesDamage(), 'mines'),
    );
    this.nuclear = new NuclearAbility(
      scene, purchases, bonuses, () => this.detonateNuclear(), () => aim.shouldDropNuclear(),
    );
    this.bomber = new BomberAbility(
      scene, purchases, bonuses, EnergyWall.outerFace(wallX), (automatic) => aim.bomberHeight(automatic),
      (x, y) => this.blastEnemies(x, y, BomberStrike.shop.blastRadius, this.bomberDamage(), 'bomber'),
      () => aim.shouldFlyBomber(),
    );
    // ЭМИ проверяется первым. Уже начатый эффект блокирует только автопуск второго.
    const emp: EmpAbility = new EmpAbility(
      scene, purchases, bonuses, effects, (ms) => this.pulseEmp(ms),
      () => !push.sweeping && aim.shouldPulseEmp(),
    );
    const push: PushAbility = new PushAbility(
      scene, purchases, bonuses,
      (automatic) => {
        if (automatic && (this.nuclear.falling || emp.flashing)) return [];
        return (enemies.getChildren() as EnemyUnit[]).filter(unit => onScreen(unit) && unit.hp > 0);
      },
      () => effects.forceField.play(),
      (count) => this.callbacks.stats?.notePush(count),
    );
    this.abilities = new BattleAbilities(scene.input.keyboard, {
      artillery: new ArtilleryAbility(
        scene, purchases, bonuses, () => Math.ceil(BarbedWire.bounds.face + craterReach()),
        (x, y) => this.blastEnemies(x, y, artilleryRules.blastRadius, this.artilleryDamage(), 'artillery'),
        () => aim.shouldFireArtillery(),
      ),
      mines: this.mines,
      nuclear: this.nuclear,
      ion: new IonAbility(scene, purchases, bonuses, effects, {
        wireFace: BarbedWire.bounds.face,
        mark: (automatic) => aim.ionMark(automatic),
        targets: () => enemies.getChildren() as EnemyUnit[],
        onHit: (unit, angle) => this.hurtIon(unit, angle),
      }, () => aim.shouldFireIon()),
      wall: new WallAbility(this.wall, purchases, bonuses, wallX, enemyShots, effects),
      bomber: this.bomber,
      emp,
      push,
      napalm: new NapalmAbility(
        scene, purchases, bonuses, () => enemies.getChildren() as EnemyUnit[],
        unit => this.flameTarget(unit) && unit.hp > 0 && unit.takes('other'),
        (unit, left, right) => hullOverlapsStrip(unit, left, right),
        (unit, damage) => this.hurtEnemy(unit, damage, false, undefined, 'other', false, 'napalm'),
        (center, width) => this.callbacks.onFieldImpact?.({ kind: 'napalm', center, width }),
      ),
    }, () => this.purchases.ownedAbilities(), (id) => this.acceptAbilityRequest(id),
    (id) => this.callbacks.stats?.noteAbilityLaunch(id));
    this.burns = new BurnSystem(scene);
    this.flame = new FlameCombat(
      scene, enemies, purchases, bonuses, this.burns, callbacks,
      (unit, damage) => this.hurtEnemy(unit, damage, false, undefined, 'other', false, 'flame'),
      () => this.weaponLive('flame'),
    );
    this.shell = new ShellCombat(
      scene, tank, enemies, enemyShots, purchases, bonuses, callbacks, effects, specializations,
      (unit, damage, wire, blastAt, strike, crit, source) =>
        this.hurtEnemy(unit, damage, wire, blastAt, strike, crit, source ?? 'tank'),
      (x, y, radius) => this.scareAssault(x, y, radius),
    );
    this.machineGun = new MachineGunCombat(
      scene, enemies, enemyShots, purchases, bonuses, effects,
      (unit, damage) => this.hurtEnemy(unit, damage, false, undefined, 'mg', false, 'mg'),
      () => this.weaponLive('machineGun'),
      callbacks.stats,
    );
    this.laser = new LaserCombat(
      scene, enemyShots, purchases, bonuses, effects, () => this.weaponLive('laser'), callbacks.stats,
    );
    this.salvo = new SalvoCombat(
      purchases, bonuses, (x, y) => this.detonateSalvo(x, y), () => this.weaponLive('salvo'),
    );
    this.ricochet = new RicochetHits(
      scene, enemies, enemyShots, effects,
      (unit, damage) => this.hurtEnemy(unit, damage, false, undefined, 'ricochet', false, 'ricochet'),
    );
    // Дебаг-наследник здесь включает рамки хитбоксов. В обычной партии метод пуст.
    this.afterConstruct();
  }

  protected afterConstruct(): void { }

  protected acceptAbilityRequest(_id: AbilityId): boolean {
    return true;
  }

  get flameCooldown(): number {
    return this.flame.cooldown;
  }

  setFlameCooldown(ms: number): void {
    this.flame.setCooldown(ms);
  }

  // Правый край завесы. Пока её нет, чужой выстрел летит до танка.
  shieldFace(): number | null {
    return this.wall.face();
  }

  shieldGlint(y: number): void {
    this.wall.glint(y);
  }

  // Живая цель в кадре остаётся, даже если к танку подошёл кто-то ближе.
  // Труп, дошедший до базы и тот, кто ещё не вошёл в кадр, уже не цель.
  aimPoint(): { x: number; y: number } | null {
    const locked = this.aimLock;
    if (locked && onScreen(locked)) {
      return locked.hitCenter();
    }
    this.aimLock = this.nearestEnemy();
    return this.aimLock ? this.aimLock.hitCenter() : null;
  }

  private nearestEnemy(): EnemyUnit | null {
    let best: EnemyUnit | null = null;
    let bestDistance = Infinity;
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!onScreen(unit)) {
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
    this.shell.clear();
    this.machineGun.clear();
    this.flame.stop();
    this.burns.clear();
  }

  wreckGear(): void {
    this.purchases.salvo?.wreck();
    this.purchases.flame?.wreck();
    this.purchases.laser?.wreck();
    this.purchases.machineGun?.wreck();
  }

  // Дебаг глушит пушку, пулемёт, лазер, огнемёт или РСЗО. В обычной партии все стреляют.
  protected weaponLive(kind: 'tank' | 'machineGun' | 'laser' | 'flame' | 'salvo'): boolean {
    const live = { tank: true, machineGun: true, laser: true, flame: true, salvo: true };
    return live[kind];
  }

  shoot(): void {
    if (!this.weaponLive('tank')) {
      return;
    }
    this.shell.shoot();
  }

  // Автострельба ждёт врага в кадре. ЛКМ стреляет и по пустому полю.
  protected handleFireInput(pointer: Phaser.Input.Pointer, autoFire: boolean): void {
    if ((autoFire && this.hasOnScreenEnemy()) || pointer.leftButtonDown()) {
      this.shoot();
    }
  }

  private hasOnScreenEnemy(): boolean {
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (onScreen(unit)) {
        return true;
      }
    }
    return false;
  }

  // Купол уже погас. Пехота и техника стоят. Ракеты и ударные дроны рвутся без урона по танку.
  private pulseEmp(ms: number): void {
    let stunned = 0;
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!unit.active || unit.outOfCombat) {
        continue;
      }
      unit.hold(ms);
      stunned += 1;
    }
    const rockets = this.burstRockets();
    if (rockets.burst) {
      this.effects.rocketBurst.play();
    }
    const drones = this.burstDrones();
    if (drones > 0) {
      playBoom(this.scene);
    }
    this.callbacks.stats?.noteEmp(stunned, rockets.enemy, drones);
  }

  // Ударные дроны. Картинка на каждом, разрыв артиллерии один на пачку.
  private burstDrones(): number {
    let burst = 0;
    for (const obj of [...this.enemyShots.getChildren()]) {
      if (!(obj instanceof StrikeDrone) || !obj.active) {
        continue;
      }
      const x = obj.x;
      const y = obj.y;
      obj.destroy();
      StrikeDrone.burstAt(this.scene, x, y, false);
      this.callbacks.stats?.noteAirDown('drone');
      burst += 1;
    }
    return burst;
  }

  // Ракеты защиты и нападения. Пули и снаряд тяжёлого танка не ракеты: они летят дальше.
  private burstRockets(): { enemy: number; burst: boolean } {
    let enemy = 0;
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
      this.callbacks.stats?.noteAirDown('rocket');
      enemy += 1;
      burst = true;
    }
    return { enemy, burst };
  }

  // Луч не передаёт центр разрыва: убитый режется пополам, а не разлетается осколками.
  private hurtIon(unit: EnemyUnit, angle: number): void {
    if (unit.outOfCombat || !unit.takes('ion')) {
      return;
    }
    const before = unit.hp;
    const slain = unit.hit(this.ionDamage());
    this.noteDealt('ion', before - unit.hp, slain, unit);
    if (!slain) {
      return;
    }
    this.playEnemyDeath(unit);
    unit.sever(angle);
    this.callbacks.onKill(unit.coinReward, unit.scoreReward);
  }

  private blastEnemies(x: number, y: number, radius: number, damage: number, source: DamageSource): void {
    this.callbacks.onFieldImpact?.({ kind: 'blast', x, y, radius });
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (!unit.active || unit.outOfCombat) {
        return;
      }
      if (inBlast(unit, x, y, radius)) {
        this.hurtEnemy(unit, damage, false, { x, y }, 'other', false, source);
      }
    });
    this.scareAssault(x, y, radius);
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
    this.shell.pullPast(scale, edge);
    this.machineGun.pullPast(scale, edge);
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

  // Живой штурмовик рядом с разрывом в следующем кадре получит шаг в сторону.
  private scareAssault(x: number, y: number, radius: number): void {
    const reach = Math.max(ASSAULT_SCARE, radius);
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!(unit instanceof AssaultInfantry) || !unit.active || unit.outOfCombat) {
        continue;
      }
      if (Math.hypot(unit.x - x, unit.y - y) <= reach) {
        unit.scare(y);
      }
    }
  }

  // Штурмовик сам соседа, мину и пятно не ищет: бой отдаёт готовую высоту или отказ.
  private shiftAssaultLanes(): void {
    const units = this.enemies.getChildren() as EnemyUnit[];
    const assault = units.filter((unit): unit is AssaultInfantry => (
      unit instanceof AssaultInfantry && unit.active && !unit.outOfCombat
    ));
    if (assault.length === 0) {
      return;
    }
    const mines = this.mines.capture().map((mine) => ({ x: mine.x, y: mine.y }));
    const patches = this.shell.incendiaryPatches.snapshot().map((patch) => ({
      x: patch.x, y: patch.y, radius: patch.radius,
    }));
    for (const unit of assault) {
      if (!unit.needsLane) {
        continue;
      }
      const others = assault.filter((other) => other !== unit).map((other) => ({ y: other.laneY }));
      const query = {
        x: unit.x,
        y: unit.y,
        mines,
        patches,
        others,
      };
      if (unit.wantsDodge) {
        unit.takeLane(pickAssaultLane({ ...query, reason: 'dodge', blastY: unit.scareAt }));
        continue;
      }
      if (unit.scatterMode !== 'off' && pathHitsPatch(unit.x, unit.y, patches)) {
        unit.takeLane(pickAssaultLane({ ...query, reason: 'patch' }));
        continue;
      }
      if (unit.scatterMode === 'full') {
        const crowded = others.some((other) => Math.abs(other.y - unit.y) < ASSAULT_GAP);
        if (crowded) {
          unit.takeLane(pickAssaultLane({ ...query, reason: 'space' }));
        }
      }
    }
  }

  // Ракетчик сам мину и соседа не ищет: бой отдаёт готовую точку или отказ сесть на месте.
  private shiftRocketPosts(): void {
    const units = this.enemies.getChildren() as EnemyUnit[];
    const rockets = units.filter((unit): unit is RocketInfantry => (
      unit instanceof RocketInfantry && unit.active && !unit.outOfCombat
    ));
    if (rockets.length === 0) {
      return;
    }
    const mines = this.mines.capture().map((mine) => ({
      x: mine.x, y: mine.y, radius: Mines.shop.blastRadius,
    }));
    const patches = this.shell.incendiaryPatches.snapshot().map((patch) => ({
      x: patch.x, y: patch.y, radius: patch.radius,
    }));
    for (const rocket of rockets) {
      if (!rocket.needsPost || rocket.shiftMode === 'still') {
        continue;
      }
      const mode = rocket.shiftMode;
      rocket.takePost(pickRocketPost({
        x: rocket.x,
        y: rocket.y,
        holdX: (GAME.width * 3) / 4,
        speed: rocket.stepSpeed,
        waitMs: rocket.postWaitMs,
        mode,
        longShift: rocket.longShift,
        recentY: rocket.recentPostY,
        heading: rocket.shiftHeading,
        mines,
        patches,
        others: rockets.filter((other) => other !== rocket).map((other) => other.stancePoint),
      }));
    }
  }

  private detonateNuclear(): void {
    this.callbacks.onFieldImpact?.({ kind: 'nuclear' });
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (!onScreen(unit)) {
        return;
      }
      // Крик на каждого солдата забил бы взрыв. Монеты всё равно начисляются.
      if (!unit.takes('nuclear')) {
        return;
      }
      const before = unit.hp;
      if (unit.hit(1_000_000)) {
        this.noteDealt('nuclear', before, true, unit);
        unit.kill();
        this.callbacks.onKill(unit.coinReward, unit.scoreReward);
      }
    });
    for (const obj of [...this.enemyShots.getChildren()]) {
      if (obj instanceof StrikeDrone && obj.active) {
        obj.destroy();
        this.callbacks.stats?.noteAirDown('drone');
      }
      if (obj instanceof HowitzerShell && obj.active) {
        obj.down();
      }
    }
  }

  tick(delta: number, allowFire: boolean, autoFire: boolean): void {
    if (allowFire) {
      this.handleFireInput(this.scene.input.activePointer, autoFire);
    }
    this.shiftRocketPosts();
    this.shiftAssaultLanes();
    this.shell.tick(delta);
    this.machineGun.tick(delta);
    this.laser.tick(delta);
    this.flame.tick(delta);
    this.salvo.tick(delta);
    this.machineGun.resolveHits();
    this.machineGun.cleanup();
    this.ricochet.resolve();
    this.snareOnWire(delta);
    this.checkBaseReach();
    this.clipCritBeam();
  }

  // Луч крита только рисует прицел. Длину до первой фигуры или края поля считает бой.
  private clipCritBeam(): void {
    const start = this.tank.critBeamStart();
    if (!start) {
      return;
    }
    const hitboxes: ShellHitbox<EnemyUnit | StrikeDrone | HowitzerShell>[] = [];
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (onScreen(unit)) {
        hitboxes.push(unitHitbox(unit));
      }
    }
    for (const shot of this.enemyShots.getChildren()) {
      if (shot instanceof StrikeDrone && shot.active) {
        hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: StrikeDrone.reach });
      }
      if (shot instanceof HowitzerShell && shot.active) {
        hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: HowitzerShell.reach });
      }
    }
    const beam = Tank.critLook.beam;
    const maxPx = typeof beam === 'number' && beam > 0
      ? beam
      : critBeamFieldReach(start.x, start.y, start.angle, 0, GAME.width, 0, GAME.bannerY);
    this.tank.setCritReach(critBeamReach(start.x, start.y, start.angle, maxPx, hitboxes));
  }

  captureFlameWall(): { points: { x: number; y: number }[]; left: number } | null {
    return this.flame.capture();
  }

  restoreFlameWall(saved: { points: { x: number; y: number }[]; left: number } | null): void {
    this.flame.restore(saved);
  }

  private flameTarget(unit: EnemyUnit): boolean {
    return unit.active && !unit.outOfCombat;
  }

  // Тот же разрыв, что у артиллерии: кадры, воронка, звук и тряска камеры.
  private detonateSalvo(x: number, y: number): void {
    ArtilleryAbility.effects.boom(this.scene, x, y);
    this.blastEnemies(x, y, RocketSalvo.shop.blastRadius, this.salvoDamage(), 'salvo');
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
        this.hurtEnemy(unit, this.wireDamage(), true, undefined, 'other', false, 'wire');
      }
    });
  }

  private checkBaseReach(): void {
    for (const obj of this.enemies.getChildren()) {
      const unit = obj as EnemyUnit;
      if (!unit.active || unit.outOfCombat || !unit.reachesBase) {
        continue;
      }
      if (this.meetsTank(unit) || unit.x <= EnemyUnit.baseReachX) {
        if (this.hitBase(unit)) {
          return;
        }
      }
    }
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
    source: DamageSource = 'tank',
  ): void {
    if (unit.outOfCombat || !unit.takes(strike)) {
      return;
    }
    const before = unit.hp;
    const slain = unit.hit(damage, wire, crit);
    this.noteDealt(source, before - unit.hp, slain, unit);
    if (slain) {
      this.playEnemyDeath(unit);
      unit.kill(blastAt);
      this.callbacks.onKill(unit.coinReward, unit.scoreReward);
    }
  }

  private noteDealt(source: DamageSource, dealt: number, killed: boolean, unit: EnemyUnit): void {
    this.callbacks.stats?.noteDamage(source, dealt, killed, EnemyFactory.kindOf(unit));
  }

  private hitBase(unit: EnemyUnit): boolean {
    if (unit instanceof AssaultInfantry) {
      this.effects.assaultExplosion.play();
    }
    unit.kill();
    // Касание тоже выбытие: награду не дают, в «убито» и свой вид оно входит.
    this.callbacks.stats?.noteKill(EnemyFactory.kindOf(unit));
    // Завеса забирает удар целиком: солдат всё равно сгорает о броню, здоровье базы стоит.
    if (this.wall.up()) {
      return false;
    }
    const amount = unit.touchDamage();
    this.callbacks.stats?.noteBaseHit('assault', amount);
    return this.callbacks.onBaseHit(amount);
  }

  private shellDamage(): number {
    return EnemyUnit.shellDamage + this.purchases.damageLevel + this.bonuses.damage;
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
    return this.shell.blastRadius();
  }

  // Дебаг читает это, чтобы подписать снаряд. На попадание подпись не влияет.
  protected shellPierces(shell: Phaser.Physics.Arcade.Image): boolean {
    return this.shell.pierces(shell);
  }

  dropPendingShot(): void {
    this.shell.dropPending();
  }
}
