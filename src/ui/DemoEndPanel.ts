// Экран конца демо. Строки уже в языке: окно только рисует заголовок, текст и кнопку в магазин очков.

import Phaser from 'phaser';
import { t } from '@/locale';
import {
  fieldInk,
  fieldInkStroke,
  fieldPaper,
  paintFieldPlate,
  paintOrderBar,
} from './militaryDialog';

const PANEL_W = 720;
const PANEL_H = 420;
const BUTTON_W = 280;

export type DemoEndDelegate = {
  press(): void;
};

export class DemoEndPanel {
  readonly container: Phaser.GameObjects.Container;

  private readonly titleText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private readonly shopLabel: Phaser.GameObjects.Text;
  private victory = false;

  constructor(
    scene: Phaser.Scene,
    private readonly demo: DemoEndDelegate,
    private readonly screen: { width: number; height: number },
  ) {
    const dim = scene.add.rectangle(0, 0, screen.width, screen.height, 0x000000, 0.62).setInteractive();
    const panel = scene.add.graphics();
    paintFieldPlate(panel, PANEL_W, PANEL_H);
    this.titleText = scene.add
      .text(0, -150, '', {
        fontSize: '36px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.bodyText = scene.add
      .text(0, -20, '', {
        fontSize: '18px',
        color: fieldPaper,
        align: 'center',
        wordWrap: { width: PANEL_W - 80 },
      })
      .setOrigin(0.5);
    const button = scene.add.container(0, 150);
    const face = scene.add.graphics();
    paintOrderBar(face, BUTTON_W, 48);
    this.shopLabel = scene.add.text(0, 0, '', { fontSize: '18px', color: fieldInk }).setOrigin(0.5);
    button.add([face, this.shopLabel]);
    button.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-BUTTON_W / 2, -24, BUTTON_W, 48),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    button.on('pointerup', () => {
      if (this.container.visible) {
        this.demo.press();
      }
    });
    this.container = scene.add.container(screen.width / 2, screen.height / 2, [
      dim,
      panel,
      this.titleText,
      this.bodyText,
      button,
    ]);
    this.container.setDepth(85).setVisible(false);
    this.layout();
  }

  show(victory: boolean): void {
    this.victory = victory;
    this.paint();
    this.container.setVisible(true);
  }

  hide(): void {
    this.container.setVisible(false);
  }

  isOpen(): boolean {
    return this.container.visible;
  }

  applyLanguage(): void {
    if (this.container.visible) {
      this.paint();
    }
  }

  layout(): void {
    this.container.setPosition(this.screen.width / 2, this.screen.height / 2);
  }

  private paint(): void {
    const copy = t().demo;
    this.titleText.setText(this.victory ? copy.complete : copy.over);
    this.bodyText.setText(copy.body);
    this.shopLabel.setText(t().defeat.toShop);
  }
}
