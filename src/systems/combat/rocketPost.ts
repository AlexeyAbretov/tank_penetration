// Куда ракетчику сесть после пуска. Мины, пятна и соседние ракетчики сюда передаёт бой:
// сам солдат чужие вещи на поле не ищет.

import { RocketInfantry } from '@/entities/enemies/RocketInfantry';

export const ROCKET_LANE = { min: 168, max: 544 } as const;
const MIN_SHIFT = 20;
const RECENT_PAD = 32;
const GAP = 96;
const STEP = 12;

export type RocketShiftMode = 'standard' | 'veteran' | 'nightmare';

export type RocketPostQuery = {
  x: number;
  y: number;
  holdX: number;
  speed: number;
  waitMs: number;
  mode: RocketShiftMode;
  longShift: boolean;
  recentY?: readonly number[];
  heading?: number;
  mines: readonly { x: number; y: number; radius: number }[];
  patches: readonly { x: number; y: number; radius: number }[];
  others: readonly { x: number; y: number }[];
};

// Новая точка в пределах шага за оставшуюся паузу. null — безопасного места нет, остаётся стоять.
export function pickRocketPost(query: RocketPostQuery): { x: number; y: number } | null {
  const walkMs = query.waitMs - RocketInfantry.sitMs;
  const maxDist = query.speed * Math.max(0, walkMs) / 1000;
  if (maxDist < MIN_SHIFT) {
    return null;
  }
  // Сначала точки с зазором. Без такой точки не подходим ближе, чем уже стоим.
  const clear = bestPost(query, maxDist, true, true) ?? bestPost(query, maxDist, false, true);
  if (clear) {
    return clear;
  }
  const crowded = bestPost(query, maxDist, true, false) ?? bestPost(query, maxDist, false, false);
  if (!crowded) {
    return null;
  }
  const now = nearestOther(query.x, query.y, query.others);
  const next = nearestOther(crowded.x, crowded.y, query.others);
  return next + 1 < now ? null : crowded;
}

function bestPost(
  query: RocketPostQuery,
  maxDist: number,
  avoidRecent: boolean,
  avoidOthers: boolean,
): { x: number; y: number } | null {
  const xs = postXs(query);
  let best: { x: number; y: number; score: number } | null = null;
  for (const x of xs) {
    for (let y = ROCKET_LANE.min; y <= ROCKET_LANE.max; y += STEP) {
      const score = scorePost(query, x, y, maxDist, avoidRecent, avoidOthers);
      if (score === null) {
        continue;
      }
      if (!best || score > best.score) {
        best = { x, y, score };
      }
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

function postXs(query: RocketPostQuery): number[] {
  if (query.mode === 'standard') {
    return [query.holdX];
  }
  return [query.holdX, query.holdX + RocketInfantry.maxBack / 2, query.holdX + RocketInfantry.maxBack];
}

function scorePost(
  query: RocketPostQuery,
  x: number,
  y: number,
  maxDist: number,
  avoidRecent: boolean,
  avoidOthers: boolean,
): number | null {
  const dist = Math.hypot(x - query.x, y - query.y);
  if (dist < MIN_SHIFT || dist > maxDist) {
    return null;
  }
  if (blocked(x, y, query.mines) || blocked(x, y, query.patches)) {
    return null;
  }
  const recent = query.recentY ?? [];
  if (avoidRecent && recent.some((mark) => Math.abs(y - mark) < RECENT_PAD)) {
    return null;
  }
  const nearest = nearestOther(x, y, query.others);
  if (avoidOthers && nearest < GAP) {
    return null;
  }
  const dir = Math.sign(y - query.y);
  const heading = query.heading || openHeading(query.y, query.others);
  const previous = previousPost(query.y, recent);
  if (previous !== undefined && Math.abs(y - previous) < RECENT_PAD) {
    return null;
  }
  const reach = dist / maxDist;
  // По ходу шаг соседний. Разворот у края берёт почти весь запас, чтобы не сесть обратно.
  const turning = dir === -heading;
  const want = query.longShift || turning ? 0.92 : 0.58;
  let score = 40 - Math.abs(reach - want) * 50;
  if (dir === heading) {
    score += 24;
  }
  score += Math.min(nearest, GAP * 2) * 0.05;
  if (query.mode !== 'standard') {
    score += (x - query.holdX) * 0.08;
  }
  return score;
}

function previousPost(y: number, recent: readonly number[]): number | undefined {
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const mark = recent[i];
    if (mark !== undefined && Math.abs(mark - y) >= MIN_SHIFT) {
      return mark;
    }
  }
  return undefined;
}

function openHeading(y: number, others: readonly { y: number }[]): number {
  let nearest = Infinity;
  let mark = y;
  for (const other of others) {
    const gap = Math.abs(other.y - y);
    if (gap < nearest) {
      nearest = gap;
      mark = other.y;
    }
  }
  if (nearest === Infinity || mark === y) {
    return preferredHeading(y);
  }
  return mark > y ? -1 : 1;
}

// Пока хода хватает, держит сторону с большим запасом полосы, чтобы не качаться между двумя высотами.
function preferredHeading(y: number): number {
  const up = y - ROCKET_LANE.min;
  const down = ROCKET_LANE.max - y;
  return up <= down ? -1 : 1;
}

function blocked(
  x: number,
  y: number,
  spots: readonly { x: number; y: number; radius: number }[],
): boolean {
  return spots.some((spot) => Math.hypot(x - spot.x, y - spot.y) <= spot.radius);
}

function nearestOther(x: number, y: number, others: readonly { x: number; y: number }[]): number {
  let best = Infinity;
  for (const other of others) {
    best = Math.min(best, Math.hypot(x - other.x, y - other.y));
  }
  return best;
}
