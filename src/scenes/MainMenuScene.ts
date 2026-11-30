// Главное меню после предзагрузки. Продолжить — та же партия. Новая игра — выбор сложности и чистый прогресс.

import Phaser from 'phaser';
import type { CombatSave } from '../saves/CombatSave';
import { createProgressSave } from '../saves/campaignResume';
import { setDifficulty } from '../difficulty';
import { FocusPause } from '../controllers/FocusPause';
import { GAME } from '../gameConfig';
import { onLanguage, t } from '../locale';
import { EffectsVolume } from '../sounds/EffectsVolume';
import { ImpactSounds } from '../sounds/ImpactSounds';
import { MusicVolume } from '../sounds/MusicVolume';
import { fieldInk, fieldInkStroke, fieldPaper } from '../ui/militaryDialog';
import { DifficultyPanel } from '../ui/difficulty/DifficultyPanel';
import { SettingsPanel } from '../ui/settings/SettingsPanel';
import { gameVersion } from '../gameVersion';
import { GAME_SCENE, MENU_SCENE } from './sceneKeys';

const BUTTON_W = 360;
const BUTTON_H = 52;
const BUTTON_STEP = 78;
export class MainMenuScene extends Phaser.Scene {
  private difficulty!: DifficultyPanel;
  private settings!: SettingsPanel;
  private settingsOpen = false;
  private readonly musicGain = new MusicVolume();
  private readonly effectsGain = new EffectsVolume();
  private previewImpacts?: ImpactSounds;
  private effectsPreviewAt = 0;
  private pauseKey?: Phaser.Input.Keyboard.Key;
  private title!: Phaser.GameObjects.Text;
  private continueLabel!: Phaser.GameObjects.Text;
  private newGameLabel!: Phaser.GameObjects.Text;
  private settingsLabel!: Phaser.GameObjects.Text;
  private continueRoot!: Phaser.GameObjects.Container;
  private newGameRoot!: Phaser.GameObjects.Container;
  private settingsRoot!: Phaser.GameObjects.Container;
  private backdrop!: Phaser.GameObjects.Image;
  private versionText!: Phaser.GameObjects.Text;
  private stopLanguage?: () => void;

  constructor(private readonly combatSave: CombatSave) {
    super(MENU_SCENE);
  }

  create(): void {
    const frame = GAME;
    this.backdrop = this.add
      .image(frame.width / 2, frame.height / 2, 'menuBackdrop')
      .setDisplaySize(frame.width, frame.height)
      .setDepth(0);
    const copy = t().menu;
    this.title = this.add
      .text(0, 0, copy.title, {
        fontSize: '44px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(3);

    const continueBtn = this.makeButton(0, 0, () => this.continueGame());
    this.continueRoot = continueBtn.root;
    this.continueLabel = continueBtn.label;

    const newGameBtn = this.makeButton(0, 0, () => this.askNewGame());
    this.newGameRoot = newGameBtn.root;
    this.newGameLabel = newGameBtn.label;

    const settingsBtn = this.makeButton(0, 0, () => this.openSettings());
    this.settingsRoot = settingsBtn.root;
    this.settingsLabel = settingsBtn.label;

    this.versionText = this.add
      .text(0, 0, `v${gameVersion}`, {
        fontSize: '14px',
        color: fieldPaper,
      })
      .setOrigin(0.5)
      .setDepth(3);

    this.previewImpacts = new ImpactSounds(this, this.effectsGain);
    this.settings = new SettingsPanel(
      this,
      frame,
      (level) => this.musicGain.setVolume(level),
      (level) => {
        this.effectsGain.setVolume(level);
        this.previewEffect();
      },
      (on) => FocusPause.setEnabled(on),
      () => this.closeSettings(),
    );
    this.settings.setMusic(this.musicGain.volume);
    this.settings.setEffects(this.effectsGain.volume);
    this.settings.setFocusPause(FocusPause.enabled);

    this.difficulty = new DifficultyPanel(this, frame);
    this.settingsOpen = false;

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.pauseKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    }

    this.refreshContinue();
    this.applyLanguage();

    this.stopLanguage?.();
    this.stopLanguage = onLanguage(() => this.applyLanguage());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopLanguage?.();
      this.stopLanguage = undefined;
      this.previewImpacts?.destroy();
      this.previewImpacts = undefined;
    });

    this.scale.on(Phaser.Scale.Events.RESIZE, () => {
      this.layoutMenu();
      this.difficulty.layout();
      this.settings.layout();
    });
  }

  // Без «Продолжить» кнопки сдвигаются вверх на один шаг: пустой слот не остаётся.
  private layoutMenu(): void {
    const cx = GAME.width / 2;
    const cy = GAME.height / 2;
    const canContinue = this.continueRoot.visible;

    this.backdrop.setPosition(cx, cy).setDisplaySize(GAME.width, GAME.height);
    this.title.setPosition(cx, cy - 168);
    this.versionText.setPosition(cx, cy + 214);

    const row = (offset: number): number => cy + offset;
    this.continueRoot.setPosition(cx, row(-42));
    this.newGameRoot.setPosition(cx, row(canContinue ? -42 + BUTTON_STEP : -42));
    this.settingsRoot.setPosition(cx, row(canContinue ? -42 + BUTTON_STEP * 2 : -42 + BUTTON_STEP));
  }

  update(): void {
    if (this.settingsOpen && this.pauseKey && Phaser.Input.Keyboard.JustDown(this.pauseKey)) {
      this.closeSettings();
    }
  }

  private makeButton(
    x: number,
    y: number,
    fire: () => void,
  ): { root: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text } {
    const root = this.add.container(x, y).setDepth(3);
    const label = this.add
      .text(0, 0, '', {
        fontSize: '22px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    root.add(label);
    root.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-BUTTON_W / 2, -BUTTON_H / 2, BUTTON_W, BUTTON_H),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    root.on('pointerup', fire);
    return { root, label };
  }

  private refreshContinue(): void {
    const canContinue = this.combatSave.load() !== null || createProgressSave().load().awaitingShop;
    this.continueRoot.setVisible(canContinue);
    this.continueRoot.disableInteractive();
    if (canContinue) {
      this.continueRoot.setInteractive({
        hitArea: new Phaser.Geom.Rectangle(-BUTTON_W / 2, -BUTTON_H / 2, BUTTON_W, BUTTON_H),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        useHandCursor: true,
      });
    }
    this.layoutMenu();
  }

  private applyLanguage(): void {
    const copy = t().menu;
    this.title.setText(copy.title);
    this.continueLabel.setText(copy.continue);
    this.newGameLabel.setText(copy.newGame);
    this.settingsLabel.setText(copy.settings);
    this.difficulty.applyLanguage();
    this.settings.applyLanguage();
  }

  private openSettings(): void {
    if (this.settingsOpen || this.difficulty.isOpen()) {
      return;
    }
    this.settingsOpen = true;
    this.settings.setOpen(true);
  }

  private closeSettings(): void {
    if (!this.settingsOpen) {
      return;
    }
    this.settingsOpen = false;
    this.settings.setOpen(false);
  }

  private previewEffect(): void {
    const now = performance.now();
    if (now - this.effectsPreviewAt < 180) {
      return;
    }
    this.effectsPreviewAt = now;
    this.previewImpacts?.play();
  }

  private continueGame(): void {
    if (this.settingsOpen || this.difficulty.isOpen()) {
      return;
    }
    this.scene.start(GAME_SCENE);
  }

  private askNewGame(): void {
    if (this.settingsOpen || this.difficulty.isOpen()) {
      return;
    }
    this.difficulty.open(
      (id) => {
        setDifficulty(id);
        createProgressSave().reset();
        this.combatSave.clear();
        this.scene.start(GAME_SCENE);
      },
      () => this.difficulty.hide(),
    );
  }
}