// Точка опоры задаёт порядок отрисовки наземных врагов и стоящих на земле объектов.
import { GAME } from '@/gameConfig';

export function groundDepth(y: number): number {
  return 9 + Math.min(1, Math.max(0, y / GAME.height)) * 3.8;
}
