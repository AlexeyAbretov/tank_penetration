// Громкость всего, кроме музыки: выстрел, попадания и следующие эффекты.
// 1 — как сведены файлы. 0 — эффектов нет, луп волны остаётся.

import { StoredVolume } from './StoredVolume';

export class EffectsVolume extends StoredVolume {
  private readonly listeners = new Set<() => void>();

  constructor() {
    super('tank-penetration-effects:v1', 1);
  }

  // Ползунок. Уже играющий хлопок тоже берёт новое число, не только следующий.
  override setVolume(level: number): void {
    super.setVolume(level);
    for (const listener of this.listeners) {
      listener();
    }
  }

  follow(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
