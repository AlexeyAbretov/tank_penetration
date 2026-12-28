// Несколько очагов пламени и дыма на остове босса.
// Тяжёлый танк, дрономатка, БТР и САУ передают точки на своём кадре уже в мире.

import Phaser from 'phaser';
import { flamePuffKey } from './flamePuff';
import { wreckSmokeAt } from './wreckSmoke';

export type WreckSeat = {
  x: number;
  y: number;
  power?: number;
};

export type WreckFocus = {
  x: number;
  y: number;
  power?: number;
};

export type WreckBurn = {
  destroy(): void;
};

// Точка кадра остова в мире. Опора — посадка остова, не живого корпуса.
export function wreckSeatAt(
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  frame: { w: number; h: number },
  fit: { originX: number; originY: number },
  seat: { x: number; y: number },
): { x: number; y: number } {
  return {
    x: x + (seat.x - fit.originX * frame.w) * scaleX,
    y: y + (seat.y - fit.originY * frame.h) * scaleY,
  };
}

export function wreckFociAt(
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  frame: { w: number; h: number },
  fit: { originX: number; originY: number },
  seats: readonly WreckSeat[],
): WreckFocus[] {
  return seats.map((seat) => ({
    ...wreckSeatAt(x, y, scaleX, scaleY, frame, fit, seat),
    power: seat.power,
  }));
}

export function wreckBurnAt(
  scene: Phaser.Scene,
  foci: readonly WreckFocus[],
  scale = 1,
  depth = 12,
): WreckBurn {
  const emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  for (const focus of foci) {
    const power = focus.power ?? 1;
    const size = power * scale;
    const flame = scene.add.particles(focus.x, focus.y, flamePuffKey(scene), {
      lifespan: { min: 280, max: 540 },
      frequency: Math.max(48, Math.round(78 / Math.max(0.5, power))),
      quantity: 1,
      speedX: { min: -14 * size, max: 14 * size },
      speedY: { min: -62 * size, max: -22 * size },
      scale: { start: 0.48 * size, end: 1.2 * size },
      alpha: { start: 0.92, end: 0 },
      color: [0xfff0a8, 0xff9a28, 0xe04010],
      blendMode: Phaser.BlendModes.ADD,
      gravityY: -18 * size,
    });
    flame.setDepth(depth);
    // Столб чуть выше языков, иначе дым садится в пламя.
    const smoke = wreckSmokeAt(scene, focus.x, focus.y - 8 * scale, 0.78 * size);
    smoke.setDepth(depth + 0.2);
    emitters.push(flame, smoke);
  }
  return {
    destroy() {
      for (const emitter of emitters) {
        if (emitter.scene) {
          emitter.destroy();
        }
      }
      emitters.length = 0;
    },
  };
}
