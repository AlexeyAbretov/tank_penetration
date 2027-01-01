// Кассета выпускает веер при основном разрыве и ведёт каждый осколок до попадания или конца пути.
import Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { HowitzerShell } from '@/entities/projectiles/HowitzerShell';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import { Tank } from '@/entities/tank/Tank';
import {
  CASSETTE_FLIGHT_MAX_PX,
  CASSETTE_FLIGHT_MIN_PX,
  cassetteFanAngles,
} from '@/specializations/specializationRules';
import type { SpecializationShot } from '@/specializations/specializationShot';
import { GAME } from '@/gameConfig';
import type { CombatCallbacks } from './CombatCallbacks';
import { resolveShellHits, shellExit } from './resolveShellHits';
import { shellTargets, type ShellTarget } from './shellTargets';
import { blastReaches, unitHitbox } from './unitHit';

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

// Общие с основным снарядом эффекты и попадания используют текущие покупки и специализации.
type CassetteImpacts = {
  paint(sprite: Phaser.GameObjects.Image, crit: boolean, he: boolean): void;
  playBlast(x: number, y: number, crit: boolean, radius: number): void;
  hit(unit: EnemyUnit, crit: boolean): void;
  downDrone(drone: StrikeDrone): void;
  howitzerDamage(crit: boolean): number;
  blastShots(x: number, y: number, radius: number, crit: boolean, direct: ShellTarget | undefined, ignore: ShellTarget | null): void;
  onBlast?: (x: number, y: number, radius: number) => void;
};

export class CassetteCombat {
  private readonly shards: CassetteShard[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: Phaser.Physics.Arcade.Group,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly callbacks: Pick<CombatCallbacks, 'stats'>,
    private readonly impacts: CassetteImpacts,
  ) {}

  pullPast(scale: number, edge: number): void {
    for (const shard of this.shards) {
      if (shard.sprite.active && shard.sprite.x > edge) {
        shard.sprite.x *= scale;
      }
    }
  }

  // Распад только у основного разрыва. Осколок снова не делится и землю кампании не метит.
  split(
    x: number,
    y: number,
    angle: number,
    crit: boolean,
    shot: SpecializationShot,
    speed: number,
    he: boolean,
    direct?: ShellTarget,
  ): void {
    if (shot.fragmentCount <= 0) {
      return;
    }
    this.callbacks.stats?.noteCassetteSplit();
    for (const fan of cassetteFanAngles(shot.fragmentCount, angle)) {
      // Осколок не пробивает: латунную картинку бронебойного он не берёт.
      const sprite = this.scene.add.image(x, y, Tank.shellSprite(this.scene, crit, false, he, false, true).key);
      this.impacts.paint(sprite, crit, he);
      sprite.setRotation(fan);
      this.shards.push({
        sprite,
        angle: fan,
        // Сначала выход из первой цели: иначе на длинном корпусе осколок рвётся внутри неё.
        leftPx: this.clearancePx(x, y, fan, direct)
          + Phaser.Math.FloatBetween(CASSETTE_FLIGHT_MIN_PX, CASSETTE_FLIGHT_MAX_PX),
        speed,
        radius: shot.fragmentRadius,
        crit,
        ignore: direct ?? null,
      });
    }
  }

  // Первая цель уже получила основной разрыв. Осколок проходит её фигуру, свой короткий путь считает за ней.
  private clearancePx(x: number, y: number, angle: number, direct?: ShellTarget): number {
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

  tick(delta: number): void {
    if (!this.shards.length) {
      return;
    }
    const units = this.enemies.getChildren() as EnemyUnit[];
    const shots = this.enemyShots.getChildren();
    for (const shard of [...this.shards]) {
      if (!shard.sprite.active) {
        this.remove(shard);
        continue;
      }
      const stepPx = Math.min(shard.leftPx, shard.speed * (delta / 1000));
      const x0 = shard.sprite.x;
      const y0 = shard.sprite.y;
      const x1 = x0 + Math.cos(shard.angle) * stepPx;
      const y1 = y0 + Math.sin(shard.angle) * stepPx;
      shard.sprite.setPosition(x1, y1);
      shard.leftPx -= stepPx;

      const hitboxes = shellTargets(units, shots, (target) => target === shard.ignore);
      const hit = resolveShellHits({ x0, y0, x1, y1 }, hitboxes)[0];
      if (hit) {
        const hx = x0 + (x1 - x0) * hit.along;
        const hy = y0 + (y1 - y0) * hit.along;
        if (hit.target instanceof StrikeDrone) {
          this.impacts.downDrone(hit.target);
          this.detonate(shard, hit.target.x, hit.target.y);
        } else if (hit.target instanceof HowitzerShell) {
          const { x, y } = hit.target;
          hit.target.hurt(this.impacts.howitzerDamage(shard.crit));
          this.detonate(shard, x, y, hit.target);
        } else {
          this.detonate(shard, hx, hy, hit.target);
        }
        continue;
      }

      if (shard.leftPx <= 0 || x1 > GAME.width + 40 || x1 < 0 || y1 < 0 || y1 > GAME.bannerY) {
        this.detonate(shard, x1, y1);
      }
    }
  }

  private detonate(
    shard: CassetteShard,
    x: number,
    y: number,
    direct?: ShellTarget,
  ): void {
    this.impacts.playBlast(x, y, shard.crit, shard.radius);
    if (direct && !(direct instanceof HowitzerShell)) {
      this.impacts.hit(direct, shard.crit);
    }
    (this.enemies.getChildren() as EnemyUnit[]).forEach((unit) => {
      if (unit === direct || unit === shard.ignore || !unit.active || unit.outOfCombat) {
        return;
      }
      if (blastReaches(unit, x, y, shard.radius)) {
        this.impacts.hit(unit, shard.crit);
      }
    });
    this.impacts.blastShots(x, y, shard.radius, shard.crit, direct, shard.ignore);
    this.impacts.onBlast?.(x, y, shard.radius);
    this.remove(shard);
  }

  private remove(shard: CassetteShard): void {
    const index = this.shards.indexOf(shard);
    if (index >= 0) {
      this.shards.splice(index, 1);
    }
    if (shard.sprite.active) {
      shard.sprite.destroy();
    }
  }

  clear(): void {
    for (const shard of [...this.shards]) {
      this.remove(shard);
    }
  }
}
