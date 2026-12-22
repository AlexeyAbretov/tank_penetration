// Оружие танка и построек, попадания, урон и награды одного боя. Выбор целей способностей отдаёт AbilityAim. Полёт снаряда танка ведёт ShellCombat.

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
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { AssaultInfantry } from '@/entities/enemies/AssaultInfantry';
import { EnemyUnit, type Strike } from '@/entities/enemies/EnemyUnit';
import { AirShot } from '@/entities/projectiles/AirShot';
import { EnemyShot } from '@/entities/projectiles/EnemyShot';
import { Rocket } from '@/entities/projectiles/Rocket';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import { Tank } from '@/entities/tank/Tank';
import { GAME } from '@/gameConfig';
import { airBurstAt } from '@/gfx/airBurst';
import { craterReach } from '@/gfx/craters';
import { playBoom } from '@/sounds/BoomSounds';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { SpecializationBuild } from '@/specializations/specializationBuild';
import type { WorldPoint } from '@/types/WorldPoint';
import type { CombatCallbacks } from './CombatCallbacks';
import type { CombatPort } from './CombatPort';
import type { CombatBonuses } from './combatBonuses';
import { AbilityAim } from './AbilityAim';
import { BattleAbilities } from './BattleAbilities';
import { BurnSystem } from './BurnSystem';
import { FlameCombat } from './FlameCombat';
import { ShellCombat } from './ShellCombat';
import {
  hitAlong,
  hullOverlapsStrip,
  inBlast,
  onScreen,
  projectileStep,
  reachAlong,
} from './unitHit';

export class CombatSystem implements CombatPort {
  private readonly shell: ShellCombat;
  // Дебаг читает группу снарядов. Сам полёт ведёт ShellCombat.
  protected get shells(): Phaser.Physics.Arcade.Group {
    return this.shell.shells;
  }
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
  private readonly burns: BurnSystem;
  private readonly flame: FlameCombat;
  readonly abilities: BattleAbilities;
  private readonly mines: MinesAbility;
  private readonly nuclear: NuclearAbility;
  private readonly bomber: BomberAbility;
  private readonly wall: EnergyWall;
  // Кого башня держит при автонаведении. Ближний новичок не перебивает, пока этот жив.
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
    this.mgShots = scene.physics.add.group();
    this.wall = new EnergyWall(scene);
    const wallX = BarbedWire.bounds.face + EnergyWall.ahead;
    const aim = new AbilityAim(
      tank, enemies, enemyShots, purchases, bonuses, callbacks,
      () => this.nuclear.falling,
    );
    this.mines = new MinesAbility(
      scene, purchases, bonuses, () => aim.mineKeepOut(), (mine) => aim.stepsOn(mine),
      (x, y) => this.blastEnemies(x, y, Mines.shop.blastRadius, this.minesDamage()),
    );
    this.nuclear = new NuclearAbility(
      scene, purchases, bonuses, () => this.detonateNuclear(), () => aim.shouldDropNuclear(),
    );
    this.bomber = new BomberAbility(
      scene, purchases, bonuses, EnergyWall.outerFace(wallX), (automatic) => aim.bomberHeight(automatic),
      (x, y) => this.blastEnemies(x, y, BomberStrike.shop.blastRadius, this.bomberDamage()),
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
    );
    this.abilities = new BattleAbilities(scene.input.keyboard, {
      artillery: new ArtilleryAbility(
        scene, purchases, bonuses, () => Math.ceil(BarbedWire.bounds.face + craterReach()),
        (x, y) => this.blastEnemies(x, y, artilleryRules.blastRadius, this.artilleryDamage()),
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
        (unit, damage) => this.hurtEnemy(unit, damage),
        (center, width) => this.callbacks.onFieldImpact?.({ kind: 'napalm', center, width }),
      ),
    }, () => this.purchases.ownedAbilities(), (id) => this.acceptAbilityRequest(id));
    this.burns = new BurnSystem(scene);
    this.flame = new FlameCombat(
      scene, enemies, purchases, bonuses, this.burns, callbacks,
      (unit, damage) => this.hurtEnemy(unit, damage),
      () => this.weaponLive('flame'),
    );
    this.shell = new ShellCombat(
      scene, tank, enemies, enemyShots, purchases, bonuses, callbacks, effects, specializations,
      (unit, damage, wire, blastAt, strike, crit) => this.hurtEnemy(unit, damage, wire, blastAt, strike, crit),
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
    this.shell.clear();
    this.mgShots.clear(true, true);
    this.mgBurstLeft = 0;
    this.flame.stop();
    this.burns.clear();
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
    this.shell.shoot();
  }

  protected handleFireInput(pointer: Phaser.Input.Pointer, autoFire: boolean): void {
    if (autoFire || pointer.leftButtonDown()) {
      this.shoot();
    }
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

  private blastEnemies(x: number, y: number, radius: number, damage: number): void {
    this.callbacks.onFieldImpact?.({ kind: 'blast', x, y, radius });
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (!unit.active || unit.outOfCombat) {
        return;
      }
      if (inBlast(unit, x, y, radius)) {
        this.hurtEnemy(unit, damage, false, { x, y });
      }
    });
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
    this.callbacks.onFieldImpact?.({ kind: 'nuclear' });
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (!onScreen(unit)) {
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

  tick(delta: number, allowFire: boolean, autoFire: boolean): void {
    if (allowFire) {
      this.handleFireInput(this.scene.input.activePointer, autoFire);
    }
    this.shell.tick(delta);
    this.tickMachineGun(delta);
    this.tickLaser(delta);
    this.flame.tick(delta);
    this.tickSalvo(delta);
    this.resolveMgHits();
    this.cleanupMgShots();
    this.resolveRicochetHits();
    this.snareOnWire(delta);
    this.checkBaseReach();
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

  captureFlameWall(): { points: { x: number; y: number }[]; left: number } | null {
    return this.flame.capture();
  }

  restoreFlameWall(saved: { points: { x: number; y: number }[]; left: number } | null): void {
    this.flame.restore(saved);
  }

  private flameTarget(unit: EnemyUnit): boolean {
    return unit.active && !unit.outOfCombat;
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
      const step = projectileStep(bullet);
      let struck: EnemyUnit | null = null;
      let along = Infinity;
      for (const unit of units) {
        if (!unit.active || unit.outOfCombat) {
          continue;
        }
        const at = hitAlong(step, unit, unit.mgReach());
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
        const at = reachAlong(step, obj.x, obj.y, StrikeDrone.reach);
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
      const step = projectileStep(shot);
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
        if (hitAlong(step, unit, unit.shellRadius()) === null) {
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
