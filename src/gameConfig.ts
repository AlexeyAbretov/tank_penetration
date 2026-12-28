// Размер холста Phaser и граница поля боя по вертикали.
// Высота совпадает с высотой фона. Баланс сущностей лежит в их классах.

// Поле, под которое нарисованы фон и интерфейс. width растёт, если окно шире 16:9.
export const GAME = {
  width: 1280,
  height: 720,
  // Ниже этой линии Y снаряды исчезают: там декоративный баннер, не поле боя.
  bannerY: 638,
};

const FIELD_W = 1280;
const FIELD_H = 720;

// Широкое окно получает такой же широкий холст: FIT тогда закрывает его без чёрных полос по бокам.
// Окно выше 16:9 не растягиваем: полоска сверху и снизу не съедает кнопки.
export function fitGameTo(parentWidth: number, parentHeight: number): void {
  if (parentWidth < 1 || parentHeight < 1) {
    return;
  }
  const wider = parentWidth * FIELD_H > parentHeight * FIELD_W;
  GAME.width = wider ? Math.floor((FIELD_H * parentWidth) / parentHeight) : FIELD_W;
  GAME.height = FIELD_H;
}

// Темп врагов. Игрок переключает 1 → 2 → 3. Танк и магазин этот множитель не читают.
export const ENEMY_HASTE = {
  key: 'enemyHaste',
  max: 3,
} as const;

// Дебаг-партия: на сервере разработки адрес с ?debug, команда npm run debug.
// Сборка build:html:debug включает её без адреса: Vite ставит mode debug.
// В сборке для игроков и в подарочной Vite подставляет false, и адрес уже ничего не включает.
export function isDebugRun(): boolean {
  return (
    import.meta.env.MODE === 'debug' ||
    (import.meta.env.DEV && hasSearchFlag('debug'))
  );
}

// Демо-партия: на сервере разработки адрес с ?demo, сборка build:html:demo без адреса.
// Оболочки APK и окон Windows берут режимы android-demo и desktop-demo.
// Дебаг сильнее: если открыты оба флага, остаётся проверка, а не демо.
export function isDemoRun(): boolean {
  const mode = import.meta.env.MODE;
  return (
    !isDebugRun() &&
    (mode === 'demo' ||
      mode === 'android-demo' ||
      mode === 'desktop-demo' ||
      (import.meta.env.DEV && hasSearchFlag('demo')))
  );
}

// На сервере разработки флаг читается из адреса. Без окна, как в автотесте, флага нет.
function hasSearchFlag(name: string): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has(name);
}

// «+» у знака монет в дебаг-витрине волны. Слушает DebugShopController.
export const DEBUG_COIN_EVENT = 'debug-coins';

// «+» у знака очков в дебаг-витрине после гибели. Слушает DebugProgressShopController.
export const DEBUG_SCORE_EVENT = 'debug-score';

// Кнопка тихой паузы на дебаг-счёте. Слушает DebugQuietPause, как пробел.
export const DEBUG_QUIET_PAUSE_EVENT = 'debug-quiet-pause';

// Кнопка пропуска волны на дебаг-счёте. Слушает DebugWaveManager, как N.
export const DEBUG_SKIP_WAVE_EVENT = 'debug-skip-wave';

// Кнопка перезапуска волны на дебаг-счёте. Слушает DebugWaveManager, как R.
// Сцена на том же событии закрывает магазин волны, не запуская следующую.
export const DEBUG_RESTART_WAVE_EVENT = 'debug-restart-wave';

// Кнопка проигрыша на дебаг-счёте. Слушает DebugRunCommands, как F.
export const DEBUG_FORFEIT_EVENT = 'debug-forfeit';

// В начале каждой партии createRun заново задаёт темп врагов в общем registry игры.
// Если ключа ещё нет или там не число, темп равен 1. Выше max и ниже 1 значение не уходит.
export function enemyHasteOf(registry: { get(key: string): unknown }): number {
  const raw = registry.get(ENEMY_HASTE.key);
  const value = typeof raw === 'number' ? raw : 1;
  return Math.min(ENEMY_HASTE.max, Math.max(1, value));
}

// В подарочной сборке витрины и подсказки показывают единую цену.
export const giftPrice = import.meta.env.MODE === 'gift' ? 1 : null;
