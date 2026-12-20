// Взрыв машины из public/audio/enemies/pickup_exposion.mp3.
// Клип общий: его играют пикап, багги и вертолёт. В файле срезаны тишина в начале и пустой хвост.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Файл почти на полной громкости. 0.72 — громче взрыва штурмовика (0.6), тише гибели базы (0.85).
const GAIN = 0.72;

export class VehicleExplosion extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'vehicle-explosion', GAIN);
  }
}
