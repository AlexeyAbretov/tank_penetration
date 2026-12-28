// Столб дыма над сгоревшей машиной. Пикап, багги и вертолёт зовут его с остова.
// Очаги босса ставят тот же столб через wreckBurn. Эмиттер живёт, пока обломок, на котором он сидит, не исчезнет.

import type Phaser from 'phaser';
import { smokePuffKey } from './smokePuff';

export function wreckSmokeAt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  scale = 1,
): Phaser.GameObjects.Particles.ParticleEmitter {
  const smoke = scene.add.particles(x, y, smokePuffKey(scene), {
    lifespan: { min: 900, max: 1700 },
    frequency: 110,
    quantity: 1,
    speed: { min: 10 * scale, max: 28 * scale },
    angle: { min: -105, max: -75 },
    scale: { start: 0.35 * scale, end: 1.6 * scale },
    alpha: { start: 0.72, end: 0 },
    color: [0xd8d0c4, 0xa09890, 0x6a645c],
    gravityY: -18 * scale,
  });
  smoke.setDepth(12);
  return smoke;
}
