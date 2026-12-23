// Окно отличия ступени. Тот же вид, что у справки на плашке выбора сложности.
import type Phaser from 'phaser';
import { fieldInk, fieldInkStroke, fieldPaper, paintFieldPlate, paintFieldRule } from './militaryDialog';
import { makeCornerClose } from './hud/hudControls';

const CARD_W = 700;
const CARD_H = 560;

export class DifficultyDiffCard {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly overlay: Phaser.GameObjects.Container;
  private readonly title: Phaser.GameObjects.Text;
  private readonly body: Phaser.GameObjects.Text;
  private open = false;
  private onToggle?: (open: boolean) => void;

  constructor(
    scene: Phaser.Scene,
    private readonly frame: { width: number; height: number },
    depth: number,
  ) {
    this.dim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.45).setInteractive();
    this.dim.on('pointerup', () => this.setOpen(false));
    const plate = scene.add.graphics();
    paintFieldPlate(plate, CARD_W, CARD_H);
    const rule = scene.add.graphics();
    paintFieldRule(rule, -CARD_H / 2 + 78, 180);
    this.title = scene.add
      .text(0, -CARD_H / 2 + 46, '', {
        fontSize: '32px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.body = scene.add
      .text(0, -CARD_H / 2 + 108, '', {
        fontSize: '18px',
        color: fieldPaper,
        align: 'left',
        lineSpacing: 8,
        wordWrap: { width: CARD_W - 72 },
      })
      .setOrigin(0.5, 0);
    const close = makeCornerClose(scene, () => this.setOpen(false));
    close.setPosition(CARD_W / 2 - 36, -CARD_H / 2 + 36);
    const block = scene.add.rectangle(0, 0, CARD_W, CARD_H, 0x000000, 0).setInteractive();
    this.overlay = scene.add
      .container(frame.width / 2, frame.height / 2, [this.dim, plate, block, rule, this.title, this.body, close])
      .setDepth(depth)
      .setVisible(false);
  }

  onChange(request: (open: boolean) => void): void {
    this.onToggle = request;
  }

  isOpen(): boolean {
    return this.open;
  }

  layout(): void {
    this.dim.setSize(this.frame.width, this.frame.height);
    this.overlay.setPosition(this.frame.width / 2, this.frame.height / 2);
  }

  show(title: string, body: string): void {
    this.title.setText(title);
    this.body.setText(body);
    if (!this.open) {
      this.setOpen(true);
    }
  }

  setOpen(open: boolean): void {
    if (this.open === open) {
      return;
    }
    this.open = open;
    this.overlay.setVisible(open);
    this.onToggle?.(open);
  }

  coversPointer(): boolean {
    return this.open;
  }
}
