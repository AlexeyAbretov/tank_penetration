// Хлопок выстрела из public/audio/tank/tank_shot.mp3.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Файл записан почти на полную громкость. 0.65 — чуть громче лупа волны (0.45), без крика в уши.
const GAIN = 0.65;

export class TankShot extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'tank-shot', GAIN);
  }
}
