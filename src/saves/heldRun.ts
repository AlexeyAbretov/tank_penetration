// Пока вкладка в партии, слот лежит в sessionStorage: F5 тогда возвращает тот же бой.
import { SAVE_SLOT_IDS, type SaveSlotId } from '@/difficulty';
import { isDebugRun } from '@/gameConfig';

const slotIds = new Set<string>(SAVE_SLOT_IDS);

function runSessionKey(): string {
  return isDebugRun() ? 'tank-penetration-run:debug' : 'tank-penetration-run:v1';
}

export function readHeldRun(): SaveSlotId | null {
  try {
    const raw = sessionStorage.getItem(runSessionKey());
    return raw !== null && slotIds.has(raw) ? raw as SaveSlotId : null;
  } catch {
    return null;
  }
}

export function writeHeldRun(id: SaveSlotId | null): void {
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
