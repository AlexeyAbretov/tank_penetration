// Куда штурмовику сместиться по высоте. Соседей, мины и пятна сюда передаёт бой:
// сам солдат чужие вещи на поле не ищет.

import { Mines } from '@/abilities/mines/Mines';

export const ASSAULT_LANE = { min: 168, max: 544 } as const;
// Зазор строя на марше. Черновик держал 70–90 px, здесь середина.
export const ASSAULT_GAP = 80;
// Живой рядом с разрывом отходит, даже если сам урон его не снял.
export const ASSAULT_SCARE = 80;
export const ASSAULT_DODGE = 56;
// Полоса срабатывания мины: 22 px плюс отпечаток заряда.
export const MINE_LANE = 22 + Mines.footprint;
const STEP = 8;
const DODGE_STEPS = [ASSAULT_DODGE, 40, 70] as const;

export type AssaultLaneReason = 'space' | 'dodge' | 'patch';

export type AssaultLaneQuery = {
  x: number;
  y: number;
  reason: AssaultLaneReason;
  blastY?: number;
  mines: readonly { x: number; y: number }[];
  patches: readonly { x: number; y: number; radius: number }[];
  others: readonly { y: number }[];
};

// Новая высота в полосе появления. null — свободной линии нет, солдат остаётся на своей.
export function pickAssaultLane(query: AssaultLaneQuery): number | null {
  if (query.reason === 'space' && nearestGap(query.y, query.others) >= ASSAULT_GAP) {
    return null;
  }
  if (query.reason === 'patch' && !pathHitsPatch(query.x, query.y, query.patches)) {
    return null;
  }
  const candidates = laneCandidates(query);
  let best: { y: number; score: number } | null = null;
  for (const y of candidates) {
    const score = scoreLane(query, y);
    if (score === null) {
      continue;
    }
    if (!best || score > best.score) {
      best = { y, score };
    }
  }
  return best?.y ?? null;
}

function laneCandidates(query: AssaultLaneQuery): number[] {
  if (query.reason === 'dodge') {
    const away = dodgeHeading(query);
    const ys: number[] = [];
    for (const step of DODGE_STEPS) {
      ys.push(query.y + away * step, query.y - away * step);
    }
    return ys;
  }
  if (query.reason === 'space') {
    const away = spaceHeading(query);
    return [query.y + away * ASSAULT_GAP, query.y - away * ASSAULT_GAP];
  }
  const ys: number[] = [];
  for (let y = ASSAULT_LANE.min; y <= ASSAULT_LANE.max; y += STEP) {
    ys.push(y);
  }
  return ys;
}

function scoreLane(query: AssaultLaneQuery, y: number): number | null {
  if (y < ASSAULT_LANE.min || y > ASSAULT_LANE.max) {
    return null;
  }
  if (Math.abs(y - query.y) < 20) {
    return null;
  }
  // Своя линия слепая: новую высоту берём только если оставшийся путь не режет мину и пятно.
  if (pathHitsMine(query.x, y, query.mines) || pathHitsPatch(query.x, y, query.patches)) {
    return null;
  }
  const gap = nearestGap(y, query.others);
  if (query.reason === 'space' && gap < ASSAULT_GAP) {
    return null;
  }
  let score = 40 + Math.min(gap, ASSAULT_GAP * 2) * 0.2;
  score -= Math.abs(y - query.y) * 0.05;
  if (query.reason === 'dodge' && query.blastY !== undefined) {
    score += Math.sign(y - query.y) === Math.sign(query.y - query.blastY) ? 12 : 0;
  }
  return score;
}

function dodgeHeading(query: AssaultLaneQuery): number {
  if (query.blastY !== undefined && query.blastY !== query.y) {
    return query.y >= query.blastY ? 1 : -1;
  }
  return spaceHeading(query);
}

function spaceHeading(query: AssaultLaneQuery): number {
  let nearest = Infinity;
  let mark = query.y;
  for (const other of query.others) {
    const gap = Math.abs(other.y - query.y);
    if (gap < nearest) {
      nearest = gap;
      mark = other.y;
    }
  }
  if (nearest === Infinity || mark === query.y) {
    const up = query.y - ASSAULT_LANE.min;
    const down = ASSAULT_LANE.max - query.y;
    return up <= down ? -1 : 1;
  }
  return mark > query.y ? -1 : 1;
}

function nearestGap(y: number, others: readonly { y: number }[]): number {
  let best = Infinity;
  for (const other of others) {
    best = Math.min(best, Math.abs(other.y - y));
  }
  return best;
}

// Оставшийся путь влево на этой высоте. Мина позади уже не на пути.
export function pathHitsMine(
  x: number,
  y: number,
  mines: readonly { x: number; y: number }[],
): boolean {
  return mines.some((mine) => mine.x <= x + MINE_LANE && Math.abs(y - mine.y) <= MINE_LANE);
}

export function pathHitsPatch(
  x: number,
  y: number,
  patches: readonly { x: number; y: number; radius: number }[],
): boolean {
  return patches.some((patch) => {
    if (patch.x - patch.radius > x) {
      return false;
    }
    const closestX = Math.min(x, Math.max(0, patch.x));
    return Math.hypot(closestX - patch.x, y - patch.y) < patch.radius;
  });
}
