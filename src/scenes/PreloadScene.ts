// Очередь картинок и звуков. Полоса в index.html смотрит сюда, а не в бой.
// После загрузки — главное меню. restart() боя сюда не возвращает.

import Phaser from 'phaser';
import type { GameHud } from '../ui/huds/GameHud';
import { preloadImages } from '../images/imagePreloader';
import { preloadSounds } from '../sounds/soundPreloader';
import { MENU_SCENE, PRELOAD_SCENE } from './sceneKeys';

type HudCtor = (new (...args: never[]) => GameHud) & {
  preload(scene: Phaser.Scene): void;
};

export class PreloadScene extends Phaser.Scene {
  constructor(private readonly Hud: HudCtor) {
    super(PRELOAD_SCENE);
  }

  preload(): void {
    preloadImages(this);
    preloadSounds(this);
    this.Hud.preload(this);
  }

  create(): void {
    this.scene.start(MENU_SCENE);
  }
}