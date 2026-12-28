// Чужие слоты демо стираются при старте: подмена хранилища не должна открыть другую ступень.

import { SAVE_SLOT_IDS } from '@/difficulty';

const COMBAT_KEY = 'tank-penetration-combat:demo';
const PROGRESS_KEY = 'tank-penetration-progress:demo';
const DIFFICULTY_KEY = 'tank-penetration-difficulty:demo';
const RUN_KEY = 'tank-penetration-run:demo';
const KEEP_SLOT = 'rookie';

export function wipeForeignDemoSaves(): void {
  try {
    localStorage.removeItem(DIFFICULTY_KEY);
    for (const slot of SAVE_SLOT_IDS) {
      if (slot === KEEP_SLOT) {
        continue;
      }
      localStorage.removeItem(`${COMBAT_KEY}:${slot}`);
      localStorage.removeItem(`${PROGRESS_KEY}:${slot}`);
    }
  } catch {
    // Нет хранилища — стирать нечего.
  }
  try {
    const held = sessionStorage.getItem(RUN_KEY);
    if (held !== null && held !== KEEP_SLOT) {
      sessionStorage.removeItem(RUN_KEY);
    }
  } catch {
    // Нет sessionStorage — после перезагрузки снова откроется меню.
  }
}
