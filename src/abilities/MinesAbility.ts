// Заряды остаются между волнами. В магазине они ждут возобновления движения врагов.

import type Phaser from 'phaser';
import { Mines, type MineKeepOut, type PlantedMine } from '@/entities/Mines';
import type { WavePurchases } from '@/shops/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { AutoAbility } from './BattleAbility';

export class MinesAbility extends AutoAbility {
  private mines: PlantedMine[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: Readonly<Pick<WavePurchases, 'minesOwned' | 'minesCooldownLevel'>>,
    private readonly bonuses: Pick<CombatBonuses, 'minesCooldownLevel' | 'mineCount'>,
    private readonly keepOut: () => MineKeepOut[],
    private readonly stepsOn: (mine: PlantedMine) => boolean,
    private readonly onBlast: (x: number, y: number) => void,
  ) { super(); }

  get owned(): boolean {
    return this.purchases.minesOwned;
  }

  protected get durationMs(): number {
    return Mines.cooldownFor(this.purchases.minesCooldownLevel, this.bonuses.minesCooldownLevel);
  }

  override tick(deltaMs: number, fighting: boolean): void {
    super.tick(deltaMs, fighting);
    if (!this.owned || !fighting) {
      return;
    }
    for (const mine of [...this.mines]) {
      if (!mine.isArmed || !this.stepsOn(mine)) {
        continue;
      }
      this.mines = this.mines.filter((item) => item !== mine);
      const { x, y } = mine;
      mine.destroy();
      Mines.boom(this.scene, x, y);
      this.onBlast(x, y);
    }
  }

  // Если для зарядов нет места, автоматика повторит попытку в следующем кадре.
  protected launch(): void {
    const occupied = this.mines.map((mine) => ({ x: mine.x, y: mine.y }));
    const spots = Mines.spots(this.keepOut(), occupied, this.bonuses.mineCount);
    if (spots.length === 0) {
      return;
    }
    for (const spot of spots) {
      this.mines.push(Mines.plant(this.scene, spot.x, spot.y));
    }
    this.startCooldown();
  }

  capture(): { x: number; y: number }[] {
    return this.mines.map((mine) => ({ x: Math.round(mine.x), y: Math.round(mine.y) }));
  }

  // Холст стал уже. Заряд правее нового края едет влево по своей высоте.
  // Правый из таких берёт место первым, следующий не садится на него и на тех, кто уже был в кадре.
  pullInside(): void {
    const maxX = Mines.field.maxX;
    const loose = this.mines.filter((mine) => mine.x > maxX).sort((a, b) => b.x - a.x);
    if (loose.length === 0) {
      return;
    }
    const stayed = this.mines
      .filter((mine) => mine.x <= maxX)
      .map((mine) => ({ x: mine.x, y: mine.y }));
    const keepOut = this.keepOut();
    for (const mine of loose) {
      const x = Mines.pullInside(keepOut, stayed, mine.y) ?? maxX;
      mine.moveTo(x);
      stayed.push({ x: mine.x, y: mine.y });
    }
  }

  restore(spots: { x: number; y: number }[]): void {
    this.clearMines();
    for (const spot of spots) {
      this.mines.push(Mines.restore(this.scene, spot.x, spot.y));
    }
  }

  private clearMines(): void {
    for (const mine of this.mines) {
      mine.destroy();
    }
    this.mines = [];
  }

  override cancel(): void {
    super.cancel();
    this.clearMines();
  }
}
