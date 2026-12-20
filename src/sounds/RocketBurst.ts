// Разрыв сбитой ракеты в воздухе из public/audio/enemies/rocket_burst.mp3.
// В исходнике хлопок сидел в середине: тишина до него и пустой хвост срезаны.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Файл сведён почти на полную громкость. 0.6 — как взрыв штурмовика, громче попадания ракеты в броню (0.4).
// Луч лазера звучит в тот же миг и остаётся тише.
const GAIN = 0.6;

export class RocketBurst extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'rocket-burst', GAIN);
  }
}
