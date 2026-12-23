// Окно отличия ступени. Тот же вид, что у справки на плашке выбора сложности.
import type Phaser from 'phaser';
import { makeCornerClose } from './hud/hudControls';
import {
  helpCardHeight,
  helpParagraphs,
  helpParagraphsHeight,
  makeHelpParagraph,
  placeHelpParagraphs,
} from './helpCard';
import { fieldInk, fieldInkStroke, paintFieldPlate, paintFieldRule } from './militaryDialog';

const CARD_W = 700;

export class DifficultyDiffCard {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly overlay: Phaser.GameObjects.Container;
  private readonly plate: Phaser.GameObjects.Graphics;
  private readonly block: Phaser.GameObjects.Rectangle;
  private readonly rule: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private bodies: Phaser.GameObjects.Text[] = [];
  private readonly close: Phaser.GameObjects.Container;
  private open = false;
  private onToggle?: (open: boolean) => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly frame: { width: number; height: number },
    depth: number,
  ) {
    this.dim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.45).setInteractive();
    this.dim.on('pointerup', () => this.setOpen(false));
    this.plate = scene.add.graphics();
    this.rule = scene.add.graphics();
    this.title = scene.add
      .text(0, 0, '', {
        fontSize: '32px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.close = makeCornerClose(scene, () => this.setOpen(false));
    this.block = scene.add.rectangle(0, 0, CARD_W, 560, 0x000000, 0).setInteractive();
    this.overlay = scene.add
      .container(frame.width / 2, frame.height / 2, [
        this.dim,
        this.plate,
        this.block,
        this.rule,
        this.title,
        this.close,
      ])
      .setDepth(depth)
      .setVisible(false);
    this.fit();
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
    for (const paragraph of this.bodies) {
      paragraph.destroy();
    }
    this.bodies = helpParagraphs(body).map((part) => makeHelpParagraph(this.scene, part, CARD_W - 72));
    this.overlay.add(this.bodies);
    this.fit();
    if (!this.open) {
      this.setOpen(true);
    }
  }

  // Карточка растёт под абзацы и остаётся внутри поля.
  private fit(): void {
    const h = helpCardHeight(helpParagraphsHeight(this.bodies), this.frame.height);
    paintFieldPlate(this.plate, CARD_W, h);
    this.block.setSize(CARD_W, h);
    this.rule.clear();
    paintFieldRule(this.rule, -h / 2 + 78, 180);
    this.title.setPosition(0, -h / 2 + 46);
    placeHelpParagraphs(this.bodies, -h / 2 + 108, CARD_W);
    this.close.setPosition(CARD_W / 2 - 36, -h / 2 + 36);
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
