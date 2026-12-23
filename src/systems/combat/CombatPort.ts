// Бой с точки зрения сцены: кадр, способности и перезарядка.
// Класс CombatSystem сюда не входит.

import type { AbilityController } from '@/abilities/AbilityController';
import type { WorldPoint } from '@/types/WorldPoint';

export type CombatPort = {
  readonly abilities: AbilityController;
  readonly flameCooldown: number;
  setFlameCooldown(ms: number): void;
  nuclearCloudLeft(): number;
  bomberBlastLeft(): number;
  // Правый край завесы, если она стоит. null — выстрел летит до танка.
  shieldFace(): number | null;
  shieldGlint(y: number): void;
  clearProjectiles(): void;
  // Магазин и выбор снимают ещё не вышедший второй снаряд: иначе он вылетит в начале следующей волны.
  dropPendingShot(): void;
  // Гибель базы: купленные машины рвутся хлопками и оставляют обломки.
  wreckGear(): void;
  captureMines(): { x: number; y: number }[];
  // Лежащая мина правее нового края сдвигается влево и не ложится на соседнюю.
  pullMines(): void;
  // Юнит и летящий снаряд правее нового края остаются на той же доле ширины.
  pullField(previousWidth: number): void;
  restoreMines(spots: { x: number; y: number }[]): void;
  captureFlameWall(): { points: { x: number; y: number }[]; left: number } | null;
  restoreFlameWall(saved: { points: { x: number; y: number }[]; left: number } | null): void;
  tick(delta: number, allowFire: boolean, autoFire: boolean): void;
  // Точка живой цели автонаведения в кадре. Та же, пока она не погибла. null — на поле никого.
  aimPoint(): WorldPoint | null;
};
