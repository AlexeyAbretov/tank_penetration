// Пятна огня зажигательного на земле. Контакт поджигает, пока цель в пятне срок обновляется, после выхода она догорает срок ранга. Список с огнемётом и напалмом не общий.

import Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { GAME } from '@/gameConfig';
import { BurnEffect } from '@/gfx/BurnEffect';
import { campfire, placeCampfires } from '@/gfx/flame';
import { INCENDIARY_TICK_MS } from '@/specializations/specializationRules';

export type IncendiaryPatch = {
  x: number;
  y: number;
  radius: number;
  leftMs: number;
  burnMs: number;
  tick: number;
  fires: number;
};

type LivePatch = Omit<IncendiaryPatch, 'fires'> & {
  flames: Phaser.GameObjects.Sprite[];
};

type Burning = {
  leftMs: number;
  pendingMs: number;
  tick: number;
  effect?: BurnEffect;
};

export type IncendiaryHit = {
  unit: EnemyUnit;
  damage: number;
};

// Тот же шаг клетки, что у костров напалма: ширина клетки и ряды по высоте поля.
const FIRE_COL = 38;
const FIRE_ROW = GAME.bannerY / 15;

export class IncendiaryPatches {
  private readonly patches: LivePatch[] = [];
  private readonly burning = new Map<EnemyUnit, Burning>();

  constructor(private readonly scene: Phaser.Scene) {
    // При restart сцена та же, а пятна и подписка у каждого боя свои.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.clear, this);
  }

  snapshot(): IncendiaryPatch[] {
    return this.patches.map(({ x, y, radius, leftMs, burnMs, tick, flames }) => ({
      x, y, radius, leftMs, burnMs, tick, fires: flames.length,
    }));
  }

  // Новый разрыв внутри уже горящего пятна обновляет срок и перекладывает языки по новому радиусу.
  leave(x: number, y: number, radius: number, leftMs: number, tick: number): void {
    const existing = this.patches.find((patch) => Math.hypot(patch.x - x, patch.y - y) <= patch.radius);
    if (existing) {
      existing.leftMs = leftMs;
      existing.burnMs = leftMs;
      existing.radius = Math.max(existing.radius, radius);
      existing.tick = Math.max(existing.tick, tick);
      existing.x = x;
      existing.y = y;
      this.paint(existing);
      return;
    }
    const patch: LivePatch = { x, y, radius, leftMs, burnMs: leftMs, tick, flames: [] };
    this.paint(patch);
    this.patches.push(patch);
  }

  // Попадание по воздуху поджигает цель без пятна на земле. Повторный удар обновляет срок.
  ignite(unit: EnemyUnit, burnMs: number, tick: number): void {
    const existing = this.burning.get(unit);
    if (existing) {
      existing.leftMs = burnMs;
      existing.tick = Math.max(existing.tick, tick);
      return;
    }
    this.burning.set(unit, {
      leftMs: burnMs,
      pendingMs: 0,
      tick,
      effect: this.flameOn(unit),
    });
  }

  tick(
    delta: number,
    units: readonly EnemyUnit[],
    covers: (unit: EnemyUnit, patch: LivePatch) => boolean,
    canBurn: (unit: EnemyUnit) => boolean,
  ): IncendiaryHit[] {
    const hits: IncendiaryHit[] = [];
    for (const unit of units) {
      if (!canBurn(unit) || this.burning.has(unit)) {
        continue;
      }
      const covering = this.covering(unit, covers);
      if (covering.length === 0) {
        continue;
      }
      this.burning.set(unit, {
        leftMs: Math.max(...covering.map((patch) => patch.burnMs)),
        pendingMs: 0,
        tick: Math.max(...covering.map((patch) => patch.tick)),
        effect: this.flameOn(unit),
      });
    }
    for (const [unit, burn] of this.burning) {
      if (canBurn(unit)) {
        const covering = this.covering(unit, covers);
        const contact = covering.length > 0;
        if (contact) {
          burn.leftMs = Math.max(...covering.map((patch) => patch.burnMs));
          burn.tick = Math.max(burn.tick, ...covering.map((patch) => patch.tick));
          this.apply(unit, burn, delta, hits);
        } else {
          const tail = Math.min(burn.leftMs, delta);
          this.apply(unit, burn, tail, hits);
          burn.leftMs -= tail;
        }
      }
      if (burn.leftMs <= 0 || !canBurn(unit)) {
        burn.effect?.destroy();
        this.burning.delete(unit);
      } else {
        burn.effect?.follow(burn.leftMs);
      }
    }
    for (let i = this.patches.length - 1; i >= 0; i -= 1) {
      const patch = this.patches[i]!;
      patch.leftMs -= delta;
      if (patch.leftMs <= 0) {
        this.erase(patch);
        this.patches.splice(i, 1);
      }
    }
    return hits;
  }

  clear(): void {
    for (const patch of this.patches) {
      this.erase(patch);
    }
    this.patches.length = 0;
    for (const burn of this.burning.values()) {
      burn.effect?.destroy();
    }
    this.burning.clear();
  }

  private flameOn(unit: EnemyUnit): BurnEffect | undefined {
    return this.scene.textures.exists(campfire.sheetKey) && unit.texture
      ? new BurnEffect(this.scene, unit)
      : undefined;
  }

  private covering(
    unit: EnemyUnit,
    covers: (unit: EnemyUnit, patch: LivePatch) => boolean,
  ): LivePatch[] {
    return this.patches.filter((patch) => patch.leftMs > 0 && covers(unit, patch));
  }

  private apply(unit: EnemyUnit, burn: Burning, ms: number, hits: IncendiaryHit[]): void {
    burn.pendingMs += ms;
    while (burn.pendingMs >= INCENDIARY_TICK_MS) {
      burn.pendingMs -= INCENDIARY_TICK_MS;
      hits.push({ unit, damage: burn.tick });
    }
  }

  private paint(patch: LivePatch): void {
    this.erase(patch);
    const points = firePoints(patch.x, patch.y, patch.radius);
    patch.flames = placeCampfires(this.scene, points);
    patch.flames.forEach((flame, index) => {
      flame.setScale(1.12, 0.78 + (index * 13 % 11) * 0.05).setFlipX(index % 3 === 0);
    });
  }

  private erase(patch: LivePatch): void {
    for (const flame of patch.flames) {
      flame.destroy();
    }
    patch.flames = [];
  }
}

// Сетка как у напалма, но только точки внутри рассчитанного радиуса пятна.
export function firePoints(x: number, y: number, radius: number): { x: number; y: number }[] {
  const cols = Math.ceil((radius * 2) / FIRE_COL) + 1;
  const rows = Math.ceil((radius * 2) / FIRE_ROW) + 1;
  const originX = x - ((cols - 1) * FIRE_COL) / 2;
  const originY = y - ((rows - 1) * FIRE_ROW) / 2;
  const points: { x: number; y: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const px = originX + col * FIRE_COL + (row % 2) * FIRE_COL * 0.2;
      const py = originY + row * FIRE_ROW - (col * 7 + row * 3) % 13;
      if (Math.hypot(px - x, py - y) <= radius) {
        points.push({ x: px, y: py });
      }
    }
  }
  return points.length > 0 ? points : [{ x, y }];
}
