// Волны как в обычной партии. Нет ключа или не «1» — отладочный круг, как раньше.
const STORAGE_KEY = 'tank-penetration-game-waves:debug';

let enabled = /* @__PURE__ */ readEnabled();

export const DebugGameWaves = {
  get isEnabled(): boolean {
    return enabled;
  },

  toggle(): boolean {
    enabled = !enabled;
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // При запрете записи выбор действует до перезагрузки страницы.
    }
    return enabled;
  },
};

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
