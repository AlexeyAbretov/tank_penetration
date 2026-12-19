// Взрыв машины из public/audio/pickup_exposion.mp3.
// Клип общий: его играют пикап, багги и вертолёт. В файле срезаны тишина в начале и пустой хвост.
// Несколько машин могут погибнуть почти вместе, поэтому у каждой свой звук.
// Пауза и гибель базы глушат его вместе с выстрелом.
// Рестарт сцены звуки общего менеджера не удаляет, поэтому нужен destroy.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';

// Файл почти на полной громкости. 0.72 — громче взрыва штурмовика (0.6), тише гибели базы (0.85).
// Ползунок эффектов умножает это число вместе с остальными звуками боя.
const GAIN = 0.72;

type Clip = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound;

export class VehicleExplosion {
  private readonly stopFollowing: () => void;
  private readonly active: Clip[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: EffectsVolume,
  ) {
    this.stopFollowing = effects.follow(() => this.applyGain());
  }

  play(): void {
    const boom = this.scene.sound.add('vehicle-explosion', { volume: this.loudness() }) as Clip;
    this.active.push(boom);
    boom.once('complete', () => this.release(boom));
    boom.play();
  }

  setPaused(paused: boolean): void {
    for (const boom of this.active) {
      if (paused) {
        if (boom.isPlaying) {
          boom.pause();
        }
        continue;
      }
      if (boom.isPaused) {
        boom.resume();
      }
    }
  }

  stop(): void {
    for (const boom of this.active.splice(0)) {
      boom.off('complete');
      boom.stop();
      boom.destroy();
    }
  }

  destroy(): void {
    this.stopFollowing();
    this.stop();
  }

  private loudness(): number {
    return GAIN * this.effects.volume;
  }

  private applyGain(): void {
    const volume = this.loudness();
    for (const boom of this.active) {
      boom.volume = volume;
    }
  }

  private release(boom: Clip): void {
    const index = this.active.indexOf(boom);
    if (index < 0) {
      return;
    }
    this.active.splice(index, 1);
    boom.destroy();
  }
}
