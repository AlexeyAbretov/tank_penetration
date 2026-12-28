// Кандидаты на прямое попадание снаряда в порядке первого входа в фигуры целей.
// Ударный дрон держит круг. Дрономатка —
// прямоугольник фигуры: круг по ширине низкой машины уходил над крышей и под днищем.
// У тяжёлого танка башенка, башня, корма, лоб, корпус, гусеница и части повёрнутой пушки.
// У БТР башенка, крыша, нос, корпус, колёса и части повёрнутой пушки.
// У САУ ступени поднятого ствола, рубка, скос корпуса и гусеница.
// У пикапа на ходу голова стрелка, пулемёт, кабина, кузов и колёса; на рубеже тело и части повёрнутого пулемёта.
// У багги носики ракет, блок, кабина, капот, кузов, днище и колёса.
// У вертолёта винты, хвост, кабина, фюзеляж, салазки и части повёрнутого пулемёта.
// У ракетчика на колене прямоугольник стойки.
// У штурмовика фигура из трёх прямоугольников: иначе ствол тянул воздух над собой и под собой.
// У стрелка на шаге каска, грудь, винтовка и ноги; на стрельбе тело и части повёрнутой винтовки.
// У ракетчика на шаге тоже три: каска, труба с грудью и ноги.
// У суперсолдата фигура из частей силуэта: на беге пулемёт в кадре, на стрельбе — отдельные части ствола.

type Step = { x0: number; y0: number; x1: number; y1: number };
export type ShellRect = { left: number; top: number; right: number; bottom: number };
export type ShellHitbox<T> =
  | { target: T; x: number; y: number; radius: number }
  | ({ target: T } & ShellRect)
  | { target: T; rects: readonly ShellRect[] };
type ShellHit<T> = { target: T; along: number };
export type ShellExit = { x: number; y: number; travel: number };

function isRect<T>(box: ShellHitbox<T>): box is { target: T } & ShellRect {
  return 'left' in box;
}

function isCompound<T>(box: ShellHitbox<T>): box is { target: T; rects: readonly ShellRect[] } {
  return 'rects' in box;
}

// Первый вход в любую часть. Касание грани считается попаданием.
function compoundAlong(step: Step, rects: readonly ShellRect[]): number | null {
  let best: number | null = null;
  for (const rect of rects) {
    const along = rectAlong(step, rect);
    if (along !== null && (best === null || along < best)) {
      best = along;
    }
  }
  return best;
}

// Доля пути до ближнего края круга. Касание края считается входом.
function circleAlong(step: Step, x: number, y: number, radius: number): number | null {
  const dx = step.x1 - step.x0;
  const dy = step.y1 - step.y0;
  const lengthSq = dx * dx + dy * dy;
  const cx = x - step.x0;
  const cy = y - step.y0;
  const radiusSq = radius * radius;
  // На кадре выстрела отрезок может быть точкой. Край круга тоже считается.
  if (cx * cx + cy * cy <= radiusSq) {
    return 0;
  }
  const projection = cx * dx + cy * dy;
  if (projection <= 0) {
    return null;
  }

  // От проекции центра отступаем на половину хорды до ближнего края круга.
  const cross = cx * dy - cy * dx;
  const discriminant = radiusSq * lengthSq - cross * cross;
  if (discriminant < 0) {
    return null;
  }
  const along = (projection - Math.sqrt(discriminant)) / lengthSq;
  return along <= 1 ? along : null;
}

// Доля пути до входа в прямоугольник. Касание грани считается попаданием.
export function rectAlong(step: Step, box: ShellRect): number | null {
  const dx = step.x1 - step.x0;
  const dy = step.y1 - step.y0;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) {
      return q >= 0;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) {
        return false;
      }
      if (r > t0) {
        t0 = r;
      }
    } else {
      if (r < t0) {
        return false;
      }
      if (r < t1) {
        t1 = r;
      }
    }
    return true;
  };
  if (
    !clip(-dx, step.x0 - box.left) ||
    !clip(dx, box.right - step.x0) ||
    !clip(-dy, step.y0 - box.top) ||
    !clip(dy, box.bottom - step.y0)
  ) {
    return null;
  }
  return t0;
}

// Дальний край круга вдоль луча. Старт внутри фигуры тоже даёт точку выхода.
function circleExitPoint(
  step: Step,
  x: number,
  y: number,
  radius: number,
): { x: number; y: number } | null {
  const dx = step.x1 - step.x0;
  const dy = step.y1 - step.y0;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) {
    return null;
  }
  const fx = step.x0 - x;
  const fy = step.y0 - y;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const disc = b * b - 4 * lengthSq * c;
  if (disc < 0) {
    return null;
  }
  const along = (-b + Math.sqrt(disc)) / (2 * lengthSq);
  if (along < 0) {
    return null;
  }
  return { x: step.x0 + dx * along, y: step.y0 + dy * along };
}

// Дальняя грань прямоугольника вдоль луча. Луч не режется концом шага: выход может быть дальше кадра.
function rectExitPoint(step: Step, box: ShellRect): { x: number; y: number } | null {
  const dx = step.x1 - step.x0;
  const dy = step.y1 - step.y0;
  let t0 = -Infinity;
  let t1 = Infinity;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) {
      return q >= 0;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) {
        return false;
      }
      if (r > t0) {
        t0 = r;
      }
    } else {
      if (r < t0) {
        return false;
      }
      if (r < t1) {
        t1 = r;
      }
    }
    return true;
  };
  if (
    !clip(-dx, step.x0 - box.left) ||
    !clip(dx, box.right - step.x0) ||
    !clip(-dy, step.y0 - box.top) ||
    !clip(dy, box.bottom - step.y0)
  ) {
    return null;
  }
  if (t1 < 0) {
    return null;
  }
  return { x: step.x0 + dx * t1, y: step.y0 + dy * t1 };
}

// Точка, где снаряд покидает фигуру. На кадре выстрела шаг нулевой — курс берётся из fallback.
export function shellExit<T>(
  step: Step,
  box: ShellHitbox<T>,
  travelFallback: number,
): ShellExit | null {
  let dx = step.x1 - step.x0;
  let dy = step.y1 - step.y0;
  let travel = travelFallback;
  if (dx === 0 && dy === 0) {
    dx = Math.cos(travelFallback);
    dy = Math.sin(travelFallback);
  } else {
    travel = Math.atan2(dy, dx);
  }
  const ray = { x0: step.x0, y0: step.y0, x1: step.x0 + dx, y1: step.y0 + dy };
  const point = isCompound(box)
    ? compoundExitPoint(ray, box.rects)
    : isRect(box)
      ? rectExitPoint(ray, box)
      : circleExitPoint(ray, box.x, box.y, box.radius);
  return point ? { ...point, travel } : null;
}

// Дальний выход из объединения частей: осколок кассеты проходит всю фигуру, не одну каску.
function compoundExitPoint(
  step: Step,
  rects: readonly ShellRect[],
): { x: number; y: number } | null {
  const dx = step.x1 - step.x0;
  const dy = step.y1 - step.y0;
  let best: { x: number; y: number } | null = null;
  let bestAlong = -Infinity;
  for (const rect of rects) {
    const point = rectExitPoint(step, rect);
    if (!point) {
      continue;
    }
    const along = dx !== 0 ? (point.x - step.x0) / dx : (point.y - step.y0) / dy;
    if (along > bestAlong) {
      bestAlong = along;
      best = point;
    }
  }
  return best;
}

export function resolveShellHits<T>(step: Step, hitboxes: readonly ShellHitbox<T>[]): ShellHit<T>[] {
  const hits: ShellHit<T>[] = [];

  for (const box of hitboxes) {
    const along = isCompound(box)
      ? compoundAlong(step, box.rects)
      : isRect(box)
        ? rectAlong(step, box)
        : circleAlong(step, box.x, box.y, box.radius);
    if (along !== null) {
      hits.push({ target: box.target, along });
    }
  }

  // Стабильная сортировка при одновременном входе сохраняет порядок входного списка.
  return hits.sort((a, b) => a.along - b.along);
}
