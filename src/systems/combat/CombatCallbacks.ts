// Что сцена сообщает бою. Тип отдельно, чтобы его можно было прочитать, не импортируя класс боя.
// Сюда же сцена кладёт CombatStats: бой пишет уже случившиеся события учёта.

import type { CombatStats } from './CombatStats';
import type { FieldImpact } from './Landmarks';

export type CombatCallbacks = {
  onFieldImpact?: (impact: FieldImpact) => void;
  onTankShot?: () => void;
  markGround?: (kind: 'shell' | 'fire', x: number, y: number, radius?: number) => void;
  onKill: (coinReward: number, scoreReward: number) => void;
  baseHealthRatio: () => number;
  // true — база погибла, следующие касания в этом кадре не учитываются.
  onBaseHit: (amount: number) => boolean;
  stats?: CombatStats;
};
