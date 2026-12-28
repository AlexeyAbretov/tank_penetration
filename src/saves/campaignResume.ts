// Меню и бой выбирают слот сложности. У каждой ступени своя партия и свой прогресс.
// Пока вкладка в партии, слот лежит в sessionStorage: F5 тогда возвращает тот же бой.

import {
  SAVE_SLOT_IDS,
  setDifficulty,
  storedCampaignSlot,
  type SaveSlotId,
} from '@/difficulty';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import { isDebugRun, isDemoRun } from '@/gameConfig';
import type { CombatSave } from './CombatSave';
import { migrateLegacyCampaignSaves } from './legacySlots';
import type { ProgressSave } from './ProgressSave';

type Slot = { combatSave: CombatSave; progressSave: ProgressSave };

const slotIds = new Set<string>(SAVE_SLOT_IDS);

function runSessionKey(): string {
  if (isDebugRun()) {
    return 'tank-penetration-run:debug';
  }
  return isDemoRun() ? 'tank-penetration-run:demo' : 'tank-penetration-run:v1';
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
    private readonly slots: Partial<Record<SaveSlotId, Slot>>,
    private readonly lastWave: number | (() => number),
    readonly baseHp: typeof TankBaseHp = TankBaseHp,
    private readonly capWaves = false,
    private readonly lockSlot: SaveSlotId | null = null,
  ) {
    migrateLegacyCampaignSaves();
    this.activeId = this.lockSlot ?? storedCampaignSlot();
    this.active = this.slotOf(this.activeId);
  }

  get combatSave(): CombatSave {
    return this.active.combatSave;
  }

  get progressSave(): ProgressSave {
    return this.active.progressSave;
  }

  get waveLimit(): number {
    const last = typeof this.lastWave === 'function' ? this.lastWave() : this.lastWave;
    return this.capWaves || this.activeId === 'sandbox' ? last : Infinity;
  }

  isFinalWave(wave: number): boolean {
    return wave >= this.waveLimit;
  }

  canResumeCampaign(id: SaveSlotId = this.activeId): boolean {
    const slot = this.slots[this.lockSlot ?? id];
    if (!slot) {
      return false;
    }
    // Дебаг без ключа всё равно отдаёт пустой прогон из load(): продолжать можно только запись.
    return slot.combatSave.hasStoredRun() || slot.progressSave.storedAwaitingShop();
  }

  resume(id: SaveSlotId): void {
    const next = this.lockSlot ?? id;
    this.activeId = next;
    this.active = this.slotOf(next);
    setDifficulty(next);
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
    // Замок демо отбрасывает чужой слот сессии: после F5 остаётся только «Новичок».
    if (id === null || (this.lockSlot !== null && id !== this.lockSlot) || !this.canResumeCampaign(id)) {
      this.leaveRun();
      return false;
    }
    this.resume(id);
    return true;
  }

  syncHp(): void {
    this.baseHp.syncProgress(this.progressSave.load().hp);
  }

  private slotOf(id: SaveSlotId): Slot {
    const slot = this.slots[id];
    if (!slot) {
      throw new Error(`Нет сохранения слота ${id}`);
    }
    return slot;
  }
}

export function campaignSlots(
  make: (id: SaveSlotId) => Slot,
  ids: readonly SaveSlotId[] = SAVE_SLOT_IDS,
): Partial<Record<SaveSlotId, Slot>> {
  return Object.fromEntries(ids.map((id) => [id, make(id)]));
}
