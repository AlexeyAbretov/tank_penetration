// Половины остова упираются в землю, дым следует за капотом, колёса выкатываются в стороны.

import type Phaser from 'phaser';
import type { WreckCut } from './cutWreck';

type Point = { x: number; y: number };

const motion = {
  frontTilt: -0.48,
  rearTilt: 0.48,
  frontShift: -14,
  rearShift: 16,
  tiltMs: 560,
  wheelRoll: 86,
  wheelHop: 18,
  wheelMs: 720,
  wheelDelay: 40,
};

export function spawnWreckDebris(
  vehicle: Phaser.GameObjects.Sprite,
  cut: WreckCut,
  frame: { w: number; h: number },
  hingeY: number,
  framePoint: (x: number, y: number) => Point,
  hood: Point,
  smoke: Phaser.GameObjects.Particles.ParticleEmitter | undefined,
): void {
  const { scene, scaleX: scale, y: groundY, depth } = vehicle;
  const hinge = framePoint(cut.splitX, hingeY);

  const front = scene.add.container(hinge.x, hinge.y).setDepth(depth + 0.04);
  const frontImg = scene.add.image(0, 0, cut.frontKey);
  frontImg.setOrigin(1, hingeY / frame.h);
  frontImg.setScale(scale);
  front.add(frontImg);

  const rear = scene.add.container(hinge.x, hinge.y).setDepth(depth + 0.05);
  const rearImg = scene.add.image(0, 0, cut.rearKey);
  rearImg.setOrigin(cut.splitX / frame.w, hingeY / frame.h);
  rearImg.setScale(scale);
  rear.add(rearImg);

  const pieces: Phaser.GameObjects.GameObject[] = [frontImg, rearImg];
  // Снятая деталь уже лежит на земле и не поворачивается вместе с кузовом.
  if (cut.layKey) {
    const lay = scene.add.image(vehicle.x, vehicle.y, cut.layKey);
    lay.setOrigin(vehicle.originX, vehicle.originY);
    lay.setScale(scale);
    lay.setDepth(depth + 0.02);
    pieces.push(lay);
  }

  const toLocal = (points: readonly Point[]) => points.map((point) => ({
    x: (point.x - cut.splitX) * scale,
    y: (point.y - hingeY) * scale,
  }));
  const frontHull = toLocal(cut.frontHull);
  const rearHull = toLocal(cut.rearHull);

  const wheels: Phaser.GameObjects.Image[] = [];
  cut.wheels.forEach((wheel, index) => {
    const wheelKey = cut.wheelKeys[index];
    if (!wheelKey) {
      return;
    }
    const at = framePoint((wheel.x0 + wheel.x1) / 2, (wheel.y0 + wheel.y1) / 2);
    const img = scene.add.image(at.x, at.y, wheelKey);
    img.setOrigin(0.5, 0.5);
    img.setScale(scale);
    img.setDepth(depth + 0.08);
    wheels.push(img);
  });

  pieces.push(...wheels, front, rear);

  const frontBaseY = front.y;
  scene.tweens.add({
    targets: front,
    x: front.x + motion.frontShift,
    rotation: motion.frontTilt,
    duration: motion.tiltMs,
    ease: 'Cubic.Out',
    onUpdate: () => {
      seat(front, frontHull, frontBaseY, groundY);
      followSmoke(front, smoke, (hood.x - cut.splitX) * scale, (hood.y - hingeY) * scale);
    },
  });
  const rearBaseY = rear.y;
  scene.tweens.add({
    targets: rear,
    x: rear.x + motion.rearShift,
    rotation: motion.rearTilt,
    duration: motion.tiltMs,
    ease: 'Cubic.Out',
    onUpdate: () => {
      seat(rear, rearHull, rearBaseY, groundY);
    },
  });

  wheels.forEach((wheel, index) => {
    const sign = index === 0 ? -1 : 1;
    const homeY = wheel.y;
    const tire = cut.wheels[index];
    if (!tire) {
      return;
    }
    const radius = ((tire.x1 - tire.x0) / 2) * scale;
    wheel.y = homeY - motion.wheelHop;
    scene.tweens.add({
      targets: wheel,
      x: wheel.x + sign * motion.wheelRoll,
      rotation: sign * (motion.wheelRoll / radius),
      duration: motion.wheelMs,
      delay: motion.wheelDelay,
      ease: 'Quad.Out',
    });
    scene.tweens.add({
      targets: wheel,
      y: homeY,
      duration: motion.wheelMs,
      delay: motion.wheelDelay,
      ease: 'Bounce.Out',
    });
  });

  // Сначала снимаем картинки, затем их контейнеры и только потом текстуры.
  vehicle.once('destroy', () => {
    for (const piece of pieces) {
      scene.tweens.killTweensOf(piece);
      if (piece.active) {
        piece.destroy();
      }
    }
    for (const key of cut.keys) {
      if (scene.textures.exists(key)) {
        scene.textures.remove(key);
      }
    }
  });
}

// baseY — высота до наклона. Ниже земли не опускаем: упёршийся край поднимает всю половину.
function seat(
  piece: Phaser.GameObjects.Container,
  hull: readonly Point[],
  baseY: number,
  groundY: number,
): void {
  piece.y = baseY;
  if (hull.length === 0) {
    return;
  }
  const cos = Math.cos(piece.rotation);
  const sin = Math.sin(piece.rotation);
  let low = -Infinity;
  for (const point of hull) {
    const y = piece.y + point.x * sin + point.y * cos;
    if (y > low) {
      low = y;
    }
  }
  if (low > groundY) {
    piece.y -= low - groundY;
  }
}

function followSmoke(
  front: Phaser.GameObjects.Container,
  smoke: Phaser.GameObjects.Particles.ParticleEmitter | undefined,
  localX: number,
  localY: number,
): void {
  if (!smoke?.active) {
    return;
  }
  const cos = Math.cos(front.rotation);
  const sin = Math.sin(front.rotation);
  smoke.setPosition(
    front.x + localX * cos - localY * sin,
    front.y + localX * sin + localY * cos,
  );
}
