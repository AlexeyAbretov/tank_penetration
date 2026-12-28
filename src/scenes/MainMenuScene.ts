// Главное меню после предзагрузки, если вкладка не вернулась в партию. Новая игра открывает сложность: плашка начинает ступень сначала, кнопка справа продолжает запись.

import Phaser from 'phaser';
import type { Campaign } from '@/saves/campaignResume';
import type { SaveSlotId } from '@/difficulty';
import { FocusPause } from '@/controllers/FocusPause';
import { GAME } from '@/gameConfig';
import { onLanguage, t } from '@/locale';
import type { EffectsVolume } from '@/sounds/EffectsVolume';
import { ImpactSounds } from '@/sounds/ImpactSounds';
import type { MusicVolume } from '@/sounds/MusicVolume';
import { fieldInk, fieldInkStroke, fieldPaper } from '@/ui/militaryDialog';
import { DifficultyPanel } from '@/ui/difficulty/DifficultyPanel';
import { SettingsPanel } from '@/ui/settings/SettingsPanel';
import { gameVersion } from '@/gameVersion';
import { GAME_SCENE, MENU_SCENE } from './sceneKeys';

const BUTTON_W = 360;
const BUTTON_H = 52;
const BUTTON_STEP = 78;
export class MainMenuScene extends Phaser.Scene {
  private difficulty!: DifficultyPanel;
  private settings!: SettingsPanel;
  private settingsOpen = false;
  private previewImpacts?: ImpactSounds;
  private effectsPreviewAt = 0;
  private pauseKey?: Phaser.Input.Keyboard.Key;
  private title!: Phaser.GameObjects.Text;
  private newGameLabel!: Phaser.GameObjects.Text;
  private continueLabel?: Phaser.GameObjects.Text;
  private settingsLabel!: Phaser.GameObjects.Text;
  private newGameRoot!: Phaser.GameObjects.Container;
  private continueRoot?: Phaser.GameObjects.Container;
  private settingsRoot!: Phaser.GameObjects.Container;
  private backdrop!: Phaser.GameObjects.Image;
  private versionText!: Phaser.GameObjects.Text;

  constructor(
    private readonly campaign: Campaign,
    private readonly musicGain: MusicVolume,
    private readonly effectsGain: EffectsVolume,
    private readonly lockSlot: SaveSlotId | null = null,
  ) {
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

    const newGameBtn = this.makeButton(0, 0, () => this.askNewGame());
    this.newGameRoot = newGameBtn.root;
    this.newGameLabel = newGameBtn.label;

    if (this.lockSlot) {
      const continueBtn = this.makeButton(0, 0, () => this.continueLocked());
      this.continueRoot = continueBtn.root;
      this.continueLabel = continueBtn.label;
    }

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

    this.layoutMenu();
    this.applyLanguage();
    this.bindEvents();
  }

  private bindEvents(): void {
    const stopLanguage = onLanguage(() => this.applyLanguage());
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layoutFrame, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layoutFrame, this);
      stopLanguage();
      this.previewImpacts?.destroy();
      this.previewImpacts = undefined;
    });
  }

  private layoutFrame(): void {
    this.layoutMenu();
    this.difficulty.layout();
    this.settings.layout();
  }

  private layoutMenu(): void {
    const cx = GAME.width / 2;
    const cy = GAME.height / 2;
    this.backdrop.setPosition(cx, cy).setDisplaySize(GAME.width, GAME.height);
    this.title.setPosition(cx, cy - 184);
    this.versionText.setPosition(cx, cy + 240);
    let y = cy - 66;
    const roots = this.continueRoot
      ? [this.newGameRoot, this.continueRoot, this.settingsRoot]
      : [this.newGameRoot, this.settingsRoot];
    for (const root of roots) {
      root.setPosition(cx, y);
      y += BUTTON_STEP;
    }
    if (this.continueRoot && this.lockSlot) {
      const ready = this.campaign.canResumeCampaign(this.lockSlot);
      this.continueRoot.setAlpha(ready ? 1 : 0.45);
      if (ready) {
        this.continueRoot.setInteractive({
          hitArea: new Phaser.Geom.Rectangle(-BUTTON_W / 2, -BUTTON_H / 2, BUTTON_W, BUTTON_H),
          hitAreaCallback: Phaser.Geom.Rectangle.Contains,
          useHandCursor: true,
        });
      } else {
        this.continueRoot.disableInteractive();
      }
    }
  }

  update(): void {
    if (this.pauseKey && Phaser.Input.Keyboard.JustDown(this.pauseKey)) {
      if (this.settingsOpen) {
        this.closeSettings();
      } else if (this.difficulty.isOpen()) {
        this.difficulty.back();
      }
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

  private applyLanguage(): void {
    const copy = t().menu;
    this.title.setText(copy.title);
    this.newGameLabel.setText(copy.newGame);
    this.continueLabel?.setText(t().difficulty.resume);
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

  private enterRun(): void {
    this.scene.start(GAME_SCENE);
  }

  private continueLocked(): void {
    if (!this.lockSlot || this.settingsOpen || !this.campaign.canResumeCampaign(this.lockSlot)) {
      return;
    }
    this.campaign.resume(this.lockSlot);
    this.enterRun();
  }

  private askNewGame(): void {
    if (this.settingsOpen || this.difficulty.isOpen()) {
      return;
    }
    if (this.lockSlot) {
      this.campaign.startNewCampaign(this.lockSlot);
      this.enterRun();
      return;
    }
    this.difficulty.open(
      (id) => {
        this.campaign.startNewCampaign(id);
        this.enterRun();
      },
      () => this.difficulty.hide(),
      {
        canResume: (id) => this.campaign.canResumeCampaign(id),
        onResume: (id) => {
          this.campaign.resume(id);
          this.enterRun();
        },
      },
    );
  }
}
