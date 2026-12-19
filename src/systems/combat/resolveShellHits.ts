// Кандидаты на прямое попадание снаряда в порядке первого входа в круги целей.

type Step = { x0: number; y0: number; x1: number; y1: number };
export type ShellHitbox<T> = { target: T; x: number; y: number; radius: number };
type ShellHit<T> = { target: T; along: number };

export function resolveShellHits<T>(step: Step, hitboxes: readonly ShellHitbox<T>[]): ShellHit<T>[] {
  const dx = step.x1 - step.x0;
  const dy = step.y1 - step.y0;
  const lengthSq = dx * dx + dy * dy;
  const hits: ShellHit<T>[] = [];

  for (const { target, x, y, radius } of hitboxes) {
    const cx = x - step.x0;
    const cy = y - step.y0;
    const radiusSq = radius * radius;
    // На кадре выстрела отрезок может быть точкой. Край круга тоже считается.
    if (cx * cx + cy * cy <= radiusSq) {
      hits.push({ target, along: 0 });
      continue;
    }
    const projection = cx * dx + cy * dy;
    if (projection <= 0) {
      continue;
    }

    // От проекции центра отступаем на половину хорды до ближнего края круга.
    const cross = cx * dy - cy * dx;
    const discriminant = radiusSq * lengthSq - cross * cross;
    if (discriminant < 0) {
      continue;
    }
    const along = (projection - Math.sqrt(discriminant)) / lengthSq;
    if (along <= 1) {
      hits.push({ target, along });
    }
  }

  // Стабильная сортировка при одновременном входе сохраняет порядок входного списка.
  return hits.sort((a, b) => a.along - b.along);
}
