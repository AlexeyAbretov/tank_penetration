// Экран обычной паузы передаёт команды продолжения, новой игры и выхода в меню.
import Phaser from 'phaser';
import { t } from '@/locale';
import { fieldInk, fieldInkStroke, fieldPaper, paintFieldPlate, paintFieldRule, paintOrderBar } from '../militaryDialog';
import type { HudFrame } from './GameHud.types';
import { makeCornerClose } from './hudControls';

export class PauseScreen {
  private readonly pauseOverlay: Phaser.GameObjects.Container;
  private readonly pauseDim: Phaser.GameObjects.Rectangle;
  private readonly pauseTitle: Phaser.GameObjects.Text;
  private readonly pauseHint: Phaser.GameObjects.Text;
  private readonly pauseFresh: Phaser.GameObjects.Text;
  private readonly pauseMainMenu: Phaser.GameObjects.Text;
  private resumeRequest?: () => void;
  private newGameRequest?: () => void;
  private mainMenuRequest?: () => void;

  constructor(scene: Phaser.Scene, private readonly frame: HudFrame) {
    this.pauseOverlay = scene.add.container(frame.width / 2, frame.height / 2).setDepth(90).setVisible(false);
    this.pauseDim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.45).setInteractive();
    const pauseW = 520;
    const pauseH = 340;
    const pausePlateY = 8;
    const pausePlate = scene.add.graphics().setPosition(0, pausePlateY);
    paintFieldPlate(pausePlate, pauseW, pauseH);
    const pauseRule = scene.add.graphics();
    paintFieldRule(pauseRule, -32, 180);
    const hudCopy = t().hud;
    const pauseTitle = scene.add
      .text(0, -70, hudCopy.pause, {
        fontSize: '48px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.pauseTitle = pauseTitle;
    const pauseHint = scene.add
      .text(0, -8, hudCopy.resume, {
        fontSize: '20px',
        color: fieldPaper,
      })
      .setOrigin(0.5);
    this.pauseHint = pauseHint;
    const fresh = scene.add.container(0, 72);
    const freshFace = scene.add.graphics();
    paintOrderBar(freshFace, 300, 52);
    const freshLabel = scene.add
      .text(0, 0, hudCopy.newGame, {
        fontSize: '18px',
        color: fieldInk,
      })
      .setOrigin(0.5);
    this.pauseFresh = freshLabel;
    fresh.add([freshFace, freshLabel]);
    fresh.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-150, -26, 300, 52),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    fresh.on('pointerup', () => this.newGameRequest?.());
    const menu = scene.add.container(0, 130);
    const menuFace = scene.add.graphics();
    paintOrderBar(menuFace, 300, 52);
    const menuLabel = scene.add
      .text(0, 0, hudCopy.mainMenu, {
        fontSize: '18px',
        color: fieldInk,
      })
      .setOrigin(0.5);
    this.pauseMainMenu = menuLabel;
    menu.add([menuFace, menuLabel]);
    menu.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-150, -26, 300, 52),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    menu.on('pointerup', () => this.mainMenuRequest?.());
    // На телефоне нет Esc. Крестик продолжает бой, кнопки ниже его не заменяют.
    const pauseClose = makeCornerClose(scene, () => this.resumeRequest?.());
    pauseClose.setPosition(pauseW / 2 - 40, pausePlateY - pauseH / 2 + 38);
    this.pauseOverlay.add([this.pauseDim, pausePlate, pauseRule, pauseTitle, pauseHint, fresh, menu, pauseClose]);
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
