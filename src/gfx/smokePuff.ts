// Общий клуб дыма для частиц и спрайтов. Цвет и движение задаёт сам эффект.

import type Phaser from 'phaser';
import { bake } from './bake';

const PUFF_KEY = 'smoke-puff';

export function smokePuffKey(scene: Phaser.Scene): string {
  if (!scene.textures.exists(PUFF_KEY)) {
    bake(scene, PUFF_KEY, 32, 32, (g) => {
      g.fillStyle(0xffffff, 0.18);
      g.fillCircle(16, 16, 15);
      g.fillStyle(0xffffff, 0.4);
      g.fillCircle(16, 16, 9);
      g.fillStyle(0xffffff, 0.75);
      g.fillCircle(16, 16, 4);
    });
  }
  return PUFF_KEY;
}
