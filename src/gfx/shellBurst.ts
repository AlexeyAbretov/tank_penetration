// Разрыв снаряда на броне: двенадцать кадров public/assets/fx/heavy-shell-burst.png в ряд.
// Вспышка в центре кадра. Точка — место разрыва. Лист играют снаряд тяжёлого танка и снаряд САУ.

import Phaser from 'phaser';
import { setTextureFilter } from './textureFilter';

export const shellBurst = {
  frame: { w: 96, h: 96 },
  frames: 12,
  animKey: 'shell-burst',
  sheetKey: 'shell-burst',
  // На поле кадр крупнее листа: вспышка закрывает место удара.
  display: 1.5,
  // Как в исходном ролике: 70 мс на кадр.
  fps: 1000 / 70,
};

// Путь буквальный: singlefile-сборка подменяет его на data:.
export const shellBurstSheetPath = 'assets/fx/heavy-shell-burst.png';

export function preloadShellBurst(scene: Phaser.Scene): void {
  if (scene.textures.exists(shellBurst.sheetKey)) {
    const first = scene.textures.get(shellBurst.sheetKey).get(0);
    if (first.width === shellBurst.frame.w && first.height === shellBurst.frame.h) {
      return;
    }
    scene.textures.remove(shellBurst.sheetKey);
  }
  scene.load.spritesheet(shellBurst.sheetKey, shellBurstSheetPath, {
    frameWidth: shellBurst.frame.w,
    frameHeight: shellBurst.frame.h,
  });
}

export function ensureShellBurst(scene: Phaser.Scene): void {
  if (!scene.textures.exists(shellBurst.sheetKey)) {
    return;
  }
  setTextureFilter(scene.textures.get(shellBurst.sheetKey), Phaser.Textures.FilterMode.LINEAR);
  if (scene.anims.exists(shellBurst.animKey)) {
    return;
  }
  scene.anims.create({
    key: shellBurst.animKey,
    frames: scene.anims.generateFrameNumbers(shellBurst.sheetKey, {
      start: 0,
      end: shellBurst.frames - 1,
    }),
    frameRate: shellBurst.fps,
    repeat: 0,
  });
}

// Вспышка, огонь и серый дым. Фон листа прозрачный, поэтому режим ADD не нужен.
export function shellBurstAt(scene: Phaser.Scene, x: number, y: number): void {
  ensureShellBurst(scene);
  if (!scene.textures.exists(shellBurst.sheetKey) || !scene.anims.exists(shellBurst.animKey)) {
    return;
  }
  const boom = scene.add.sprite(x, y, shellBurst.sheetKey).setOrigin(0.5, 0.5).setScale(shellBurst.display).setDepth(32);
  boom.play(shellBurst.animKey);
  boom.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => boom.destroy());
}
