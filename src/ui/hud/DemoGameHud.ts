// Демо-счёт. Иконки статистики нет: те же колонки иначе открывались бы во время боя.
// Подпись сложности тоже скрыта: ступень одна, выбирать нечего.

import Phaser from 'phaser';
import { GameHud } from './GameHud';
import type { HudFrame } from './hudTypes';

export class DemoGameHud extends GameHud {
  constructor(scene: Phaser.Scene, frame: HudFrame, maxHp: number) {
    super(scene, frame, maxHp);
    this.hideLiveStatsIcon();
    this.hideDifficultyBadge();
  }
}
