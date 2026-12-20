// Хлопок вражеской пули из public/audio/enemies/gunner_shot.mp3.
// В файле срезаны тишина в начале и тихий хвост: хлопок совпадает с вылетом пули.
// Стрелок, пикап, вертолёт, суперсолдат и БТР. Ракета и снаряд тяжёлого танка этот файл не берут.

import type Phaser from 'phaser';
import type { EffectsVolume } from './EffectsVolume';
import { OneShotSound } from './OneShotSound';

// Ключ в общем registry игры. EnemyShot.launch берёт отсюда плеер, не держа ссылку в каждом юните.
const REGISTRY_KEY = 'gunnerShot';

// Файл на полной громкости. 0.4 — как пулемёт башни: очередь слышна, но не перекрывает пушку (0.65).
const GAIN = 0.4;

export class GunnerShot extends OneShotSound {
  constructor(scene: Phaser.Scene, effects: EffectsVolume) {
    super(scene, effects, 'gunner-shot', GAIN);
    scene.registry.set(REGISTRY_KEY, this);
  }

  override destroy(): void {
    super.destroy();
    if (this.scene.registry.get(REGISTRY_KEY) === this) {
      this.scene.registry.remove(REGISTRY_KEY);
    }
  }
}

// Вылет пули. Если плеер ещё не создан (студия рисует текстуру без боя), выстрел молчит.
export function playGunnerShot(scene: Phaser.Scene): void {
  const fx = scene.registry.get(REGISTRY_KEY);
  if (fx instanceof GunnerShot) {
    fx.play();
  }
}
