// Очередь картинок и звуков. Полоса в index.html смотрит сюда, а не в бой.
// После загрузки — меню, либо тот же бой, если вкладка перезагрузилась из партии.
// restart() боя сюда не возвращает.

import Phaser from 'phaser';
import { preloadImages } from '@/images/imagePreloader';
import type { Campaign } from '@/saves/campaignResume';
import { preloadSounds } from '@/sounds/soundPreloader';
import { DefeatReportPanel } from '@/ui/DefeatReportPanel';
import type { GameHud } from '@/ui/hud/GameHud';
import { GAME_SCENE, MENU_SCENE, PRELOAD_SCENE } from './sceneKeys';

type HudCtor = (new (...args: never[]) => GameHud) & {
  preload(scene: Phaser.Scene): void;
};

export class PreloadScene extends Phaser.Scene {
  constructor(
    private readonly Hud: HudCtor,
    private readonly campaign: Campaign,
  ) {
    super(PRELOAD_SCENE);
  }

  preload(): void {
    preloadImages(this);
    preloadSounds(this);
    this.Hud.preload(this);
    DefeatReportPanel.preload(this);
  }

  create(): void {
    this.scene.start(this.campaign.resumeHeldRun() ? GAME_SCENE : MENU_SCENE);
  }
}