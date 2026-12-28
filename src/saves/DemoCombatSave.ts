// Демо-партия. Тот же формат, что у обычной, но свой ключ: файл демо не затирает кампанию.
// Специализации из записи не поднимаются: в демо сборки нет, даже если JSON её подставили.

import { emptySpecializationSave } from '@/specializations/specializationBuild';
import { CombatSave, type SavedRun } from './CombatSave';

const DEMO_KEY = 'tank-penetration-combat:demo';

export class DemoCombatSave extends CombatSave {
  override load(): SavedRun | null {
    const saved = super.load();
    if (!saved) {
      return saved;
    }
    return { ...saved, ...emptySpecializationSave() };
  }

  override save(data: SavedRun): void {
    super.save({ ...data, ...emptySpecializationSave() });
  }

  protected storageKey(): string {
    return DEMO_KEY + ':' + this.slot;
  }
}
