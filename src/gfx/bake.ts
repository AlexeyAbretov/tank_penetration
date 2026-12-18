// Сохраняет рисунок как текстуру Phaser и убирает временный объект со сцены.

import type Phaser from 'phaser';

export function bake(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw?: (g: Phaser.GameObjects.Graphics) => void,
): void {
  const g = scene.add.graphics();
  draw?.(g);
  g.generateTexture(key, width, height);
  g.destroy();
}
