// Катки тяжёлого танка и САУ вырезаются из корпуса один раз при прогреве текстур.
import Phaser, { type Scene } from 'phaser';
import { setTextureFilter } from './textureFilter';

export type Axle = { key: string; cx: number; cy: number; radius: number; mark?: string };

export type Roller = { image: Phaser.GameObjects.Image; cx: number; cy: number; radius: number };

// Круг катка с исходного кадра. Лента под ним остаётся на корпусе и едет отдельно.
export function ensureRollers(scene: Scene, textureKey: string, axles: readonly Axle[]): void {
  if (
    axles.every((axle) => scene.textures.exists(axle.key)) ||
    !scene.textures.exists(textureKey)
  ) {
    return;
  }
  const source = scene.textures.get(textureKey).getSourceImage() as CanvasImageSource;
  for (const axle of axles) {
    if (scene.textures.exists(axle.key)) {
      continue;
    }
    const size = axle.radius * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(axle.radius, axle.radius, axle.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      source,
      axle.cx - axle.radius,
      axle.cy - axle.radius,
      size,
      size,
      0,
      0,
      size,
      size,
    );
    // Светлая метка делает поворот однотонного диска заметным.
    if (axle.mark) {
      ctx.fillStyle = axle.mark;
      ctx.fillRect(axle.radius - 1, 2, 2, 2);
    }
    ctx.restore();
    const added = scene.textures.addCanvas(axle.key, canvas);
    if (!added) {
      return;
    }
    setTextureFilter(added, Phaser.Textures.FilterMode.NEAREST);
  }
}

export function createRollers(scene: Scene, x: number, y: number, axles: readonly Axle[]): Roller[] {
  const rollers: Roller[] = [];
  for (const axle of axles) {
    if (!scene.textures.exists(axle.key)) {
      continue;
    }
    const image = scene.add.image(x, y, axle.key);
    image.setOrigin(0.5, 0.5);
    rollers.push({ image, cx: axle.cx, cy: axle.cy, radius: axle.radius });
  }
  return rollers;
}

// Шаг в пикселях исходного кадра. При ходе влево низ катка движется вправо относительно корпуса.
export function poseRollers(
  hull: Phaser.GameObjects.Sprite & { readonly outOfCombat: boolean },
  rollers: readonly Roller[],
  step: number,
): void {
  const tinted = hull.tintTopLeft !== 0xffffff;
  for (const roller of rollers) {
    const image = roller.image;
    if (!image.active) {
      continue;
    }
    image.setVisible(!hull.outOfCombat);
    if (hull.outOfCombat) {
      continue;
    }
    image.setPosition(
      hull.x + (roller.cx - hull.displayOriginX) * hull.scaleX,
      hull.y + (roller.cy - hull.displayOriginY) * hull.scaleY,
    );
    image.setScale(hull.scaleX, hull.scaleY);
    image.setDepth(hull.depth + 0.35);
    image.setAlpha(hull.alpha);
    if (tinted) {
      image.setTint(hull.tintTopLeft);
    } else {
      image.clearTint();
    }
    if (step !== 0) {
      image.rotation -= step / roller.radius;
    }
  }
}
