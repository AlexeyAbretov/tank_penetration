// Состав навесок танка по уже взятым слотам. Ранг картинку не меняет, танк сборку не читает.
import type { SpecializationId } from '@/specializations/specializationIds';

export function tankLookIds(
  owned: readonly { id: SpecializationId }[],
): SpecializationId[] {
  const ids: SpecializationId[] = [];
  for (const slot of owned) {
    if (!ids.includes(slot.id)) {
      ids.push(slot.id);
    }
  }
  return ids;
}

export function sameTankLook(
  current: readonly SpecializationId[],
  next: readonly SpecializationId[],
): boolean {
  return current.length === next.length && current.every((id, index) => id === next[index]);
}
