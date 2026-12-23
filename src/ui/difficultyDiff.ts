// Подпись отличия ступени. Проценты берутся из той же строки, что бой и магазины.
import { difficultyBadge } from '@/difficulty';
import { t } from '@/locale';

type ShownId = ReturnType<typeof difficultyBadge>['id'];

export function difficultyName(id: ShownId = difficultyBadge().id): string {
  return t().difficulty.options[id];
}

export function difficultyDiffView(id: ShownId = difficultyBadge().id): { title: string; body: string } {
  const copy = t().difficulty;
  const row = difficultyBadge(id);
  const head = row.price === null ? copy.sandboxHint : copy.stats(row.health, row.damage, row.price, row.reward);
  return { title: copy.options[row.id], body: `${head}\n\n${copy.diffs[row.id]}` };
}
