// Меню и бой выбирают слот сложности. У каждой ступени своя партия и свой прогресс.
// Пока вкладка в партии, слот лежит в sessionStorage: F5 тогда возвращает тот же бой.

import {
  SAVE_SLOT_IDS,
  setDifficulty,
  storedCampaignSlot,
  type SaveSlotId,
} from '@/difficulty';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import { isDebugRun } from '@/gameConfig';
import type { CombatSave } from './CombatSave';
import { migrateLegacyCampaignSaves } from './legacySlots';
import type { ProgressSave } from './ProgressSave';

type Slot = { combatSave: CombatSave; progressSave: ProgressSave };

const slotIds = new Set<string>(SAVE_SLOT_IDS);

function runSessionKey(): string {
  return isDebugRun() ? 'tank-penetration-run:debug' : 'tank-penetration-run:v1';
}

function readHeldRun(): SaveSlotId | null {
  try {
    const raw = sessionStorage.getItem(runSessionKey());
    return raw !== null && slotIds.has(raw) ? raw as SaveSlotId : null;
  } catch {
    return null;
  }
}

function writeHeldRun(id: SaveSlotId | null): void {
  try {
    if (id === null) {
      sessionStorage.removeItem(runSessionKey());
      return;
    }
    sessionStorage.setItem(runSessionKey(), id);
  } catch {
    // Нет sessionStorage — после перезагрузки снова откроется меню.
  }
}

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
    // Дебаг без ключа всё равно отдаёт пустой прогон из load(): продолжать можно только запись.
    return slot.combatSave.hasStoredRun() || slot.progressSave.storedAwaitingShop();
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

  // Бой на экране. Перезагрузка этой вкладки должна вернуть тот же слот, включая песочницу.
  holdRun(): void {
    writeHeldRun(this.activeId);
  }

  // Выход в меню. Следующая загрузка этой вкладки снова показывает меню.
  leaveRun(): void {
    writeHeldRun(null);
  }

  // После предзагрузки: если вкладка ушла из партии и запись ещё есть, выбрать тот же слот.
  resumeHeldRun(): boolean {
    const id = readHeldRun();
    if (id === null || !this.canResumeCampaign(id)) {
      this.leaveRun();
      return false;
    }
    this.resume(id);
    return true;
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
