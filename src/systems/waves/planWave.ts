// Очередь обычной партии в порядке выхода. Для расчёта нужны только правила видов.
import type { EnemySaveKind } from '@/types/EnemySave';

export const MAX_WAVE_SIZE = 100;
const START_COUNT = 5;
const STEP_EVERY = 5;
const REINFORCEMENTS = ['truck', 'rocket', 'buggy', 'heli'] as const;
// Пятёрки между боссами: 5, 15, 25 и дальше. Пока открыт один сценарий.
const MEAT_FROM = 5;
const MEAT_SIZE = 3;
const MEAT_GUNNERS_FROM = 15;

type Debut = { readonly debutWave: number };
type Boss = { appearanceOn(wave: number): number };
type WaveKinds = Record<(typeof REINFORCEMENTS)[number], Debut> & {
  gunner: Debut;
  super: Boss;
  carrier: Boss & Debut & { readonly maxOnField: number };
  btr: Debut;
  howitzer: Debut;
};

// До начала общей шкалы выходит ровно один босс с особыми запасом и наградой.
const INTRO = { 10: 'super', 20: 'tank', 30: 'carrier', 40: 'btr' } as const;

export const LAST_INTRO_WAVE = Math.max(...Object.keys(INTRO).map(Number));

// Вертолёт впервые выходит на волне после последнего знакомства с боссом.
// Песочница идёт до следующей босс-волны, чтобы эту машину было видно.
export const SANDBOX_LAST_WAVE = LAST_INTRO_WAVE + 10;

export function introBoss(wave: number) {
  // 50-я — знакомство с САУ. В INTRO её нет: иначе LAST_INTRO_WAVE станет 50 и сдвинет шкалу.
  if (wave === 50) {
    return 'howitzer' as const;
  }
  return Object.hasOwn(INTRO, wave) ? INTRO[wave as keyof typeof INTRO] : null;
}

export function isBossWave(wave: number): boolean {
  return wave > 0 && wave % 10 === 0;
}

// Особая волна занимает пятёрку и не пересекается с боссом на десятке.
export function isMeatGrinderWave(wave: number): boolean {
  return wave >= MEAT_FROM && wave % 10 === 5;
}

// Половина номера волны, не ниже 1. Скорость шага при этом остаётся полной.
export function meatAssaultHp(wave: number): number {
  return Math.max(1, Math.round(wave / 2));
}

// После четырёх ознакомительных волн шкала сдвигается на 40. 50-я считается как 10-я,
// но на поле в этот номер выходит САУ, а не суперсолдат.
export function scaledBossWave(wave: number): number {
  return wave - LAST_INTRO_WAVE;
}

// Каждые три выхода добавляется одно тело до предела вида.
export function bossGroupSize(appearance: number, limit = 5): number {
  return Math.min(limit, 1 + Math.floor((appearance - 1) / 3));
}

function planBosses(wave: number, kinds: WaveKinds): EnemySaveKind[] {
  const intro = introBoss(wave);
  if (intro) {
    return [intro];
  }
  const scaled = scaledBossWave(wave);
  const appearance = kinds.super.appearanceOn(scaled);
  // Ведущий чередуется. Место второго и следующих танков занимает суперсолдат.
  const tankSlot = appearance % 2 === 0 ? 0 : 1;
  const units: EnemySaveKind[] = [];
  const count = bossGroupSize(appearance);
  for (let i = 0; i < count; i += 1) {
    units.push(i === tankSlot ? 'tank' : 'super');
  }
  const { carrier, btr } = kinds;
  if (scaled >= carrier.debutWave) {
    const carriers = bossGroupSize(carrier.appearanceOn(scaled), carrier.maxOnField);
    for (let i = 0; i < carriers; i += 1) {
      units.push('carrier');
    }
  }
  if (scaled >= btr.debutWave) {
    units.push('btr');
  }
  // С 60-й одна САУ стоит рядом с теми боссами, кто на этой волне уже есть.
  if (scaled >= kinds.howitzer.debutWave) {
    units.push('howitzer');
  }
  return units;
}

export function planWave(wave: number, kinds: WaveKinds): EnemySaveKind[] {
  if (wave < 1) {
    return [];
  }
  if (isBossWave(wave)) {
    return planBosses(wave, kinds);
  }
  if (isMeatGrinderWave(wave)) {
    return planMeatGrinder(wave, kinds);
  }
  return planRegular(wave, kinds);
}

// Обычный отряд копится с первой волны, даже если пятёрка на поле вышла мясорубкой.
function planRegular(wave: number, kinds: WaveKinds): EnemySaveKind[] {
  const gunner = kinds.gunner.debutWave;
  const units: EnemySaveKind[] = Array(START_COUNT).fill('assault');
  if (gunner <= 1) {
    units[START_COUNT - 1] = 'gunner';
  }
  // История отряда включает дебют на босс-волне, даже если на поле вышли только боссы.
  const pool: EnemySaveKind[] = ['assault', 'gunner'];
  for (let w = 1; w <= wave && units.length < MAX_WAVE_SIZE; w += 1) {
    if (w > 1 && w <= gunner) {
      units.push(w === gunner ? 'gunner' : 'assault');
    }
    // Дебют заменяет очередной шаг. При совпадении дат в отряд сразу попадает
    // только первый вид, а со следующей волны в круг входят все дебютанты.
    let debut: EnemySaveKind | undefined;
    for (const kind of REINFORCEMENTS) {
      if (kinds[kind].debutWave === w) {
        debut ??= kind;
        pool.push(kind);
      }
    }
    if (debut && units.length < MAX_WAVE_SIZE) {
      units.push(debut);
    } else if (w > gunner && w > 1 && (w - gunner) % STEP_EVERY === 0) {
      const step = (w - gunner) / STEP_EVERY;
      units.push(pool[step % pool.length]);
    }
  }
  return units;
}

// Толпа слабых штурмовиков. С 15-й сзади остаются стрелки: волна сохраняет огонь с рубежа.
function planMeatGrinder(wave: number, kinds: WaveKinds): EnemySaveKind[] {
  const total = Math.min(MAX_WAVE_SIZE, planRegular(wave, kinds).length * MEAT_SIZE);
  const gunners = wave >= MEAT_GUNNERS_FROM && kinds.gunner.debutWave <= wave
    ? Math.min(4, 2 + Math.floor((wave - MEAT_GUNNERS_FROM) / 10))
    : 0;
  const held = Math.min(gunners, Math.max(0, total - 1));
  return [...Array(total - held).fill('assault' as const), ...Array(held).fill('gunner' as const)];
}
