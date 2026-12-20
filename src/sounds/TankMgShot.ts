// Треск пулемёта из public/audio/tank/tank_mg_shot.mp3.
// В файле срезаны тишина в начале и тихий хвост: хлопок совпадает с вылетом пули.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Файл на полной громкости. 0.4 — ниже пушки (0.65): ствол на башне не должен перекрывать главный калибр.
const GAIN = 0.4;

export class TankMgShot extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'tank-mg-shot', GAIN);
  }
}
