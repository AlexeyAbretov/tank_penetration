// Полёт снаряда танка: выстрел, второй снаряд двойного выстрела, прошивка, разрыв, кассета и пятно зажигательного.
// Урон и награду начисляет бой: этот класс только ведёт снаряд и сообщает удар.
// Выстрел, прямое попадание, промах, распад кассеты и сбитый дрон он пишет в CombatStats.

import Phaser from 'phaser';
import { EnemyUnit, type Strike } from '@/entities/enemies/EnemyUnit';
import { FlyingEnemy } from '@/entities/enemies/FlyingEnemy';
import { HowitzerShell } from '@/entities/projectiles/HowitzerShell';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import { Tank } from '@/entities/tank/Tank';
import { GAME } from '@/gameConfig';
import { createShellBlast } from '@/gfx/particles';
import {
  createBloodSpray,
  createPierceSparks,
  emitBloodSpray,
  emitPierceSparks,
} from '@/gfx/pierceExit';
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
  specializationDamage,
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
  type SpecializationShot,
} from '@/specializations/specializationShot';
import type { WorldPoint } from '@/types/WorldPoint';
import type { CombatCallbacks } from './CombatCallbacks';
import type { CombatBonuses } from './combatBonuses';
import { IncendiaryPatches } from './IncendiaryPatches';
import { resolveShellHits, shellExit, type ShellHitbox } from './resolveShellHits';
import { blastReaches, projectileStep, unitHitbox } from './unitHit';

type ShellTarget = EnemyUnit | HowitzerShell;

// pierceLeft — сколько целей на пути ещё получат урон без взрыва, снаряд полетит дальше.
// passed — кого этот снаряд уже прошил. Повторно его не бьём и осколками того же разрыва не задеваем.
// piercedAny — была хотя бы одна прошивка: бронебойный тогда рвётся у края, если дальше никого нет.
// crit — один бросок на весь полёт: пробитие, прямое попадание и осколки.
// fire — один бросок зажигательного на весь полёт: пятно и поджог воздуха.
// split — один бросок распада на весь полёт: золотая картинка и осколки после разрыва.
type ShellFlight = {
  pierceLeft: number;
  passed: ShellTarget[];
  piercedAny: boolean;
  crit: boolean;
  fire: boolean;
  split: boolean;
  // Снаряд уже коснулся фигуры или дрона: уход с поля тогда не промах.
  touched: boolean;
  second: boolean;
};

// Осколок кассеты проходит первую цель, летит свой короткий путь за ней, рвётся своим радиусом и больше не распадается.
type CassetteShard = {
  sprite: Phaser.GameObjects.Image;
  angle: number;
  leftPx: number;
  speed: number;
  radius: number;
  crit: boolean;
  ignore: ShellTarget | null;
};

export type ShellHurt = (
  unit: EnemyUnit,
  damage: number,
  wire: boolean,
  blastAt: WorldPoint | undefined,
  strike: Strike,
  crit: boolean,
  source?: 'tank' | 'incendiary',
) => void;

export class ShellCombat {
  private readonly blast: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly bloodSpray: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly pierceSparks: Phaser.GameObjects.Particles.ParticleEmitter;
  readonly shells: Phaser.Physics.Arcade.Group;
  private readonly shellFlights = new Map<Phaser.Physics.Arcade.Image, ShellFlight>();
  // Второй снаряд ждёт 0,08 с после первого. Магазин это ожидание снимает.
  private pendingSecondShotMs = 0;
  private secondShotQueuedThisFrame = false;
  readonly cassetteShards: CassetteShard[] = [];
  readonly incendiaryPatches: IncendiaryPatches;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tank: Tank,
    private readonly enemies: Phaser.Physics.Arcade.Group,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly callbacks: CombatCallbacks,
    private readonly effects: BattleEffects,
    private readonly specializations: SpecializationBuild | undefined,
    private readonly hurt: ShellHurt,
    private readonly onBlast?: (x: number, y: number, radius: number) => void,
  ) {
    this.blast = createShellBlast(scene);
    this.bloodSpray = createBloodSpray(scene);
    this.pierceSparks = createPierceSparks(scene);
    this.shells = scene.physics.add.group();
    this.incendiaryPatches = new IncendiaryPatches(scene);
  }

  shoot(): void {
    const delay = shotReloadMs(
      Tank.fireDelayFor(this.purchases.fireRateLevel, this.bonuses.speedLevel),
      this.ownedSpecializations(),
    );
    const shot = this.tank.tryFire(this.purchases.fireRateLevel, this.bonuses.speedLevel, delay);
    if (shot) {
      this.fireShell(shot.x, shot.y, shot.angle, false);
      this.effects.tankShot.play();
      this.callbacks.onTankShot?.();
      this.queueSecondShot();
    }
  }

  // Тот же порядок, что раньше держал кадр боя: второй снаряд, полёт, осколки, пятно.
  tick(delta: number): void {
    this.tickPendingSecondShot(delta);
    this.tickShells();
    this.tickCassetteShards(delta);
    this.tickIncendiary(delta);
  }

  clear(): void {
    this.shells.clear(true, true);
    this.shellFlights.clear();
    this.dropPending();
    this.clearCassetteShards();
    this.incendiaryPatches.clear();
  }

  dropPending(): void {
    this.pendingSecondShotMs = 0;
    this.secondShotQueuedThisFrame = false;
  }

  // Снаряд и осколок за новым краем остаются на той же доле ширины.
  pullPast(scale: number, edge: number): void {
    this.scalePastEdge(this.shells, scale, edge);
    for (const shard of this.cassetteShards) {
      if (shard.sprite.active && shard.sprite.x > edge) {
        shard.sprite.x *= scale;
      }
    }
  }

  blastRadius(): number {
    return shotBlastRadius(
      Tank.blastRadiusFor(this.purchases.blastLevel + this.bonuses.blast),
      this.ownedSpecializations(),
    );
  }

  // Дебаг читает это, чтобы подписать снаряд. На попадание подпись не влияет.
  pierces(shell: Phaser.Physics.Arcade.Image): boolean {
    return (this.shellFlights.get(shell)?.pierceLeft ?? 0) > 0;
  }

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

  private detonateShell(
    shell: Phaser.Physics.Arcade.Image,
    x: number,
    y: number,
    direct?: ShellTarget,
    ground = true,
  ): void {
    if (!shell.active) {
      return;
    }

    const flight = this.shellFlights.get(shell);
    const passed = flight?.passed ?? [];
    const crit = flight?.crit === true;
    const fire = flight?.fire === true;
    const split = flight?.split === true;
    const angle = shell.rotation;
    this.shellFlights.delete(shell);
    shell.destroy();
    this.playBlast(x, y, crit);
    // Один удар на снаряд. Осколки взрыва второй раз не звенят.
    this.effects.impacts.play();

    const blastRadius = this.blastRadius();
    if (direct && !(direct instanceof HowitzerShell)) {
      if (!(direct instanceof FlyingEnemy)) {
        this.callbacks.markGround?.('shell', x, y, blastRadius);
        this.callbacks.onFieldImpact?.({ kind: 'blast', x, y, radius: blastRadius });
      }
      this.markTouched(flight);
      this.shellHit(direct, true, crit, fire);
    }

    if (blastRadius > 0) {
      (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
        if (unit === direct || passed.includes(unit) || !unit.active || unit.outOfCombat) {
          return;
        }
        if (blastReaches(unit, x, y, blastRadius)) {
          this.shellHit(unit, false, crit, fire);
        }
      });
      this.blastDrones(x, y, blastRadius);
      this.blastHowitzerShells(x, y, blastRadius, crit, 'blast', direct, passed);
    }

    this.splitCassette(x, y, angle, crit, split, direct);
    // Огонь остаётся только после удачного броска и наземного разрыва. Осколок кассеты землю не поджигает.
    this.leaveIncendiary(x, y, fire && ground && !(direct instanceof FlyingEnemy));
    this.onBlast?.(x, y, blastRadius);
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

  private howitzerDamage(kind: 'direct' | 'pierce' | 'blast' | 'fragment', crit: boolean): number {
    const hit = { vehicle: true, boss: true, crit };
    const raw = kind === 'fragment'
      ? fragmentHitRaw(this.shellDamage(), this.shot(), hit)
      : shellHitRaw(this.shellDamage(), this.shot(), { ...hit, direct: kind === 'direct' });
    return specializationDamage(raw);
  }

  private blastHowitzerShells(
    x: number,
    y: number,
    radius: number,
    crit: boolean,
    kind: 'blast' | 'fragment',
    direct: ShellTarget | undefined,
    excluded: readonly ShellTarget[],
  ): void {
    const damage = this.howitzerDamage(kind, crit);
    for (const obj of [...this.enemyShots.getChildren()]) {
      if (!(obj instanceof HowitzerShell) || !obj.active || obj === direct || excluded.includes(obj)) {
        continue;
      }
      if (Phaser.Math.Distance.Between(x, y, obj.x, obj.y) <= radius) {
        obj.hurt(damage);
      }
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
    this.callbacks.stats?.noteAirDown('drone');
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
      const step = projectileStep(shell);
      // Предыдущий снаряд мог сдвинуть или уничтожить цель. При равном входе юниты идут раньше дронов.
      const hitboxes: ShellHitbox<EnemyUnit | StrikeDrone | HowitzerShell>[] = [];
      for (const unit of units) {
        if (unit.active && !unit.outOfCombat && !flight?.passed.includes(unit)) {
          hitboxes.push(unitHitbox(unit));
        }
      }
      for (const shot of shots) {
        if (shot instanceof StrikeDrone && shot.active) {
          hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: StrikeDrone.reach });
        }
        if (shot instanceof HowitzerShell && shot.active && !flight?.passed.includes(shot)) {
          hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: HowitzerShell.reach });
        }
      }

      for (const { target, along } of resolveShellHits(step, hitboxes)) {
        if (flight && flight.pierceLeft > 0) {
          flight.pierceLeft -= 1;
          flight.piercedAny = true;
          this.markTouched(flight);
          if (target instanceof StrikeDrone) {
            const box = { target, x: target.x, y: target.y, radius: StrikeDrone.reach };
            this.downDrone(target, true);
            this.sprayPierceExit(step, box, true, shell.rotation);
          } else if (target instanceof HowitzerShell) {
            const box = { target, x: target.x, y: target.y, radius: HowitzerShell.reach };
            flight.passed.push(target);
            target.hurt(this.howitzerDamage('pierce', flight.crit));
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
          this.markTouched(flight);
          this.downDrone(target, false);
          this.detonateShell(shell, x, y, undefined, false);
        } else if (target instanceof HowitzerShell) {
          const x = step.x0 + (step.x1 - step.x0) * along;
          const y = step.y0 + (step.y1 - step.y0) * along;
          this.markTouched(flight);
          target.hurt(this.howitzerDamage('direct', flight?.crit === true));
          this.detonateShell(shell, x, y, target, false);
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
          if (!flight?.touched) {
            this.callbacks.stats?.noteTankMiss();
          }
          this.shellFlights.delete(shell);
          shell.destroy();
        }
      }
    }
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
      this.hurt(hit.unit, hit.damage, false, undefined, 'shell', false, 'incendiary');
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
    if (!unit.active || unit.outOfCombat) {
      return false;
    }
    // Воздух не берёт other: горение от снаряда они принимают как удар shell.
    return unit.takes('other') || (unit instanceof FlyingEnemy && unit.takes('shell'));
  }

  // Пятно на земле воздух не берёт: вертолёт и дрономатка горят только от попадания снаряда.
  private incendiaryCovers(unit: EnemyUnit, patch: { x: number; y: number; radius: number }): boolean {
    return !(unit instanceof FlyingEnemy) && blastReaches(unit, patch.x, patch.y, patch.radius);
  }

  // Пехота и суперсолдат дают кровь с прямоугольника тела. Техника — искры с фигуры попадания.
  private pierceSprayBox(unit: EnemyUnit): ShellHitbox<EnemyUnit> {
    if (unit.mechanical()) {
      return unitHitbox(unit);
    }
    const body = unit.body as Phaser.Physics.Arcade.Body | null;
    if (!body || body.width <= 0 || body.height <= 0) {
      return unitHitbox(unit);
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
    box: ShellHitbox<EnemyUnit | StrikeDrone | HowitzerShell>,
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

  // Кровь садится на дальнюю грань тела, даже если фигура попадания шире торса.
  private bodyRearExit(
    step: { x0: number; y0: number; x1: number; y1: number },
    box: ShellHitbox<EnemyUnit | StrikeDrone | HowitzerShell>,
    travelFallback: number,
  ): { x: number; y: number; travel: number } | null {
    const rect = 'left' in box
      ? box
      : 'rects' in box
        ? box.rects.reduce((hull, part) => ({
          left: Math.min(hull.left, part.left),
          top: Math.min(hull.top, part.top),
          right: Math.max(hull.right, part.right),
          bottom: Math.max(hull.bottom, part.bottom),
        }))
        : null;
    if (!rect) {
      return null;
    }
    const dx = step.x1 - step.x0;
    const dy = step.y1 - step.y0;
    const travel = dx === 0 && dy === 0 ? travelFallback : Math.atan2(dy, dx);
    const y = Math.min(rect.bottom, Math.max(rect.top, step.y0));
    return {
      x: Math.cos(travel) >= 0 ? rect.right : rect.left,
      y,
      travel,
    };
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

  // Прошивка, прямое попадание и осколки берут один крит полёта. Нулевой удар не рисует.
  private hurtShell(unit: EnemyUnit, direct: boolean, crit: boolean, fire: boolean): void {
    const raw = shellHitRaw(this.shellDamage(), this.shot(), {
      direct,
      vehicle: unit.mechanical(),
      boss: unit.bossPhase !== undefined,
      crit,
    });
    const damage = specializationDamage(raw);
    if (damage <= 0) {
      return;
    }
    this.hurt(unit, damage, false, undefined, 'shell', crit, 'tank');
    if (fire) {
      this.igniteAir(unit);
    }
  }

  private shellKnockback(): number {
    return Tank.knockbackPxFor(this.purchases.knockbackLevel, this.bonuses.knockback);
  }

  // Один бросок крита на весь полёт снаряда.
  private rollCrit(): boolean {
    return rollChance(this.shot().critChance);
  }

  // Второй снаряд двойного выстрела. Шанс ранга, отдельно от перезарядки.
  private rollSecondShot(): boolean {
    return rollChance(this.shot().secondChance);
  }

  // Один бросок распада на весь полёт снаряда. Картинка и осколки берут тот же бросок.
  private rollCassetteSplit(): boolean {
    return rollChance(this.shot().splitChance);
  }

  // Один бросок зажигательного на весь полёт снаряда.
  private rollIncendiary(): boolean {
    return rollChance(this.shot().fireChance);
  }

  // Фугас меняет каждый снаряд сборки. Картинка берёт уже готовый признак.
  private heShell(): boolean {
    return this.ownedSpecializations().some((slot) => slot.id === 'he');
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

  // Свечение светится режимом ADD. Болванка — обычная картинка: ADD выбелил бы металл.
  // Крит, огонь и пробитие уже брошены: картинка показывает тот же полёт, который потом ударит, подожжёт или прошьёт.
  // Удачный распад, фугас и удачное пробитие держат свою болванку на обычном полёте. Крит и огонь её перекрывают.
  private paintShell(
    sprite: Phaser.GameObjects.Image,
    scale = 1,
    crit = false,
    fire = false,
    he = false,
    ap = false,
    cassette = false,
  ): void {
    const look = Tank.shellSprite(this.scene, crit, fire, he, ap, cassette);
    sprite.setDepth(15);
    sprite.setBlendMode(look.glow ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    sprite.setScale(look.scale * scale);
  }

  private fireShell(x: number, y: number, angle: number, second: boolean): void {
    const crit = this.rollCrit();
    const fire = this.rollIncendiary();
    const he = this.heShell();
    const split = this.rollCassetteSplit();
    const shot = this.shot();
    const pierceLeft = pierceLeftForShot(shot);
    this.callbacks.stats?.noteTankShot({ second, crit, pierce: pierceLeft > 0 });
    // Латунная картинка только если этот снаряд прошьёт первую цель.
    const ap = pierceLeft > 0;
    const look = Tank.shellSprite(this.scene, crit, fire, he, ap, split);
    const shell = this.scene.physics.add.image(x, y, look.key);
    this.shells.add(shell);
    this.shellFlights.set(shell, {
      pierceLeft,
      passed: [],
      piercedAny: false,
      crit,
      fire,
      split,
      touched: false,
      second,
    });
    this.paintShell(shell, 1, crit, fire, he, ap, split);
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
    this.secondShotQueuedThisFrame = true;
  }

  private tickPendingSecondShot(delta: number): void {
    // В кадре нажатия delta прошла до первого выстрела.
    if (this.secondShotQueuedThisFrame) {
      this.secondShotQueuedThisFrame = false;
      return;
    }
    if (!(this.pendingSecondShotMs > 0)) {
      return;
    }
    this.pendingSecondShotMs = Math.max(0, this.pendingSecondShotMs - delta);
    if (this.pendingSecondShotMs > 0 || this.tank.isDead) {
      return;
    }
    const muzzle = this.tank.currentMuzzle();
    const angle = muzzle.angle + spreadOffset(this.shot().spreadDeg);
    this.fireShell(muzzle.x, muzzle.y, angle, true);
    this.effects.tankShot.play();
  }

  private markTouched(flight: ShellFlight | undefined): void {
    if (!flight || flight.touched) {
      return;
    }
    flight.touched = true;
    this.callbacks.stats?.noteTankHit();
  }

  // Распад только у основного разрыва. Осколок снова не делится и землю кампании не метит.
  private splitCassette(
    x: number,
    y: number,
    angle: number,
    crit: boolean,
    split: boolean,
    direct?: ShellTarget,
  ): void {
    const shot = this.shot();
    if (shot.fragmentCount <= 0 || !split) {
      return;
    }
    this.callbacks.stats?.noteCassetteSplit();
    const speed = Tank.shellSpeedFor(this.purchases.flightLevel, this.bonuses.flightLevel);
    const he = this.heShell();
    for (const fan of cassetteFanAngles(shot.fragmentCount, angle)) {
      // Осколок не пробивает: латунную картинку бронебойного он не берёт.
      const sprite = this.scene.add.image(x, y, Tank.shellSprite(this.scene, crit, false, he, false, true).key);
      this.paintShell(sprite, 0.55, crit, false, he, false, true);
      sprite.setRotation(fan);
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
  private cassetteClearPx(x: number, y: number, angle: number, direct?: ShellTarget): number {
    if (!direct) {
      return 0;
    }
    const exit = shellExit<ShellTarget>(
      { x0: x, y0: y, x1: x + Math.cos(angle), y1: y + Math.sin(angle) },
      direct instanceof HowitzerShell
        ? { target: direct, x: direct.x, y: direct.y, radius: HowitzerShell.reach }
        : unitHitbox(direct),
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

      const hitboxes: ShellHitbox<EnemyUnit | StrikeDrone | HowitzerShell>[] = [];
      for (const unit of units) {
        if (unit.active && !unit.outOfCombat && unit !== shard.ignore) {
          hitboxes.push(unitHitbox(unit));
        }
      }
      for (const shot of shots) {
        if (shot instanceof StrikeDrone && shot.active) {
          hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: StrikeDrone.reach });
        }
        if (shot instanceof HowitzerShell && shot.active && shot !== shard.ignore) {
          hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: HowitzerShell.reach });
        }
      }
      const hit = resolveShellHits({ x0, y0, x1, y1 }, hitboxes)[0];
      if (hit) {
        const hx = x0 + (x1 - x0) * hit.along;
        const hy = y0 + (y1 - y0) * hit.along;
        if (hit.target instanceof StrikeDrone) {
          this.downDrone(hit.target, false);
          this.detonateCassetteShard(shard, hit.target.x, hit.target.y);
        } else if (hit.target instanceof HowitzerShell) {
          const { x, y } = hit.target;
          hit.target.hurt(this.howitzerDamage('fragment', shard.crit));
          this.detonateCassetteShard(shard, x, y, hit.target);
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
    direct?: ShellTarget,
  ): void {
    this.playBlast(x, y, shard.crit, shard.radius);
    if (direct && !(direct instanceof HowitzerShell)) {
      this.shardHit(direct, true, shard.crit);
    }
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (unit === direct || unit === shard.ignore || !unit.active || unit.outOfCombat) {
        return;
      }
      if (blastReaches(unit, x, y, shard.radius)) {
        this.shardHit(unit, false, shard.crit);
      }
    });
    this.blastDrones(x, y, shard.radius);
    this.blastHowitzerShells(x, y, shard.radius, shard.crit, 'fragment', direct, shard.ignore ? [shard.ignore] : []);
    this.onBlast?.(x, y, shard.radius);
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
    const damage = specializationDamage(raw);
    this.hurt(unit, damage, false, undefined, 'shell', crit, 'tank');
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
