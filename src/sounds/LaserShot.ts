// Короткий импульс лазера из public/audio/defenses/laserSmall_000.ogg (Kenney Sci-fi Sounds, CC0).

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Файл уже сведён. 0.5 — ниже пушки (0.65): луч слышен, но не перекрывает главный калибр.
const GAIN = 0.5;

export class LaserShot extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'laser-shot', GAIN);
  }
}
