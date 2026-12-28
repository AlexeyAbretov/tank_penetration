// Гул мотора САУ.
// public/audio/bosses/heavy-tank-boss-engine.mp3 — тот же луп, что у тяжёлого танка.
// Слышен, только пока машина на сцене. За краем поля, на гибели и на остове его нет.
// Пауза и гибель базы глушат его. После гибели базы кадр САУ его снова не включает.
// Рестарт сцены звуки общего менеджера не удаляет, поэтому нужен destroy.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';

// Ключ в общем registry игры. САУ берёт плеер отсюда и не держит ссылку на список боя.
const REGISTRY_KEY = 'howitzerSounds';

// Тот же гул, что у тяжёлого танка: рядом с музыкой босса, пушка остаётся громче.
const ENGINE_GAIN = 0.5;

type Clip = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound;

type Loop = {
  clip: Clip;
  gain: number;
};

export class HowitzerSounds {
  private readonly stopFollowing: () => void;
  private engine?: Loop;
  private engineOn = false;
  private gamePaused = false;
  // Гибель базы. Пока сцена жива, САУ на поле очков голос не поднимает.
  private cut = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: EffectsVolume,
  ) {
    scene.registry.set(REGISTRY_KEY, this);
    this.stopFollowing = effects.follow(() => this.applyGain());
  }

  // engine — машина жива и уже на сцене. За правым краем гул молчит.
  setEngine(engine: boolean): void {
    if (this.cut) {
      return;
    }
    this.engineOn = engine;
    this.apply();
  }

  setPaused(paused: boolean): void {
    this.gamePaused = paused;
    this.apply();
  }

  stop(): void {
    this.cut = true;
    this.engineOn = false;
    this.gamePaused = false;
    this.drop(this.engine);
    this.engine = undefined;
  }

  destroy(): void {
    this.stopFollowing();
    this.stop();
    if (this.scene.registry.get(REGISTRY_KEY) === this) {
      this.scene.registry.remove(REGISTRY_KEY);
    }
  }

  private apply(): void {
    this.engine = this.keep(this.engine, this.engineOn, 'tracked-engine', ENGINE_GAIN);
  }

  private keep(loop: Loop | undefined, wanted: boolean, key: string, gain: number): Loop | undefined {
    if (!wanted) {
      this.drop(loop);
      return undefined;
    }
    const item = loop ?? this.start(key, gain);
    const clip = item.clip;
    if (this.gamePaused) {
      if (clip.isPlaying) {
        clip.pause();
      }
      return item;
    }
    if (clip.isPaused) {
      clip.resume();
    } else if (!clip.isPlaying) {
      clip.play();
    }
    clip.volume = gain * this.effects.volume;
    return item;
  }

  private start(key: string, gain: number): Loop {
    const clip = this.scene.sound.add(key, {
      loop: true,
      volume: gain * this.effects.volume,
    }) as Clip;
    return { clip, gain };
  }

  private drop(loop: Loop | undefined): void {
    if (!loop) {
      return;
    }
    loop.clip.stop();
    loop.clip.destroy();
  }

  private applyGain(): void {
    if (this.engine) {
      this.engine.clip.volume = this.engine.gain * this.effects.volume;
    }
  }
}

// Мотор — пока САУ на сцене. Без плеера в registry машина молчит.
export function syncHowitzerEngine(scene: Phaser.Scene, engine: boolean): void {
  const fx = scene.registry.get(REGISTRY_KEY);
  if (fx instanceof HowitzerSounds) {
    fx.setEngine(engine);
  }
}
