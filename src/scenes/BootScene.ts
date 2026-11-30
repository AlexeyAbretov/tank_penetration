// Старт Phaser: сразу отдаёт предзагрузку. Сама ничего не грузит.

import Phaser from 'phaser';
import { BOOT_SCENE, PRELOAD_SCENE } from './sceneKeys';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(BOOT_SCENE);
  }

  create(): void {
    this.scene.start(PRELOAD_SCENE);
  }
}