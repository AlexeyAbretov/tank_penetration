// Эскизы накладываются поверх чистой поляны только на время отладочной партии.
import Phaser from 'phaser';
import { debugBossesBefore } from '@/systems/waves/planDebugWave';

const sheet = 'field-studies';
type Patch = [frame: number, x: number, y: number];

// Каждый ряд добавляет детали к предыдущему. Пустой ряд — исходное поле.
const stages: Patch[][] = [
  [],
  [[0, 0, 270], [1, 664, 185]],
  [[2, 768, 266]],
  [[4, 252, 249], [5, 891, 0]],
  [[6, 280, 0], [7, 768, 389]],
  [[9, 494, 0], [10, 780, 105]],
  [[11, 0, 64], [12, 0, 329]],
  [[13, 300, 0], [14, 342, 94]],
  [[15, 329, 354], [16, 799, 251]],
  [[17, 152, 111], [18, 198, 302]],
  [[19, 1260, 147], [1, 407, 138], [10, 624, 293], [17, 601, 140]],
];

export class DebugBattlefield {
  static preload(scene: Phaser.Scene): void {
    scene.load.spritesheet(sheet, 'assets/field/field-studies.png', {
      frameWidth: 512, frameHeight: 256,
    });
  }

  private automatic = 0;
  private manual?: number;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private strips = 0;

  constructor(
    private readonly scene: Phaser.Scene,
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
        this.draw();
      }
    };
    keyboard?.on('keydown', onKey);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard?.off('keydown', onKey);
      this.images.length = 0;
    });
  }

  cycle(backward = false): void {
    this.manual = (this.index + (backward ? -1 : 1) + stages.length) % stages.length;
    this.draw();
  }

  private get index(): number {
    return this.manual ?? this.automatic;
  }

  get previewWave(): number {
    return Math.max(1, this.index * 10);
  }

  get pinned(): boolean {
    return this.manual !== undefined;
  }

  setWave(wave: number): void {
    const before = this.index;
    this.automatic = Math.min(debugBossesBefore(wave), stages.length - 1);
    if (before !== this.index) this.draw();
  }

  resize(width: number): void {
    const count = Math.max(0, Math.ceil((width - 1280) / 512));
    if (count === this.strips) return;
    this.strips = count;
    this.draw();
  }

  private draw(): void {
    for (const image of this.images) image.destroy();
    this.images.length = 0;
    const place = (frame: number, x: number, y: number) => {
      this.images.push(this.scene.add.image(x, y, sheet, frame).setOrigin(0).setDepth(-0.5));
    };
    for (let stage = 1; stage <= this.index; stage++) {
      for (const patch of stages[stage]) {
        // Пень и фундамент заменяют обгоревшую крону и пробитую ограду.
        if (this.index >= 7 && (patch[0] === 6 || patch[0] === 9)) continue;
        place(...patch);
      }
    }
    // На широком поле следы техники доходят до места её выхода.
    for (let i = 0; i < this.strips; i++) {
      const x = 1280 + i * 512;
      if (this.index >= 2) place(3, x, 266);
      if (this.index >= 4) place(8, x, 389);
    }
    this.changed();
  }
}
