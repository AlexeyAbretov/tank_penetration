// Меню и бой выбирают одну из двух независимых пар сохранений.

import { selectSandbox, setDifficulty, type DifficultyId } from '@/difficulty';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import type { CombatSave } from './CombatSave';
import type { ProgressSave } from './ProgressSave';

type Slot = { combatSave: CombatSave; progressSave: ProgressSave };

export class Campaign {
  private active: Slot;

  constructor(
    private readonly main: Slot,
    private readonly sandbox: Slot,
    private readonly lastWave: number | (() => number),
    readonly baseHp: typeof TankBaseHp = TankBaseHp,
  ) {
    this.active = main;
  }

  get combatSave(): CombatSave {
    return this.active.combatSave;
  }

  get progressSave(): ProgressSave {
    return this.active.progressSave;
  }

  get waveLimit(): number {
    const last = typeof this.lastWave === 'function' ? this.lastWave() : this.lastWave;
    return this.active === this.sandbox ? last : Infinity;
  }

  isFinalWave(wave: number): boolean {
    return wave >= this.waveLimit;
  }

  canResumeCampaign(sandbox = this.active === this.sandbox): boolean {
    const slot = sandbox ? this.sandbox : this.main;
    return slot.combatSave.load() !== null || slot.progressSave.load().awaitingShop;
  }

  resume(sandbox: boolean): void {
    this.active = sandbox ? this.sandbox : this.main;
    selectSandbox(sandbox);
    this.syncHp();
  }

  startNewCampaign(id: DifficultyId): void {
    this.active = id === 'sandbox' ? this.sandbox : this.main;
    setDifficulty(id);
    this.progressSave.reset();
    this.syncHp();
    this.combatSave.clear();
  }

  syncHp(): void {
    this.baseHp.syncProgress(this.progressSave.load().hp);
  }
}
