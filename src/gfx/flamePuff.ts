// Общий клуб пламени для частиц. Цвет и движение задаёт сам эффект.

import type Phaser from 'phaser';
import { bake } from './bake';

const PUFF_KEY = 'flame-puff';

export function flamePuffKey(scene: Phaser.Scene): string {
  if (!scene.textures.exists(PUFF_KEY)) {
    bake(scene, PUFF_KEY, 32, 32, (g) => {
      g.fillStyle(0xffffff, 0.12);
      g.fillCircle(16, 16, 15);
      g.fillStyle(0xffffff, 0.35);
      g.fillCircle(16, 16, 10);
      g.fillStyle(0xffffff, 0.7);
      g.fillCircle(16, 16, 5);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(16, 16, 2);
    });
  }
  return PUFF_KEY;
}
