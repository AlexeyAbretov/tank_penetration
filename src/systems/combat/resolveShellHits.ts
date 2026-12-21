// Кандидаты на прямое попадание снаряда в порядке первого входа в фигуры целей.
// Пехота и лёгкая техника держат круг. Тяжёлый танк, дрономатка и БТР — прямоугольник корпуса:
// круг по ширине низкой машины захватывал бы воздух над крышей и под днищем.

type Step = { x0: number; y0: number; x1: number; y1: number };
export type ShellRect = { left: number; top: number; right: number; bottom: number };
export type ShellHitbox<T> =
  | { target: T; x: number; y: number; radius: number }
  | ({ target: T } & ShellRect);
type ShellHit<T> = { target: T; along: number };

function isRect<T>(box: ShellHitbox<T>): box is { target: T } & ShellRect {
  return 'left' in box;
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

export function resolveShellHits<T>(step: Step, hitboxes: readonly ShellHitbox<T>[]): ShellHit<T>[] {
  const hits: ShellHit<T>[] = [];

  for (const box of hitboxes) {
    const along = isRect(box) ? rectAlong(step, box) : circleAlong(step, box.x, box.y, box.radius);
    if (along !== null) {
      hits.push({ target: box.target, along });
    }
  }

  // Стабильная сортировка при одновременном входе сохраняет порядок входного списка.
  return hits.sort((a, b) => a.along - b.along);
}
