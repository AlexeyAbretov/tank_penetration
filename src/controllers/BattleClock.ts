// Режим поля определяет, что продолжает работать под открытым окном.
import Phaser from 'phaser';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { BattleMusic } from '@/sounds/BattleMusic';

type Mode = 'combat' | 'shop' | 'choice' | 'build' | 'info' | 'settings' | 'pause' | 'defeat';

export class BattleClock {
  private mode?: Mode;
  private readonly emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly music: BattleMusic,
    private readonly effects: BattleEffects,
  ) {
    this.setMode('combat');
  }

  get fighting(): boolean {
    return this.mode === 'combat';
  }

  setMode(mode: Mode): void {
    if (this.mode === mode) {
      return;
    }
    const previous = this.mode;
    this.mode = mode;

    // В магазине идут откаты и автопокупка, при поражении доигрывает взрыв базы.
    // Выбор, карточка сборки, окно характеристик и окно статистики держат часы: иначе посреди волны таймер выпуска всё ещё ставит врагов.
    // Во всех этих случаях физика стоит даже после закрытия настроек.
    const world = this.scene.physics.world;
    this.scene.registry.set('combat', this.fighting);
    if (this.fighting && world.isPaused) {
      world.resume();
    } else if (!this.fighting && !world.isPaused) {
      world.pause();
    }

    const paused = mode === 'pause';
    const frozen = paused || mode === 'settings' || mode === 'choice' || mode === 'build' || mode === 'info';
    if (!previous || frozen !== this.scene.time.paused) {
      this.setFrozen(frozen);
    }

    // В настройках слышны музыка и пример удара с ползунка.
    if (paused || previous === 'pause') {
      this.music.setPaused(paused);
      this.effects.setPaused(paused);
    }
    if (mode === 'settings') {
      this.music.applyVolume();
    }
  }

  // Анимации общие для всех сцен. К SHUTDOWN мир Arcade уже может быть уничтожен.
  shutdown(): void {
    this.setFrozen(false);
  }

  private setFrozen(frozen: boolean): void {
    this.scene.time.paused = frozen;
    if (frozen) {
      this.scene.tweens.pauseAll();
      this.scene.anims.pauseAll();
      this.scene.children.each((child) => {
        if (child instanceof Phaser.GameObjects.Particles.ParticleEmitter && child.active) {
          child.pause();
          this.emitters.push(child);
        }
      });
      return;
    }

    this.scene.tweens.resumeAll();
    this.scene.anims.resumeAll();
    for (const emitter of this.emitters) {
      if (emitter.scene) {
        emitter.resume();
      }
    }
    this.emitters.length = 0;
  }
}
