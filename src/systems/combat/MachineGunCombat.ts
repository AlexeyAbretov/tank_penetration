// Пулемёт башни одного боя: очередь, полёт пуль и попадания.
// Очередь ждёт врага в кадре. Урон начисляет бой. Попадания проверяются позже выстрела: между ними идут лазер, огнемёт и РСЗО.
// Выстрел, попадание по врагу и сбитый дрон пулемёт пишет в CombatStats. Сбитый дрон в попадания не входит.

import Phaser from 'phaser';
import { MachineGun } from '@/entities/MachineGun';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { HowitzerShell } from '@/entities/projectiles/HowitzerShell';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import { GAME } from '@/gameConfig';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from './combatBonuses';
import { hitAlong, onScreen, projectileStep, reachAlong } from './unitHit';

export class MachineGunCombat {
  private readonly shots: Phaser.Physics.Arcade.Group;
  private cooldown = 0;
  // Сколько пуль ещё осталось в текущей очереди. 0 — очередь не начата.
  private burstLeft = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: Phaser.Physics.Arcade.Group,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly effects: BattleEffects,
    private readonly hurt: (unit: EnemyUnit, damage: number) => void,
    private readonly live: () => boolean,
    private readonly stats?: { noteMgShot(): void; noteMgHit(): void; noteAirDown(target: 'drone'): void },
  ) {
    this.shots = scene.physics.add.group();
  }

  // Очередь вдоль ствола. Между пулями короткая пауза, после последней — перезарядка.
  // Без покупок это 3 с. Магазины укорачивают её до 0,20 с.
  tick(delta: number): void {
    const mg = this.purchases.machineGun;
    if (!mg) {
      return;
    }
    this.cooldown = Math.max(0, this.cooldown - delta);
    if (this.cooldown > 0 || !this.live()) {
      return;
    }
    // Пока враг ещё не вошёл в кадр, очередь не начинается и уже начатая ждёт.
    if (!this.hasOnScreenEnemy()) {
      return;
    }
    if (this.burstLeft <= 0) {
      this.burstLeft = this.bonuses.mgBullets;
    }
    this.burstLeft -= 1;
    const shot = mg.muzzle();
    this.fireBullet(shot.x, shot.y, shot.angle);
    this.stats?.noteMgShot();
    mg.dropCasing();
    this.effects.tankMgShot.play();
    this.cooldown = this.burstLeft > 0
      ? MachineGun.burstGap
      : MachineGun.fireDelayFor(this.purchases.mgFireRateLevel, this.bonuses.mgSpeedLevel);
  }

  resolveHits(): void {
    const bullets = this.shots.getChildren() as Phaser.Physics.Arcade.Image[];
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
      let slug: HowitzerShell | null = null;
      let slugAlong = Infinity;
      for (const obj of this.enemyShots.getChildren()) {
        if (obj instanceof StrikeDrone && obj.active) {
          const at = reachAlong(step, obj.x, obj.y, StrikeDrone.reach);
          if (at !== null && at < droneAlong) {
            droneAlong = at;
            drone = obj;
          }
        }
        if (obj instanceof HowitzerShell && obj.active) {
          const at = reachAlong(step, obj.x, obj.y, HowitzerShell.reach);
          if (at !== null && at < slugAlong) {
            slugAlong = at;
            slug = obj;
          }
        }
      }
      if (!struck && !drone && !slug) {
        continue;
      }
      bullet.destroy();
      if (drone && (struck === null || droneAlong <= along) && (slug === null || droneAlong <= slugAlong)) {
        StrikeDrone.burstAt(this.scene, drone.x, drone.y);
        drone.destroy();
        this.stats?.noteAirDown('drone');
        continue;
      }
      if (slug && (struck === null || slugAlong <= along)) {
        slug.hurt(this.damage());
        this.effects.impacts.play();
        continue;
      }
      // Пуля долетела до фигуры попадания.
      this.effects.impacts.play();
      this.stats?.noteMgHit();
      this.hurt(struck as EnemyUnit, this.damage());
    }
  }

  cleanup(): void {
    this.shots.getChildren().forEach((obj) => {
      const bullet = obj as Phaser.Physics.Arcade.Image;
      if (bullet.x > GAME.width + 40 || bullet.x < 0 || bullet.y < 0 || bullet.y > GAME.bannerY) {
        bullet.destroy();
      }
    });
  }

  clear(): void {
    this.shots.clear(true, true);
    this.burstLeft = 0;
  }

  pullPast(scale: number, edge: number): void {
    for (const obj of this.shots.getChildren()) {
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

  private hasOnScreenEnemy(): boolean {
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (onScreen(unit)) {
        return true;
      }
    }
    return false;
  }

  private fireBullet(x: number, y: number, angle: number): void {
    const bullet = this.scene.physics.add.image(x, y, MachineGun.textureKey);
    this.shots.add(bullet);
    bullet.setDepth(14);
    bullet.setBlendMode(Phaser.BlendModes.ADD);
    bullet.setRotation(angle);
    const speed = MachineGun.bulletSpeedFor(this.purchases.mgFlightLevel, this.bonuses.mgFlightLevel);
    bullet.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setCircle(6);
  }

  private damage(): number {
    return MachineGun.shop.damage + this.purchases.mgDamageLevel + this.bonuses.mgDamage;
  }
}
