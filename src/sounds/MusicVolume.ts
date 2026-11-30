// Громкость лупа волны и босса. Меню и бой читают одно число.

const STORAGE_KEY = 'tank-penetration-music:v1';
const DEFAULT_LEVEL = 0.45;

export class MusicVolume {
  private level = readLevel();

  get volume(): number {
    return this.level;
  }

  setVolume(level: number): void {
    this.level = clamp01(level);
    writeLevel(this.level);
  }
}

function readLevel(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_LEVEL;
    }
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      return DEFAULT_LEVEL;
    }
    return clamp01(value);
  } catch {
    return DEFAULT_LEVEL;
  }
}

function writeLevel(level: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(level));
  } catch {
    // Приватный режим: ползунок работает, пока открыта вкладка.
  }
}

function clamp01(level: number): number {
  return Math.min(1, Math.max(0, level));
}