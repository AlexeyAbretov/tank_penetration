// Выбор целей способностей и условия их автопуска.
// Урон, награды и сами эффекты остаются у боя: этот класс только смотрит поле.

import Phaser from 'phaser';
import { ArtilleryAbility } from '@/abilities/artillery/ArtilleryAbility';
import { artilleryRules } from '@/abilities/artillery/artilleryRules';
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { Mines, type MineKeepOut, type PlantedMine } from '@/abilities/mines/Mines';
import { BarbedWire } from '@/entities/BarbedWire';
import { Btr } from '@/entities/enemies/Btr';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { HeavyTank } from '@/entities/enemies/HeavyTank';
import { PickupTruck } from '@/entities/enemies/pickup/PickupTruck';
import { AirShot } from '@/entities/projectiles/AirShot';
import { Tank } from '@/entities/tank/Tank';
import { craterHalfHeight, craterReach } from '@/gfx/craters';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { WorldPoint } from '@/types/WorldPoint';
import type { CombatBonuses } from './combatBonuses';
import type { CombatCallbacks } from './CombatCallbacks';
import { hullGapX, onScreen } from './unitHit';

export class AbilityAim {
  constructor(
    private readonly tank: Tank,
    private readonly enemies: Phaser.Physics.Arcade.Group,
    private readonly enemyShots: Phaser.Physics.Arcade.Group,
    private readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly callbacks: CombatCallbacks,
    private readonly nuclearFalling: () => boolean,
  ) {}

  // Место одного живого врага. Пушка проводит через него прямую и дальше эту точку не спрашивает.
  // Автолуч берёт врага, через которого прямая накроет больше живых.
  ionMark(automatic = false): WorldPoint | null {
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
    const visible = alive.filter((unit) => onScreen(unit) && unit.hp > 0);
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

  shouldDropNuclear(): boolean {
    const critical = this.callbacks.baseHealthRatio() < 0.3;
    let count = 0;
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!onScreen(unit) || unit.hp <= 0) continue;
      count++;
      if (count >= 20 || (critical && (count >= 5 || unit.bossPhase !== undefined))) return true;
    }
    return false;
  }

  shouldPulseEmp(): boolean {
    // В порядке ABILITY_IDS бомба уже могла стартовать в этом кадре.
    // После удара считаем уцелевших заново, даже если облако ещё видно.
    if (this.nuclearFalling()) return false;
    let count = 0;
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!onScreen(unit) || unit.hp <= 0) continue;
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

  // Высота — случайный живой. Пустое поле берёт случайную высоту в той же полосе.
  // Автопролёт берёт высоту самой плотной наземной линии. Воздух бомбы не берут.
  bomberHeight(automatic = false): number {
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

  shouldFireArtillery(): boolean {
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

  shouldFireIon(): boolean {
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

  shouldFlyBomber(): boolean {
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

  // Полоса корпуса на всю высоту поля: мина не садится ни на танк, ни выше или ниже него.
  // Проволока добавляется, только когда она уже куплена. Отступ — половина корпуса мины.
  mineKeepOut(): MineKeepOut[] {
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
  stepsOn(mine: PlantedMine): boolean {
    const pad = Mines.footprint;
    return (this.enemies.getChildren() as EnemyUnit[]).some((unit) => {
      if (!unit.active || unit.outOfCombat) {
        return false;
      }
      const dx = hullGapX(unit, mine.x);
      const dy = Math.abs(unit.y - mine.y);
      return dx <= pad && dy <= 22 + pad;
    });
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

  // Пока бомба падает, автозалп, автолуч и автопролёт ждут: иначе удар уйдёт в поле, которое взрыв сейчас очистит.
  private holdStrikeAuto(): boolean {
    return this.nuclearFalling();
  }

  private livingOnScreen(): EnemyUnit[] {
    return (this.enemies.getChildren() as EnemyUnit[]).filter((unit) => onScreen(unit) && unit.hp > 0);
  }

  private inArtilleryBand(unit: EnemyUnit): boolean {
    const minX = Math.ceil(BarbedWire.bounds.face + craterReach());
    return unit.x >= minX && unit.x <= ArtilleryAbility.field.maxX
      && unit.y >= ArtilleryAbility.field.minY && unit.y <= ArtilleryAbility.field.maxY;
  }

  private ionHeavy(unit: EnemyUnit): boolean {
    return unit instanceof PickupTruck || unit instanceof Btr || unit instanceof HeavyTank;
  }
}
