// Разбор корпуса защитной машины при гибели базы.
// По картинке идут те же хлопки, что у штурмовика о броню.
// На месте остаётся готовый остов, а если его нет — куски живого спрайта.
// Над кучей горят несколько случайных очагов, над каждым поднимается дым.

import Phaser from 'phaser';
import { contactBlast } from './contactBlast';
import { flamePuffKey } from './flamePuff';
import type { GibCut } from './gibs';
import { smokePuffKey } from './smokePuff';

// Пауза между хлопками вдоль одного корпуса, чтобы они читались по очереди.
const blastGapMs = 90;
// Куски лежат над землёй и под живым танком.
const debrisDepth = 24;

type Leftover = Phaser.GameObjects.Image | Phaser.GameObjects.Particles.ParticleEmitter;

const leftovers = new WeakMap<Phaser.Scene, Leftover[]>();

// Одна деталь живой машины. wreckKey — готовый остов того же кадра.
// cuts остаются у пулемёта: отдельной картинки обломков у него нет.
export type WreckPiece = {
  image: Phaser.GameObjects.Image;
  wreckKey?: string;
  cuts?: readonly GibCut[];
};

// Скрытый корпус хлопков и обломков не даёт.
export function wreckHull(
  scene: Phaser.Scene,
  pieces: readonly WreckPiece[],
  blastCount: number,
): void {
  const hull = pieces[0]?.image;
  if (!hull?.visible) {
    return;
  }
  blastAlong(scene, hull, blastCount);
  for (const piece of pieces) {
    if (piece.wreckKey) {
      leaveWreck(scene, piece.image, piece.wreckKey);
    }
    if (piece.cuts) {
      leaveBits(scene, piece.image, piece.cuts);
    }
  }
  burnAt(scene, hull);
}

function blastAlong(scene: Phaser.Scene, hull: Phaser.GameObjects.Image, count: number): void {
  const bounds = hull.getBounds();
  const feetY = bounds.bottom;
  const chest = bounds.y + bounds.height * 0.42;
  const shots = Math.max(1, count);
  for (let i = 0; i < shots; i += 1) {
    const x = bounds.x + bounds.width * ((i + 0.5) / shots);
    const fire = (): void => {
      // Камера уже трясётся от взрыва танка.
      contactBlast(scene, x, chest, feetY, false);
    };
    if (i === 0) {
      fire();
      continue;
    }
    scene.time.delayedCall(i * blastGapMs, fire);
  }
}

function leaveWreck(scene: Phaser.Scene, image: Phaser.GameObjects.Image, key: string): void {
  if (!scene.textures.exists(key)) {
    return;
  }
  const matrix = image.getWorldTransformMatrix();
  const at = { x: 0, y: 0 };
  matrix.transformPoint(0, 0, at);
  const wreck = scene.add.image(at.x, at.y, key);
  wreck.setOrigin(image.originX, image.originY);
  wreck.setScale(Math.hypot(matrix.a, matrix.b) || 1, Math.hypot(matrix.c, matrix.d) || 1);
  wreck.setRotation(Math.atan2(matrix.b, matrix.a));
  wreck.setDepth(debrisDepth);
  debrisOf(scene).push(wreck);
}

function leaveBits(
  scene: Phaser.Scene,
  image: Phaser.GameObjects.Image,
  cuts: readonly GibCut[],
): void {
  const key = image.texture.key;
  if (!scene.textures.exists(key)) {
    return;
  }
  const texture = scene.textures.get(key);
  const source = texture.getSourceImage() as { width?: number; height?: number };
  const frameW = image.width;
  const frameH = image.height;
  if (source.width !== frameW || source.height !== frameH) {
    return;
  }
  const matrix = image.getWorldTransformMatrix();
  const scale = Math.hypot(matrix.a, matrix.b) || 1;
  const rotation = Math.atan2(matrix.b, matrix.a);
  const bag = debrisOf(scene);
  const point = { x: 0, y: 0 };

  for (const cut of cuts) {
    if (cut.w < 1 || cut.h < 1) {
      continue;
    }
    if (cut.x < 0 || cut.y < 0 || cut.x + cut.w > frameW || cut.y + cut.h > frameH) {
      continue;
    }
    const name = `hull-${cut.x}-${cut.y}-${cut.w}-${cut.h}`;
    if (!texture.has(name)) {
      texture.add(name, 0, cut.x, cut.y, cut.w, cut.h);
    }
    texture.firstFrame = '__BASE';
    const localX = cut.x + cut.w / 2 - image.originX * frameW;
    const localY = cut.y + cut.h / 2 - image.originY * frameH;
    matrix.transformPoint(localX, localY, point);
    const bit = scene.add.image(point.x, point.y, key, name);
    bit.setOrigin(0.5, 0.5);
    bit.setScale(scale);
    bit.setRotation(rotation + Phaser.Math.FloatBetween(-0.7, 0.7));
    bit.setDepth(debrisDepth);
    bit.x += Phaser.Math.FloatBetween(-10, 14);
    bit.y += Phaser.Math.FloatBetween(4, 16);
    bag.push(bit);
  }
}

// Несколько очагов по корпусу. Короткий ствол получает два, длинная машина — три или четыре.
function burnAt(scene: Phaser.Scene, hull: Phaser.GameObjects.Image): void {
  const bounds = hull.getBounds();
  const count = bounds.width < 90 ? 2 : Phaser.Math.Between(3, 4);
  const bag = debrisOf(scene);
  const insetX = Math.min(18, bounds.width * 0.18);
  const insetY = Math.min(10, bounds.height * 0.18);
  for (let i = 0; i < count; i += 1) {
    const x = Phaser.Math.FloatBetween(bounds.x + insetX, bounds.x + bounds.width - insetX);
    const y = Phaser.Math.FloatBetween(bounds.y + insetY, bounds.bottom - insetY);
    const flame = scene.add.particles(x, y, flamePuffKey(scene), {
      lifespan: { min: 280, max: 540 },
      frequency: 78,
      quantity: 1,
      speedX: { min: -14, max: 14 },
      speedY: { min: -62, max: -22 },
      scale: { start: 0.48, end: 1.2 },
      alpha: { start: 0.92, end: 0 },
      color: [0xfff0a8, 0xff9a28, 0xe04010],
      blendMode: Phaser.BlendModes.ADD,
      gravityY: -18,
    });
    flame.setDepth(26);
    const smoke = scene.add.particles(x, y - 10, smokePuffKey(scene), {
      lifespan: { min: 900, max: 1600 },
      frequency: 140,
      quantity: 1,
      speedX: { min: -10, max: 12 },
      speedY: { min: -34, max: -14 },
      scale: { start: 0.34, end: 1.15 },
      alpha: { start: 0.55, end: 0 },
      color: [0xc8c0b4, 0x7a746c, 0x4a4640],
      gravityY: -14,
    });
    smoke.setDepth(27);
    bag.push(flame, smoke);
  }
}

function debrisOf(scene: Phaser.Scene): Leftover[] {
  const existing = leftovers.get(scene);
  if (existing) {
    return existing;
  }
  const bag: Leftover[] = [];
  leftovers.set(scene, bag);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    for (const bit of bag) {
      if (bit.active) {
        bit.destroy();
      }
    }
    leftovers.delete(scene);
  });
  return bag;
}
