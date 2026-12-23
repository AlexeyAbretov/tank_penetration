// Меню и бой выбирают слот сложности. У каждой ступени своя партия и свой прогресс.

import {
  SAVE_SLOT_IDS,
  setDifficulty,
  storedCampaignSlot,
  type SaveSlotId,
} from '@/difficulty';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import type { CombatSave } from './CombatSave';
import { migrateLegacyCampaignSaves } from './legacySlots';
import type { ProgressSave } from './ProgressSave';

type Slot = { combatSave: CombatSave; progressSave: ProgressSave };

export class Campaign {
  private activeId: SaveSlotId;
  private active: Slot;

  constructor(
    private readonly slots: Record<SaveSlotId, Slot>,
    private readonly lastWave: number | (() => number),
    readonly baseHp: typeof TankBaseHp = TankBaseHp,
  ) {
    migrateLegacyCampaignSaves();
    this.activeId = storedCampaignSlot();
    this.active = slots[this.activeId];
  }

  get combatSave(): CombatSave {
    return this.active.combatSave;
  }

  get progressSave(): ProgressSave {
    return this.active.progressSave;
  }

  get waveLimit(): number {
    const last = typeof this.lastWave === 'function' ? this.lastWave() : this.lastWave;
    return this.activeId === 'sandbox' ? last : Infinity;
  }

  isFinalWave(wave: number): boolean {
    return wave >= this.waveLimit;
  }

  canResumeCampaign(id: SaveSlotId = this.activeId): boolean {
    const slot = this.slots[id];
    return slot.combatSave.load() !== null || slot.progressSave.load().awaitingShop;
  }

  resume(id: SaveSlotId): void {
    this.activeId = id;
    this.active = this.slots[id];
    setDifficulty(id);
    this.syncHp();
  }

  startNewCampaign(id: SaveSlotId): void {
    this.resume(id);
    this.progressSave.reset();
    this.syncHp();
    this.combatSave.clear();
  }

  syncHp(): void {
    this.baseHp.syncProgress(this.progressSave.load().hp);
  }
}

export function campaignSlots(
  make: (id: SaveSlotId) => Slot,
): Record<SaveSlotId, Slot> {
  return Object.fromEntries(SAVE_SLOT_IDS.map((id) => [id, make(id)])) as Record<SaveSlotId, Slot>;
}
