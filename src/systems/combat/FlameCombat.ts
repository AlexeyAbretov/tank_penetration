// Огнемёт одного боя: струя, костры, стена огня и урон горения.
// Зажигательный и напалм сюда не входят: у них свои списки и свои правила поджога.

import Phaser from 'phaser';
import { FlameTank } from '@/entities/FlameTank';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { GAME } from '@/gameConfig';
import {
  inPatch,
  inStream,
  patchHitsRect,
  PATCH_REACH,
  placeCampfires,
  streamHitsRect,
  syncFlameStream,
  syncScorchedEarth,
} from '@/gfx/flame';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from './combatBonuses';
import type { CombatCallbacks } from './CombatCallbacks';
import { BurnSystem } from './BurnSystem';
import { figureRects } from './unitHit';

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

export class FlameCombat {
  private cooldownMs = 0;
  private angle = 0;
  private sweep?: FlameSweep;
  private patch?: FlamePatch;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: Phaser.Physics.Arcade.Group,
    private readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly burns: BurnSystem,
    private readonly callbacks: CombatCallbacks,
    private readonly hurt: (unit: EnemyUnit, damage: number) => void,
    private readonly live: () => boolean,
  ) {}

  get cooldown(): number {
    return this.cooldownMs;
  }

  setCooldown(ms: number): void {
    this.cooldownMs = Math.max(0, ms);
  }

  // Раз в 10 секунд башня ведёт струю сверху вниз на четверть длины поля.
  // Струя бьёт один раз и поджигает. Костёр поджигает того, кто ещё не горит.
  // Секунда горения снимает долю базового урона. Костры гаснут вместе, сжимаясь к основанию.
  tick(delta: number): void {
    this.hurtBurns(this.burns.tick(delta));
    const flame = this.purchases.flame;
    if (!flame) {
      this.stop();
      return;
    }
    this.cooldownMs = Math.max(0, this.cooldownMs - delta);
    if (this.sweep) {
      this.advanceSweep(flame, delta);
    } else {
      this.easeAim(flame, delta);
      if (this.cooldownMs <= 0 && this.live()) {
        this.cooldownMs = FlameTank.shop.fireIntervalMs;
        this.beginSweep(flame);
      }
    }
    this.tickPatch(delta);
  }

  stop(): void {
    this.sweep?.jets.forEach((jet) => jet.destroy());
    this.sweep = undefined;
    this.clearPatch();
    this.angle = 0;
    this.purchases.flame?.setAim(0);
  }

  // Точки дуги и остаток срока. Пока струя ещё идёт, срок ещё не начат — пишем полный.
  capture(): { points: FlamePoint[]; left: number } | null {
    const patch = this.patch;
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

  restore(saved: { points: FlamePoint[]; left: number } | null): void {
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
    this.patch = {
      marks,
      points: saved.points.map((point) => ({ x: point.x, y: point.y })),
      hit: new Set(),
      earth,
      left: saved.left,
    };
    syncScorchedEarth(this.scene, earth, this.patch.points);
    this.applyPatchLook();
  }

  private beginSweep(flame: FlameTank): void {
    const length = GAME.width * FlameTank.shop.reach;
    const muzzle = flame.muzzle();
    const from = this.aimAt(muzzle.y, length, 16);
    const to = this.aimAt(muzzle.y, length, GAME.bannerY - 8);
    this.clearPatch();
    this.sweep = { elapsed: 0, from, to, placed: 0, jets: [], hit: new Set() };
    this.advanceSweep(flame, 0);
  }

  private advanceSweep(flame: FlameTank, delta: number): void {
    const sweep = this.sweep;
    if (!sweep) {
      return;
    }
    sweep.elapsed += delta;
    const span = Math.max(1, FlameTank.shop.sweepMs);
    const along = Math.min(1, sweep.elapsed / span);
    this.dropFires(flame, sweep, along);
    const angle = Phaser.Math.Linear(sweep.from, sweep.to, along);
    this.angle = angle;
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
    this.sweep = undefined;
  }

  // Костёр встаёт на конце струи в момент, когда она доходит до этой точки дуги.
  dropFires(flame: FlameTank, sweep: FlameSweep, along: number): void {
    const steps = 12;
    while (sweep.placed <= steps && along >= sweep.placed / steps) {
      const angle = Phaser.Math.Linear(sweep.from, sweep.to, sweep.placed / steps);
      flame.setAim(angle);
      const tip = this.flameTip(flame.muzzle(), angle);
      const [fire] = placeCampfires(this.scene, [tip], sweep.placed);
      if (fire) {
        if (!this.patch) {
          this.patch = {
            marks: [],
            points: [],
            hit: new Set(),
            earth: this.scene.add.container(0, 0).setDepth(1),
          };
        }
        this.patch.marks.push({ point: tip, fire });
        this.patch.points.push(tip);
        this.callbacks.markGround?.('fire', tip.x, tip.y);
        this.callbacks.onFieldImpact?.({ kind: 'fire', x: tip.x, y: tip.y, radius: PATCH_REACH });
        syncScorchedEarth(this.scene, this.patch.earth, this.patch.points);
      }
      sweep.placed += 1;
    }
  }

  private tickPatch(delta: number): void {
    const patch = this.patch;
    if (!patch) {
      return;
    }
    if (this.sweep) {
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
    const patch = this.patch;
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

  private easeAim(flame: FlameTank, delta: number): void {
    const step = (delta / 1000) * 2.4;
    if (this.angle > 0) {
      this.angle = Math.max(0, this.angle - step);
    } else if (this.angle < 0) {
      this.angle = Math.min(0, this.angle + step);
    }
    flame.setAim(this.angle);
  }

  scorchStream(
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
      this.hurt(unit, this.flameHit(FlameTank.shop.streamDamage));
      if (unit.active) {
        this.burns.ignite(unit);
      }
    }
  }

  scorchPatch(patch: FlamePatch): void {
    for (const unit of this.enemies.getChildren() as EnemyUnit[]) {
      if (!this.flameTarget(unit) || patch.hit.has(unit) || !unit.takes('other')) {
        continue;
      }
      if (!this.flameInPatch(unit, patch.points)) {
        continue;
      }
      patch.hit.add(unit);
      this.hurt(unit, this.flameHit(FlameTank.shop.patchDamage));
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
      this.hurt(unit, damage);
    }
  }

  private flameTarget(unit: EnemyUnit): boolean {
    return unit.active && !unit.outOfCombat;
  }

  // Прямоугольный корпус засчитывается целиком: нос БТР уже в огне, пока середина ещё справа.
  // У составной фигуры довольно одной части: ствол штурмовика уже в струе, пока каска ещё выше.
  private flameInStream(
    unit: EnemyUnit,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): boolean {
    const parts = figureRects(unit);
    if (parts) {
      return parts.some((rect) => streamHitsRect(from, to, rect));
    }
    const center = unit.hitCenter();
    return inStream(center.x, center.y, from, to);
  }

  private flameInPatch(unit: EnemyUnit, points: { x: number; y: number }[]): boolean {
    const parts = figureRects(unit);
    if (parts) {
      return parts.some((rect) => patchHitsRect(rect, points));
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
    this.patch?.marks.forEach((mark) => mark.fire.destroy());
    this.patch?.earth.destroy();
    this.patch = undefined;
  }
}
