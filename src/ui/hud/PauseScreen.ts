// Экран обычной паузы передаёт команды продолжения, новой игры и выхода в меню.
import Phaser from 'phaser';
import { t } from '@/locale';
import { fieldInk, fieldInkStroke, fieldPaper, paintFieldPlate, paintFieldRule, paintOrderBar } from '../militaryDialog';
import type { HudFrame } from './hudTypes';
import { makeCornerClose } from './hudControls';

export class PauseScreen {
  private readonly pauseOverlay: Phaser.GameObjects.Container;
  private readonly pauseDim: Phaser.GameObjects.Rectangle;
  private readonly pauseTitle: Phaser.GameObjects.Text;
  private readonly pauseHint: Phaser.GameObjects.Text;
  private readonly pauseResume: Phaser.GameObjects.Text;
  private readonly pauseFresh: Phaser.GameObjects.Text;
  private readonly pauseMainMenu: Phaser.GameObjects.Text;
  private resumeRequest?: () => void;
  private newGameRequest?: () => void;
  private mainMenuRequest?: () => void;

  constructor(scene: Phaser.Scene, private readonly frame: HudFrame) {
    this.pauseOverlay = scene.add.container(frame.width / 2, frame.height / 2).setDepth(90).setVisible(false);
    this.pauseDim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.45).setInteractive();
    const pauseW = 520;
    const pauseH = 380;
    const pausePlateY = 8;
    const pausePlate = scene.add.graphics().setPosition(0, pausePlateY);
    paintFieldPlate(pausePlate, pauseW, pauseH);
    const pauseRule = scene.add.graphics();
    paintFieldRule(pauseRule, -70, 180);
    const hudCopy = t().hud;
    const pauseTitle = scene.add
      .text(0, -108, hudCopy.pause, {
        fontSize: '48px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.pauseTitle = pauseTitle;
    const pauseHint = scene.add
      .text(0, -46, hudCopy.resume, {
        fontSize: '20px',
        color: fieldPaper,
      })
      .setOrigin(0.5);
    this.pauseHint = pauseHint;
    this.pauseOverlay.add([this.pauseDim, pausePlate, pauseRule, pauseTitle, pauseHint]);

    const addButton = (y: number, text: string, action: () => void) => {
      const button = scene.add.container(0, y);
      const face = scene.add.graphics();
      paintOrderBar(face, 300, 52);
      const label = scene.add.text(0, 0, text, { fontSize: '18px', color: fieldInk }).setOrigin(0.5);
      button.add([face, label]);
      button.setInteractive({
        hitArea: new Phaser.Geom.Rectangle(-150, -26, 300, 52),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        useHandCursor: true,
      });
      button.on('pointerup', action);
      this.pauseOverlay.add(button);
      return label;
    };

    const resume = () => this.resumeRequest?.();
    this.pauseResume = addButton(12, hudCopy.resumeButton, resume);
    this.pauseFresh = addButton(74, hudCopy.newGame, () => this.newGameRequest?.());
    this.pauseMainMenu = addButton(136, hudCopy.mainMenu, () => this.mainMenuRequest?.());
    const pauseClose = makeCornerClose(scene, resume);
    pauseClose.setPosition(pauseW / 2 - 40, pausePlateY - pauseH / 2 + 38);
    this.pauseOverlay.add(pauseClose);
  }

  layout(): void {
    const { width, height } = this.frame;
    this.pauseDim.setSize(width, height);
    this.pauseOverlay.setPosition(width / 2, height / 2);
  }

  applyLanguage(): void {
    const copy = t().hud;
    this.pauseTitle.setText(copy.pause);
    this.pauseHint.setText(copy.resume);
    this.pauseResume.setText(copy.resumeButton);
    this.pauseFresh.setText(copy.newGame);
    this.pauseMainMenu.setText(copy.mainMenu);
  }

  onResume(request: () => void): void {
    this.resumeRequest = request;
  }

  onNewGame(request: () => void): void {
    this.newGameRequest = request;
  }

  onMainMenu(request: () => void): void {
    this.mainMenuRequest = request;
  }

  get visible(): boolean {
    return this.pauseOverlay.visible;
  }

  setPaused(paused: boolean): void {
    this.pauseOverlay.setVisible(paused);
  }
}
