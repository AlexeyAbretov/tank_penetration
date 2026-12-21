// Что сцена сообщает бою. Тип отдельно, чтобы его можно было прочитать, не импортируя класс боя.

export type CombatCallbacks = {
  onTankShot?: () => void;
  markGround?: (kind: 'shell' | 'fire', x: number, y: number) => void;
  onKill: (coinReward: number, scoreReward: number) => void;
  baseHealthRatio: () => number;
  onBaseHit: (amount: number) => void;
};
