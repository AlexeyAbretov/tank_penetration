// Брызги в точке, где бронебойный снаряд выходит из прошитой цели.
// Пехота даёт кровь, техника — искры. Черта искры та же, что у удара пули о броню танка.

import Phaser from 'phaser';
import { bake } from './bake';
import { ARMOR_SPARK_KEY } from './sparks';

export const BLOOD_DROP_KEY = 'blood-drop';

// Капля крови. Отдельный файл не нужен: в полёте она гаснет, как частица.
export function ensureBloodDrop(scene: Phaser.Scene): void {
  if (scene.textures.exists(BLOOD_DROP_KEY)) {
    return;
  }
  bake(scene, BLOOD_DROP_KEY, 8, 8, (g) => {
    g.fillStyle(0x6a1014, 1);
    g.fillCircle(4, 4, 3);
    g.fillStyle(0xa01820, 1);
    g.fillCircle(3, 3, 1.6);
  });
}

// Излучатель выключен: кровь только по emitBloodSpray.
export function createBloodSpray(scene: Phaser.Scene): Phaser.GameObjects.Particles.ParticleEmitter {
  const spray = scene.add.particles(0, 0, BLOOD_DROP_KEY, {
    lifespan: { min: 180, max: 380 },
    speed: { min: 90, max: 280 },
    scale: { start: 1.15, end: 0.2 },
    alpha: { start: 1, end: 0 },
    gravityY: 920,
    emitting: false,
  });
  spray.setDepth(17);
  return spray;
}

// Излучатель выключен: искры только по emitPierceSparks.
export function createPierceSparks(scene: Phaser.Scene): Phaser.GameObjects.Particles.ParticleEmitter {
  const sparks = scene.add.particles(0, 0, ARMOR_SPARK_KEY, {
    lifespan: { min: 140, max: 300 },
    speed: { min: 160, max: 480 },
    scaleX: { start: 1, end: 0.15 },
    scaleY: { start: 0.55, end: 0 },
    alpha: { start: 1, end: 0 },
    color: [0xffffff, 0xffe070, 0xff6a12],
    gravityY: 640,
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
    rotate: {
      onUpdate: (particle) =>
        Phaser.Math.RadToDeg(Math.atan2(particle.velocityY, particle.velocityX)),
    },
  });
  sparks.setDepth(17);
  return sparks;
}

// travel — угол полёта снаряда в радианах. 0 смотрит вправо. Брызги идут вдоль вылета.
export function emitBloodSpray(
  spray: Phaser.GameObjects.Particles.ParticleEmitter,
  x: number,
  y: number,
  travel: number,
): void {
  const along = Phaser.Math.RadToDeg(travel);
  spray.setEmitterAngle({ min: along - 38, max: along + 38 });
  spray.emitParticleAt(x, y, 14);
}

export function emitPierceSparks(
  sparks: Phaser.GameObjects.Particles.ParticleEmitter,
  x: number,
  y: number,
  travel: number,
): void {
  const along = Phaser.Math.RadToDeg(travel);
  sparks.setEmitterAngle({ min: along - 42, max: along + 42 });
  sparks.emitParticleAt(x, y, 10);
}
