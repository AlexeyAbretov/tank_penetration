// Два лупа из public/audio: обычные волны и босс.
// Каждый запуск боя создаёт свои треки с общей для меню и боя громкостью.
// Одинаковые волны трек не перезапускают. Смена темы — короткий кроссфейд.
// Пауза и гибель базы глушат звук сами: менеджер волн про музыку не знает.

import Phaser from 'phaser';
import type { EnemyWaves } from '@/types/EnemyWaves';
import type { MusicVolume } from './MusicVolume';

// Миллисекунды стыка. Короче — щелчок, длиннее — две темы звучат вместе.
const FADE_MS = 600;
const { BLUR, FOCUS, HIDDEN, VISIBLE } = Phaser.Core.Events;
const focusEvents = [BLUR, FOCUS, HIDDEN, VISIBLE];

type Track = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound;
type Theme = 'wave' | 'boss';

export class BattleMusic {
  private readonly wave: Track;
  private readonly boss: Track;
  private theme: Theme | null = null;
  private gamePaused = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: Pick<EnemyWaves, 'isBossWave'>,
    private readonly gain: MusicVolume,
  ) {
    // Иначе возврат на вкладку включит контекст, пока игра ещё стоит на паузе.
    this.scene.sound.pauseOnBlur = false;
    this.wave = this.add('music-wave');
    this.boss = this.add('music-boss');
    for (const event of focusEvents) {
      scene.game.events.on(event, this.syncPlayback, this);
    }
  }

  get volume(): number {
    return this.gain.volume;
  }

  // Ползунок. Текущий луп сразу берёт новую громкость, второй трек гаснет.
  setVolume(level: number): void {
    this.gain.setVolume(level);
    this.applyVolume();
  }

  // Окно настроек открылось посреди кроссфейда: слышно должно быть ровно то, что на ползунке.
  applyVolume(): void {
    this.scene.tweens.killTweensOf([this.wave, this.boss]);
    const current = this.current();
    if (current) {
      current.volume = this.gain.volume;
    }
    const other = current === this.boss ? this.wave : this.boss;
    if (other !== current && (other.isPlaying || other.isPaused)) {
      other.stop();
    }
  }

  // Босс — волна, которую текущая фабрика считает боссом.
  playForWave(wave: number): void {
    this.fadeTo(this.enemies.isBossWave(wave) ? 'boss' : 'wave');
  }

  setPaused(paused: boolean): void {
    this.gamePaused = paused;
    this.syncPlayback();
  }

  private syncPlayback(): void {
    // В магазине нет игровой паузы. Вкладка может стать видимой раньше возврата фокуса.
    const paused = this.gamePaused || document.hidden || !document.hasFocus();
    // При смене волны оба трека могут звучать одновременно.
    for (const track of [this.wave, this.boss]) {
      if (paused && track.isPlaying) {
        track.pause();
      } else if (!paused && track.isPaused) {
        track.resume();
      }
    }
  }

  // Гибель базы. Твины громкости тоже снимаем, иначе они доиграют уже на тишине.
  stop(): void {
    this.scene.tweens.killTweensOf([this.wave, this.boss]);
    this.wave.stop();
    this.boss.stop();
    this.theme = null;
  }

  // Рестарт сцены оставляет звуки в общем менеджере. Без destroy они наложатся на новую партию.
  destroy(): void {
    for (const event of focusEvents) {
      this.scene.game.events.off(event, this.syncPlayback, this);
    }
    this.stop();
    this.wave.destroy();
    this.boss.destroy();
  }

  private add(key: string): Track {
    return this.scene.sound.add(key, { loop: true, volume: 0 }) as Track;
  }

  private fadeTo(theme: Theme): void {
    if (this.theme === theme) {
      return;
    }
    const next = theme === 'boss' ? this.boss : this.wave;
    const previous = this.current();
    this.theme = theme;
    this.scene.tweens.killTweensOf(next);
    if (previous) {
      this.scene.tweens.killTweensOf(previous);
    }
    if (next.isPaused) {
      next.resume();
    }
    if (!next.isPlaying) {
      next.play({ loop: true, volume: 0 });
    }
    // Автопокупка может запустить следующую тему в фоновом окне.
    this.syncPlayback();
    this.scene.tweens.add({
      targets: next,
      volume: this.gain.volume,
      duration: FADE_MS,
    });
    if (!previous || previous === next) {
      return;
    }
    this.scene.tweens.add({
      targets: previous,
      volume: 0,
      duration: FADE_MS,
      onComplete: () => {
        // Пока твин шёл, тема могла смениться ещё раз. Тогда этот трек уже снова нужен.
        if (this.current() === previous) {
          return;
        }
        previous.stop();
      },
    });
  }

  private current(): Track | null {
    if (this.theme === 'boss') {
      return this.boss;
    }
    if (this.theme === 'wave') {
      return this.wave;
    }
    return null;
  }
}
