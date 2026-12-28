// Серия хлопков штурмовика по корпусу.
// Разбор корпусов базы и гибель тяжёлого танка, дрономатки, БТР и САУ зовут одну и ту же серию.
// Точки случайные внутри картинки и снимаются сразу: ионный разрез прячет спрайт на следующем кадре.

import type Phaser from 'phaser';
import { contactBlast } from './contactBlast';

// Пауза между хлопками, чтобы они читались по очереди.
const blastGapMs = 90;

export function blastAlong(
  scene: Phaser.Scene,
  hull: Phaser.GameObjects.Image,
  count: number,
): void {
  const bounds = hull.getBounds();
  const feetY = bounds.bottom;
  // Край кадра часто пустой: хлопок садится внутрь корпуса, как очаги остова.
  const insetX = Math.min(18, bounds.width * 0.18);
  const insetY = Math.min(10, bounds.height * 0.18);
  const left = bounds.x + insetX;
  const right = bounds.x + bounds.width - insetX;
  const top = bounds.y + insetY;
  const low = bounds.bottom - insetY;
  const shots = Math.max(1, count);
  for (let i = 0; i < shots; i += 1) {
    const x = left + (right - left) * Math.random();
    const chest = top + (low - top) * Math.random();
    const fire = (): void => {
      // Камера на серии не трясётся: у гибели базы её уже трясёт танк, у босса хватает самих хлопков.
      contactBlast(scene, x, chest, feetY, false);
    };
    if (i === 0) {
      fire();
      continue;
    }
    scene.time.delayedCall(i * blastGapMs, fire);
  }
}
