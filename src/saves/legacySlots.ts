// Старые ключи без ступени переезжают в слот выбранной сложности.
// Песочница уже лежала отдельно, её ключи не трогаем.

import { isDebugRun } from '@/gameConfig';
import { storedCampaignSlot, type SaveSlotId } from '@/difficulty';

const COMBAT_KEY = 'tank-penetration-combat:v1';
const PROGRESS_KEY = 'tank-penetration-progress:v1';
const DEBUG_COMBAT_KEY = 'tank-penetration-combat:debug';
const DEBUG_PROGRESS_KEY = 'tank-penetration-progress:debug';

export function migrateLegacyCampaignSaves(): void {
  const debug = isDebugRun();
  const slot = storedCampaignSlot();
  moveKey(debug ? DEBUG_COMBAT_KEY : COMBAT_KEY, slot);
  moveKey(debug ? DEBUG_PROGRESS_KEY : PROGRESS_KEY, slot);
}

function moveKey(base: string, slot: SaveSlotId): void {
  try {
    const raw = localStorage.getItem(base);
    if (raw === null) {
      return;
    }
    const next = `${base}:${slot}`;
    if (localStorage.getItem(next) === null) {
      localStorage.setItem(next, raw);
    }
    localStorage.removeItem(base);
  } catch {
    // Нет хранилища — переносить нечего.
  }
}
