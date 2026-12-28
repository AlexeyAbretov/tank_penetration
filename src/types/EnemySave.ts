// Снимок врага и фазы волны. И сохранение, и менеджер волн читают эти типы,
// не таща друг друга целиком.

// Короткое имя вида для сохранения партии. Имя класса после сборки Vite может измениться,
// поэтому в localStorage пишется эта строка, а не AssaultInfantry.
export const ENEMY_KINDS = ['assault', 'gunner', 'truck', 'rocket', 'buggy', 'heli', 'super', 'tank', 'carrier', 'btr', 'howitzer'] as const;
export type EnemySaveKind = (typeof ENEMY_KINDS)[number];

export type EnemySave = {
  kind: EnemySaveKind;
  x: number;
  y: number;
  hp: number;
  pace: number;
  // Место в очереди волны. Доля кассы босса от него. Старые записи поля не имеют.
  slot?: number;
  // Сколько солдат БТР уже выпустил. Старые записи и прочие виды поля не имеют.
  dropped?: number;
  // Фаза ракетчика после рубежа. Старые записи поля не имеют: сидит как раньше.
  shift?: 'recoil' | 'seek' | 'move' | 'aim';
  // Остаток паузы до следующей ракеты. Старые записи ждут обычные 350 мс.
  wait?: number;
  // Остаток паузы отдачи. Нужен только фазе recoil.
  pause?: number;
  // Куда идёт смена позиции ракетчика или шаг штурмовика. Нет точки — линия не меняется.
  postX?: number;
  postY?: number;
  // Сколько ракет уже ушло после прошлого длинного ухода. Кошмар читает это число.
  shots?: number;
  // Куда штурмовик смещается по высоте. Старые записи поля не имеют: идёт по сохранённой линии.
};

export type WavePhase = 'combat' | 'shop';
