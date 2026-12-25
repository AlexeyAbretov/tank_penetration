// Фронт отбрасывает видимых врагов с учётом сопротивления тяжёлой техники.

import type Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { GAME } from '@/gameConfig';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { cooldownFor } from '../cooldown';
import { AutoAbility } from '../BattleAbility';
import { pushRules } from './pushRules';

type Target = {
  unit: EnemyUnit;
  move?: { startMs: number; startX: number; gap: number };
};

export class PushAbility extends AutoAbility {
  private targets: Target[] = [];
  private elapsedMs = 0;
  private front?: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: Readonly<Pick<WavePurchases, 'pushOwned' | 'pushCooldownLevel'>>,
    private readonly bonuses: Pick<CombatBonuses, 'pushCooldownLevel'>,
    private readonly visibleEnemies: (automatic: boolean) => EnemyUnit[],
    private readonly playSound: () => void,
    private readonly onPush?: (count: number) => void,
  ) {
    super();
  }

  get owned(): boolean {
    return this.purchases.pushOwned;
  }

  protected get durationMs(): number {
    return cooldownFor(this.purchases.pushCooldownLevel, this.bonuses.pushCooldownLevel, pushRules);
  }

  get sweeping(): boolean {
    return !!this.front;
  }

  private threatened(units: EnemyUnit[]): boolean {
    let half = 0;
    let quarter = 0;
    for (const unit of units) {
      if (unit.held()) continue;
      if (unit.bossAttacking) return true;
      if (unit.x <= GAME.width / 2) half++;
      if (unit.x <= GAME.width / 4) quarter++;
      if (half >= pushRules.autoHalf || quarter >= pushRules.autoQuarter) return true;
    }
    return false;
  }

  protected launch(automatic: boolean): void {
    if (this.front) {
      return;
    }
    const units = this.visibleEnemies(automatic);
    if (units.length === 0 || (automatic && !this.threatened(units))) {
      return;
    }
    this.targets = units.map(unit => ({ unit }));
    this.elapsedMs = 0;
    this.front = this.scene.add.graphics().setDepth(40);
    this.startCooldown();
    this.onPush?.(units.length);
    this.playSound();
  }

  override tick(deltaMs: number, fighting: boolean): void {
    super.tick(deltaMs, fighting);
    const g = this.front;
    if (!g) {
      return;
    }
    this.elapsedMs += deltaMs;
    const sweep = Math.min(1, this.elapsedMs / pushRules.sweepMs);
    const frontX = sweep * GAME.width;
    g.clear();
    if (sweep < 1) {
      const height = GAME.bannerY;
      g.fillStyle(0x3176ff, 0.12).fillRect(frontX - 62, 0, 78, height);
      g.fillStyle(0x51b7ff, 0.25).fillRect(frontX - 25, 0, 32, height);
      g.fillStyle(0x9ae9ff, 0.66).fillRect(frontX - 5, 0, 9, height);
      g.fillStyle(0xe6faff, 0.85).fillRect(frontX, 0, 2, height);
    }

    this.targets = this.targets.filter(target => this.advance(target, sweep, g));
    if (sweep === 1 && this.targets.length === 0) {
      this.cancel();
    }
  }

  override cancel(): void {
    super.cancel();
    for (const { unit, move } of this.targets) {
      if (move) {
        unit.endWavePush();
      }
    }
    this.targets = [];
    this.front?.destroy();
    this.front = undefined;
  }

  private advance(target: Target, sweep: number, g: Phaser.GameObjects.Graphics): boolean {
    const { unit } = target;
    if (!unit.active || unit.outOfCombat) {
      return false;
    }
    if (!target.move) {
      const arrival = Math.max(0, Math.min(1, unit.x / GAME.width));
      if (sweep < arrival) {
        return true;
      }
      if (!unit.beginWavePush()) {
        return false;
      }
      // Ближних уводит глубже. На входе отряд не сваливается в одну вертикальную линию.
      target.move = { startMs: arrival * pushRules.sweepMs, startX: unit.x, gap: 24 + (1 - arrival) * 80 };
    }
    const { startMs, startX, gap } = target.move;
    const t = Math.min(1, (this.elapsedMs - startMs) / pushRules.pushMs);
    const leftReach = unit.x - unit.getBounds().left;
    const fraction = unit.wavePushFraction;
    const finishX = fraction < 1
      ? startX + Math.max(0, GAME.width - startX) * fraction
      : GAME.width + leftReach + gap;
    const easeOut = 1 - (1 - t) ** 2;
    unit.pushWithWave(startX + (finishX - startX) * easeOut);
    if (t >= 1) {
      unit.endWavePush();
      return false;
    }
    const y = unit.y - unit.displayHeight / 3;
    g.fillStyle(0x69ceff, 0.5 * (1 - t)).fillRect(unit.x - leftReach - 48, y, 48, 2);
    g.fillStyle(0xc3f2ff, 0.7 * (1 - t)).fillRect(unit.x - leftReach - 28, y + 5, 24, 2);
    return true;
  }
}
