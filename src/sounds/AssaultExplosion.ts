// Взрыв штурмовика о броню из public/audio/enemies/assault_explosion.mp3.
// В файле срезаны тишина в начале и длинный гул: хлопок совпадает со вспышкой.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Файл почти на полной громкости. 0.6 — громче удара снаряда (0.5), тише гибели базы (0.85).
const GAIN = 0.6;

export class AssaultExplosion extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'assault-explosion', GAIN);
  }
}
