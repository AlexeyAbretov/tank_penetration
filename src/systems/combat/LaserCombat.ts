// Лазерная установка одного боя: очередь лучей и выбор воздушной цели.
// Ракету и ударный дрон сбивает сам луч. Урон по врагу этот класс не наносит.
// Очередь и сбитую цель лазер пишет в CombatStats.

import Phaser from 'phaser';
import { LaserDefense } from '@/entities/LaserDefense';
import { AirShot } from '@/entities/projectiles/AirShot';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import { airBurstAt } from '@/gfx/airBurst';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from './combatBonuses';

export class LaserCombat {
  private cooldown = 0;
  // Сколько лучей ещё осталось в текущей очереди. 0 — очередь не начата.
  private burstLeft = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly effects: BattleEffects,
    private readonly live: () => boolean,
    private readonly stats?: {
      noteLaserBurst(): void;
      noteLaserDown(target: 'rocket' | 'drone'): void;
    },
  ) {}

  // Очередь лучей. Между лучами короткая пауза, после последнего — перезарядка установки.
  // Магазин очков укорачивает её до 1 с.
  // Каждый луч берёт другую ракету, которая уже летит minFlightMs: предыдущая уже сбита.
  // Пока очередь не начата, пустое небо перезарядку не тратит. Пустой слот уже начатой очереди проходит молча.
  tick(delta: number): void {
    const laser = this.purchases.laser;
    if (!laser) {
      return;
    }
    this.cooldown = Math.max(0, this.cooldown - delta);
    if (this.cooldown > 0 || !this.live()) {
      return;
    }
    const target = this.randomAirTarget();
    if (this.burstLeft <= 0) {
      if (!target) {
        return;
      }
      this.burstLeft = this.bonuses.laserShots;
      this.stats?.noteLaserBurst();
    }
    if (target) {
      this.shoot(laser, target);
    }
    this.burstLeft -= 1;
    this.cooldown = this.burstLeft > 0 ? LaserDefense.burstGap : this.bonuses.laserIntervalMs;
  }

  // Ракета или ударный дрон, которые уже летят minFlightMs.
  randomAirTarget(): AirShot | null {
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

  private shoot(laser: LaserDefense, target: AirShot): void {
    const x = target.x;
    const y = target.y;
    laser.fireAt(x, y);
    this.effects.laserShot.play();
    target.destroy();
    if (target instanceof StrikeDrone) {
      StrikeDrone.burstAt(this.scene, x, y);
      this.stats?.noteLaserDown('drone');
      return;
    }
    airBurstAt(this.scene, x, y);
    this.effects.rocketBurst.play();
    this.stats?.noteLaserDown('rocket');
  }
}
