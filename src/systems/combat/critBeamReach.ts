// Длина луча крита до первого входа в ту же фигуру, в которую входит снаряд.
// Луч цель выстрела не выбирает: функция только меряет картинку.

import { resolveShellHits, type ShellHitbox } from './resolveShellHits';

export function critBeamReach<T>(
  x: number,
  y: number,
  angle: number,
  maxPx: number,
  hitboxes: readonly ShellHitbox<T>[],
): number {
  if (!(maxPx > 0)) {
    return 0;
  }
  const step = {
    x0: x,
    y0: y,
    x1: x + Math.cos(angle) * maxPx,
    y1: y + Math.sin(angle) * maxPx,
  };
  const hit = resolveShellHits(step, hitboxes)[0];
  return hit ? hit.along * maxPx : maxPx;
}

// Длина луча до первой границы поля. Старт уже снаружи даёт 0.
export function critBeamFieldReach(
  x: number,
  y: number,
  angle: number,
  left: number,
  right: number,
  top: number,
  bottom: number,
): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let reach = Infinity;
  if (dx > 0) {
    reach = Math.min(reach, (right - x) / dx);
  } else if (dx < 0) {
    reach = Math.min(reach, (left - x) / dx);
  }
  if (dy > 0) {
    reach = Math.min(reach, (bottom - y) / dy);
  } else if (dy < 0) {
    reach = Math.min(reach, (top - y) / dy);
  }
  if (!Number.isFinite(reach) || reach < 0) {
    return 0;
  }
  return reach;
}
