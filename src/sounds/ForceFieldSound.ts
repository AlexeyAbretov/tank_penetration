// Звук раскрытия ЭМИ и запуска отталкивающей волны (Kenney Sci-fi Sounds, CC0).

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Средний уровень записи почти как у схода. 1.5 — вровень с ним.
const GAIN = 1.5;

export class ForceFieldSound extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'force-field', GAIN);
  }
}
