// Демо-прогресс. Тот же формат, что у обычного, но свой ключ в localStorage.

import { ProgressSave } from './ProgressSave';

const DEMO_KEY = 'tank-penetration-progress:demo';

export class DemoProgressSave extends ProgressSave {
  protected storageKey(): string {
    return DEMO_KEY + ':' + this.slot;
  }
}
