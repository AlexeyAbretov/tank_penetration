// Каждый выстрел или взрыв доигрывает независимо от следующих.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';

type Clip = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound;

export abstract class OneShotSound {
  private readonly active = new Set<Clip>();
  private readonly stopFollowing: () => void;

  protected constructor(
    protected readonly scene: Phaser.Scene,
    private readonly effects: EffectsVolume,
    private readonly key: string,
    private readonly gain: number,
  ) {
    this.stopFollowing = effects.follow(() => this.applyGain());
  }

  play(): void {
    const clip = this.scene.sound.add(this.key, { volume: this.loudness() }) as Clip;
    this.active.add(clip);
    clip.once('complete', () => {
      if (this.active.delete(clip)) {
        clip.destroy();
      }
    });
    clip.play();
  }

  setPaused(paused: boolean): void {
    for (const clip of this.active) {
      if (paused && clip.isPlaying) {
        clip.pause();
      } else if (!paused && clip.isPaused) {
        clip.resume();
      }
    }
  }

  // Остановка глушит текущие клипы, ползунок нужен и для следующих.
  stop(): void {
    for (const clip of this.active) {
      clip.off('complete');
      clip.stop();
      clip.destroy();
    }
    this.active.clear();
  }

  destroy(): void {
    this.stopFollowing();
    this.stop();
  }

  private loudness(): number {
    return this.gain * this.effects.volume;
  }

  private applyGain(): void {
    const volume = this.loudness();
    for (const clip of this.active) {
      clip.volume = volume;
    }
  }
}
