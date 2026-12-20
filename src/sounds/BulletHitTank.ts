// Удар вражеской пули о броню из public/audio/tank/bullet_hit_tank.mp3.
// В файле срезаны тишина в начале и тихий хвост: удар совпадает с искрой.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Файл на полной громкости. 0.5 — как удар снаряда по врагу: попадание в свою броню слышно,
// но очередь не перекрывает пушку (0.65).
const GAIN = 0.5;

export class BulletHitTank extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'bullet-hit-tank', GAIN);
  }
}
