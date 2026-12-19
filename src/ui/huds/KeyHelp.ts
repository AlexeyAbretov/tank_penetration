// Кнопка «?» и справка по доступным сейчас командам.
import type Phaser from 'phaser';
import { t, type KeyLine } from '@/locale';
import { fieldInk, fieldInkStroke, fieldPaper, paintFieldPlate, paintFieldRule } from '../militaryDialog';
import type { HudFrame } from './GameHud.types';
import { covers, drawMetalPlate, makeCornerClose } from './hudControls';

export class KeyHelp {
  private readonly keysButton: Phaser.GameObjects.Rectangle;
  private readonly keysFace: Phaser.GameObjects.Graphics;
  private readonly keysMark: Phaser.GameObjects.Text;
  private readonly keysDim: Phaser.GameObjects.Rectangle;
  private readonly keysOverlay: Phaser.GameObjects.Container;
  private readonly keysPanel: Phaser.GameObjects.Rectangle;
  private readonly keysPlate: Phaser.GameObjects.Graphics;
  private readonly keysClose: Phaser.GameObjects.Container;
  private readonly keysTitle: Phaser.GameObjects.Text;
  private readonly keysRule: Phaser.GameObjects.Graphics;
  private keyRows: Phaser.GameObjects.Text[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly frame: HudFrame,
    private readonly controlHints: () => readonly KeyLine[],
  ) {
    // Справа на ленте. Прямоугольник только ловит клик: рисунок — отдельная пластина.
    const keysX = frame.width - 56;
    const keysY = 677;
    this.keysButton = scene.add
      .rectangle(keysX, keysY, 40, 40, 0x000000, 0)
      .setDepth(80)
      .setInteractive({ useHandCursor: true });
    this.keysFace = scene.add.graphics().setPosition(keysX, keysY).setDepth(81);
    drawMetalPlate(this.keysFace);
    this.keysMark = scene.add
      .text(keysX, keysY, '?', {
        fontSize: '24px',
        color: '#f0d56a',
      })
      .setOrigin(0.5)
      .setDepth(82);
    this.keysButton.on('pointerup', () => {
      if (!this.keysOverlay.visible) {
        this.setKeysOpen(true);
      }
    });

    // Выше ленты и магазина (70), ниже поражения (85), настроек (88) и паузы (90).
    // Затемнение слабое: окно само полупрозрачное, поле за ним должно остаться узнаваемым.
    this.keysDim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.28).setInteractive();
    // Прямоугольник только ловит клик. Рисунок — полевая карточка, её высота меняется со списком.
    this.keysPanel = scene.add.rectangle(0, 0, 540, 320, 0x000000, 0);
    this.keysPanel.setInteractive();
    this.keysPlate = scene.add.graphics();
    this.keysClose = makeCornerClose(scene, () => this.setKeysOpen(false));
    this.keysTitle = scene.add
      .text(0, 0, t().hud.keys, {
        fontSize: '32px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.keysRule = scene.add.graphics();
    this.keysOverlay = scene.add
      .container(frame.width / 2, frame.height / 2, [
        this.keysDim,
        this.keysPlate,
        this.keysPanel,
        this.keysTitle,
        this.keysRule,
        this.keysClose,
      ])
      .setDepth(82)
      .setVisible(false);
  }

  get buttonLeft(): number {
    return this.keysButton.x - this.keysButton.width / 2;
  }

  layout(): void {
    const { width, height } = this.frame;
    const keysX = width - 56;
    this.keysButton.setPosition(keysX, 677);
    this.keysFace.setPosition(keysX, 677);
    this.keysMark.setPosition(keysX, 677);

    this.keysDim.setSize(width, height);
    this.keysOverlay.setPosition(width / 2, height / 2);
  }

  applyLanguage(): void {
    this.keysTitle.setText(t().hud.keys);
    this.refresh();
  }

  refresh(): void {
    if (this.keysOverlay.visible) {
      this.layoutKeys();
    }
  }

  coversPointer(pointer: Phaser.Input.Pointer): boolean {
    return this.keysOverlay.visible || covers(this.keysButton, pointer);
  }

  setKeysOpen(open: boolean): void {
    if (open) {
      this.layoutKeys();
    }
    this.keysOverlay.setVisible(open);
  }

  // Даже с командами дебага у карточки остаются поля сверху и снизу.
  private layoutKeys(): void {
    for (const row of this.keyRows) {
      row.destroy();
    }
    this.keyRows = [];

    const hints = this.controlHints();
    const titleBand = 68;
    const padBottom = 28;
    const available = this.frame.height - 2 * 32 - titleBand - padBottom;
    const rowH = Math.min(34, Math.floor(available / hints.length));
    const w = 540;
    const h = titleBand + hints.length * rowH + padBottom;
    this.keysPanel.setSize(w, h);
    paintFieldPlate(this.keysPlate, w, h, 0.88);
    this.keysTitle.setY(-h / 2 + 34);
    this.keysClose.setPosition(w / 2 - 40, -h / 2 + 38);

    this.keysRule.clear();
    paintFieldRule(this.keysRule, -h / 2 + 58, w / 2 - 28);

    const scene = this.keysTitle.scene;
    const keyX = -w / 2 + 40;
    const actionX = -w / 2 + 248;
    const firstY = -h / 2 + titleBand + rowH / 2;
    const keyStyle = {
      fontSize: '20px',
      color: fieldInk,
      stroke: fieldInkStroke,
      strokeThickness: 3,
    };
    const actionStyle = { ...keyStyle, color: fieldPaper };

    hints.forEach((line, index) => {
      const y = firstY + index * rowH;
      const keyText = scene.add.text(keyX, y, line.key, keyStyle).setOrigin(0, 0.5);
      const actionText = scene.add.text(actionX, y, line.action, actionStyle).setOrigin(0, 0.5);
      this.keysOverlay.add([keyText, actionText]);
      this.keyRows.push(keyText, actionText);
    });
  }
}
