// Что сцена сообщает бою. Тип отдельно, чтобы его можно было прочитать, не импортируя класс боя.

export type CombatCallbacks = {
  onKill: (coinReward: number, scoreReward: number) => void;
  baseHealthRatio: () => number;
  onBaseHit: (amount: number) => void;
};
