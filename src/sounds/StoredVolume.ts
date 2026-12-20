// Оба ползунка ограничивают громкость от 0 до 1 и помнят её до закрытия вкладки при сбое записи.
export abstract class StoredVolume {
  private level: number;

  protected constructor(private readonly key: string, initial: number) {
    this.level = initial;
    try {
      const raw = localStorage.getItem(key);
      const value = Number(raw);
      if (raw !== null && Number.isFinite(value)) {
        this.level = clamp01(value);
      }
    } catch {
      // Без доступа к настройкам остаётся начальная громкость.
    }
  }

  get volume(): number {
    return this.level;
  }

  setVolume(level: number): void {
    this.level = clamp01(level);
    try {
      localStorage.setItem(this.key, String(this.level));
    } catch {
      // Приватный режим: ползунок работает, пока открыта вкладка.
    }
  }
}

function clamp01(level: number): number {
  return Math.min(1, Math.max(0, level));
}
