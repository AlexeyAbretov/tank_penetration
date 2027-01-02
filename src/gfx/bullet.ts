// Общий силуэт пули врагов и башенного пулемёта. Нос смотрит вправо по оси полёта.

import type { Scene } from 'phaser';
import { bake } from './bake';
import { BULLET_FRAME, type BulletPaint } from './looks';

export function ensureBulletTexture(scene: Scene, key: string, paint: BulletPaint): void {
  if (scene.textures.exists(key)) {
    return;
  }
  bake(scene, key, BULLET_FRAME.w, BULLET_FRAME.h, (g) => {
    // Ступени контура сохраняют остриё при повороте маленького кадра.
    g.fillStyle(0x291f20);
    g.fillRect(2, 0, 9, 8);
    g.fillRect(1, 1, 13, 6);
    g.fillRect(14, 2, 2, 4);
    g.fillRect(16, 3, 1, 2);

    g.fillStyle(paint.shadow);
    g.fillRect(2, 1, 9, 6);
    g.fillRect(11, 2, 3, 4);
    g.fillRect(14, 3, 2, 2);
    g.fillStyle(paint.body);
    g.fillRect(2, 1, 9, 4);
    g.fillRect(11, 2, 2, 3);
    g.fillRect(13, 3, 2, 1);
    g.fillStyle(paint.highlight);
    g.fillRect(2, 2, 1, 2);
    g.fillRect(5, 2, 6, 1);
    g.fillRect(11, 3, 2, 1);
    g.fillStyle(0x49342a);
    g.fillRect(3, 1, 1, 6);
  });
}
