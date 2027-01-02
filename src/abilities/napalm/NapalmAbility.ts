// Пока корпус цели в полосе, урон идёт от земли. За её границей остаётся только догорание.
import Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { GAME } from '@/gameConfig';
import { BurnEffect } from '@/gfx/BurnEffect';
import { campfire } from '@/gfx/flame';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { AutoAbility } from '../BattleAbility';
import { cooldownFor } from '../cooldown';
import { NapalmStrip } from './NapalmStrip';
import { napalmRules as rules } from './napalmRules';

type Burning = {
  leftMs: number;
  pendingMs: number;
  fraction: number;
  effect?: BurnEffect;
};

export class NapalmAbility extends AutoAbility {
  private strip?: NapalmStrip;
  private leftMs = 0;
  private damage = 0;
  private readonly burning = new Map<EnemyUnit, Burning>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly targets: () => readonly EnemyUnit[],
    private readonly vulnerable: (unit: EnemyUnit) => boolean,
    private readonly overlaps: (unit: EnemyUnit, left: number, right: number) => boolean,
    private readonly hit: (unit: EnemyUnit, damage: number) => void,
    private readonly ignite?: (center: number, width: number) => void,
  ) {
    super();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cancel, this);
  }

  get owned(): boolean { return this.purchases.napalmOwned; }

  protected get durationMs(): number {
    return cooldownFor(this.purchases.napalmCooldownLevel, this.bonuses.napalmCooldownLevel, rules);
  }

  private inside(unit: EnemyUnit): boolean {
    const half = rules.widthFor(GAME.width, this.bonuses.napalmWidthLevel) / 2;
    const center = GAME.width / 2;
    return this.overlaps(unit, center - half, center + half)
      && unit.y >= 0 && unit.y <= GAME.bannerY;
  }

  protected launch(automatic: boolean): void {
    if (this.leftMs > 0) return;
    if (automatic && !this.targets().some(unit => this.inside(unit) && this.vulnerable(unit))) return;
    this.startCooldown();
    this.damage = rules.shop.damage + this.purchases.napalmDamageLevel + this.bonuses.napalmDamage;
    this.leftMs = rules.durationFor(this.purchases.napalmDurationLevel, this.bonuses.napalmDurationLevel);
    this.strip?.destroy();
    this.strip = new NapalmStrip(this.scene, this.leftMs, this.bonuses.napalmWidthLevel);
    this.ignite?.(GAME.width / 2, rules.widthFor(GAME.width, this.bonuses.napalmWidthLevel));
    this.advance(0);
  }

  override tick(delta: number, fighting: boolean): void {
    super.tick(delta, fighting);
    if (this.strip || this.burning.size) this.advance(delta);
  }

  private advance(delta: number): void {
    const groundMs = Math.min(delta, Math.max(0, this.leftMs));
    if (this.leftMs > 0) {
      for (const unit of this.targets()) {
        if (!this.inside(unit) || this.burning.has(unit) || !this.vulnerable(unit)) continue;
        this.burning.set(unit, {
          leftMs: rules.burnMs, pendingMs: 0, fraction: 0,
          effect: this.scene.textures.exists(campfire.sheetKey) ? new BurnEffect(this.scene, unit) : undefined,
        });
      }
    }
    for (const [unit, burn] of this.burning) {
      if (this.vulnerable(unit)) {
        const contact = this.leftMs > 0 && this.inside(unit);
        if (contact) {
          burn.leftMs = rules.burnMs;
          this.apply(unit, burn, groundMs, this.damage);
        }
        // Длинный кадр может захватить угасание полосы и начало догорания.
        const tail = Math.min(burn.leftMs, delta - (contact ? groundMs : 0));
        this.apply(unit, burn, tail, this.damage * rules.burnShare);
        burn.leftMs -= tail;
      }
      if (burn.leftMs <= 0 || !this.vulnerable(unit)) {
        burn.effect?.destroy();
        this.burning.delete(unit);
      } else {
        burn.effect?.follow(burn.leftMs);
      }
    }
    this.leftMs -= delta;
    if (this.leftMs <= -rules.scorchMs) {
      this.strip?.destroy();
      this.strip = undefined;
    } else {
      this.strip?.update(this.leftMs);
    }
  }

  private apply(unit: EnemyUnit, burn: Burning, ms: number, rate: number): void {
    burn.pendingMs += ms;
    while (burn.pendingMs >= rules.tickMs && this.vulnerable(unit)) {
      burn.pendingMs -= rules.tickMs;
      // Здоровье пишется целым. Дробная часть переходит в следующий удар по той же цели.
      burn.fraction += rate * rules.tickMs / 1000;
      const damage = Math.floor(burn.fraction);
      burn.fraction -= damage;
      this.hit(unit, damage);
    }
  }

  override cancel(): void {
    super.cancel();
    this.strip?.destroy();
    this.strip = undefined;
    this.leftMs = 0;
    for (const burn of this.burning.values()) burn.effect?.destroy();
    this.burning.clear();
  }
}
