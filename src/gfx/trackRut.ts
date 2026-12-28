// Отпечаток трака гусеницы. Его кладут тяжёлый танк и САУ: грунт по краям, вдавленные башмаки внутри.

import type Phaser from 'phaser';
import { bake } from './bake';

export const trackRutKey = 'track-rut';
// Повтор башмаков. Полоса длиннее этого куска и кладёт его встык.
export const trackRutStep = 16;
// След живого хода. После гибели он гаснет и не остаётся следующим волнам.
export const trackRutFadeMs = 500;

export function ensureTrackRut(scene: Phaser.Scene, height: number): void {
  if (scene.textures.exists(trackRutKey)) {
    return;
  }
  bake(scene, trackRutKey, trackRutStep, height, (g) => {
    const w = trackRutStep;
    g.fillStyle(0x3a2818, 0.92);
    g.fillRect(0, 0, w, height);
    g.fillStyle(0x24180f, 0.95);
    for (let x = 0; x < w; x += 8) {
      g.fillRect(x, 2, 5, height - 4);
    }
    g.fillStyle(0x8d7356, 0.7);
    g.fillRect(0, 0, w, 1);
    g.fillRect(0, height - 1, w, 1);
    g.fillStyle(0xc4a882, 0.65);
    g.fillRect(2, 0, 2, 1);
    g.fillRect(11, height - 1, 2, 1);
  });
}
