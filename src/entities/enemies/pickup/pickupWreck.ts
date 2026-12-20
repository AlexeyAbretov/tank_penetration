// Шов, спущенные шины и лежащий под днищем пулемёт пикапа.

import type Phaser from 'phaser';
import { cutWreck } from '@/gfx/cutWreck';

const spec = {
  wheelSlot,
  loosePart: isLaidGun,
  splitX: 77,
  wheels: [
    { x0: 14, y0: 59, x1: 36, y1: 67 },
    { x0: 88, y0: 59, x1: 118, y1: 68 },
  ],
  gun: { x0: 38, x1: 87, y0: 60, y1: 68, topX: 57 },
};

export function cutPickupWreck(scene: Phaser.Scene, key: string, frame: { w: number; h: number }) {
  return cutWreck(scene, key, frame, spec);
}

function wheelSlot(x: number, y: number): number {
  const wheels = spec.wheels;
  for (let i = 0; i < wheels.length; i += 1) {
    const wheel = wheels[i];
    if (!wheel) {
      continue;
    }
    if (x >= wheel.x0 && x <= wheel.x1 && y >= wheel.y0 && y <= wheel.y1) {
      return i;
    }
  }
  return -1;
}

// Верхняя кромка y0 слева ещё днище. Ствол начинается правее topX.
function isLaidGun(x: number, y: number): boolean {
  const gun = spec.gun;
  if (x < gun.x0 || x > gun.x1 || y < gun.y0 || y > gun.y1) {
    return false;
  }
  return y > gun.y0 || x >= gun.topX;
}
