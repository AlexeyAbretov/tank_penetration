// Ручной выбор эскиза нужен только отладочной кампании. Сам рисунок общий с обычной партией.
import Phaser from 'phaser';
import { DebugEnemyFactory } from '@/entities/enemies/DebugEnemyFactory';
import { campaignFieldStage, lastFieldStage, type FieldStages } from '@/gfx/fieldStages';
import { debugBossesBefore } from '@/systems/waves/planDebugWave';

export class DebugBattlefield {
  private automatic = 0;
  private manual?: number;

  constructor(
    scene: Phaser.Scene,
    private readonly field: FieldStages,
    private readonly changed: () => void,
  ) {
    const keyboard = scene.input.keyboard;
    // Именованные события Phaser зависят от keyCode. Физическая клавиша доступна и без него.
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'KeyB' || event.keyCode === Phaser.Input.Keyboard.KeyCodes.B) {
        this.cycle(event.shiftKey);
      } else if (event.code === 'KeyC' || event.keyCode === Phaser.Input.Keyboard.KeyCodes.C) {
        this.manual = undefined;
        this.show();
      }
    };
    keyboard?.on('keydown', onKey);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard?.off('keydown', onKey);
    });
  }

  cycle(backward = false): void {
    this.manual = (this.index + (backward ? -1 : 1) + lastFieldStage + 1) % (lastFieldStage + 1);
    this.show();
  }

  private get index(): number {
    return this.manual ?? this.automatic;
  }

  get previewWave(): number {
    return this.field.previewWave;
  }

  get pinned(): boolean {
    return this.manual !== undefined;
  }

  get images(): FieldStages['images'] {
    return this.field.images;
  }

  setWave(wave: number): void {
    const before = this.index;
    this.automatic = DebugEnemyFactory.likeGameWaves()
      ? campaignFieldStage(wave)
      : Math.min(debugBossesBefore(wave), lastFieldStage);
    if (before !== this.index) this.show();
  }

  resize(width: number): void {
    this.field.resize(width);
  }

  private show(): void {
    this.field.setStage(this.index);
    this.changed();
  }
}
