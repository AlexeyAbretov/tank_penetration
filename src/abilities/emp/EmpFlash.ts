// Вспышка ЭМИ: лист кадров. Луч падает к земле, затем полусфера накрывает поле.

import Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { setTextureFilter } from '@/gfx/textureFilter';

// Кадр листа 192×128, сорок штук в ряд. Низ кадра — земля, луч входит сверху.
const FRAME = { w: 192, h: 128 };
const FRAMES = 40;
const FPS = 20;

export class EmpFlash {
  static readonly sheetKey = 'emp-flash';
  static readonly animKey = 'emp-flash';
  // Путь буквальный: singlefile-сборка подменяет его на data:.
  static readonly sheetPath = 'assets/abilities/emp-flash.png';
  // Ролик 2 с. Без листа глушение ждёт столько же, чтобы удар не сработал мгновенно.
  static readonly playMs = (FRAMES / FPS) * 1000;
  // С этого кадра у земли всходит полусфера. Раньше в листе только луч.
  static readonly spreadFrame = 12;
  static readonly spreadMs = (EmpFlash.spreadFrame / FPS) * 1000;

  private sprite?: Phaser.GameObjects.Sprite;

  constructor(private readonly scene: Phaser.Scene) {}

  get frameIndex(): number | undefined {
    return this.sprite?.anims.currentFrame?.index;
  }

  static preload(scene: Phaser.Scene): void {
    if (scene.textures.exists(EmpFlash.sheetKey)) {
      const first = scene.textures.get(EmpFlash.sheetKey).get(0);
      if (first.width === FRAME.w && first.height === FRAME.h) {
        return;
      }
      scene.textures.remove(EmpFlash.sheetKey);
    }
    scene.load.spritesheet(EmpFlash.sheetKey, EmpFlash.sheetPath, {
      frameWidth: FRAME.w,
      frameHeight: FRAME.h,
    });
  }

  static ensure(scene: Phaser.Scene): void {
    if (!scene.textures.exists(EmpFlash.sheetKey)) {
      return;
    }
    setTextureFilter(scene.textures.get(EmpFlash.sheetKey), Phaser.Textures.FilterMode.NEAREST);
    const current = scene.anims.exists(EmpFlash.animKey) ? scene.anims.get(EmpFlash.animKey) : null;
    if (current && current.frames.length === FRAMES) {
      return;
    }
    if (current) {
      scene.anims.remove(EmpFlash.animKey);
    }
    scene.anims.create({
      key: EmpFlash.animKey,
      frames: scene.anims.generateFrameNumbers(EmpFlash.sheetKey, {
        start: 0,
        end: FRAMES - 1,
      }),
      frameRate: FPS,
      repeat: 0,
    });
  }

  start(onComplete: () => void): void {
    EmpFlash.ensure(this.scene);
    if (!this.scene.textures.exists(EmpFlash.sheetKey) || !this.scene.anims.exists(EmpFlash.animKey)) {
      return;
    }
    // Выше солдат, техники и снарядов, ниже ленты. Низ кадра стоит на линии баннера.
    this.sprite = this.scene.add.sprite(0, 0, EmpFlash.sheetKey, 0).setOrigin(0.5, 1).setDepth(40);
    this.place();
    this.sprite.play(EmpFlash.animKey);
    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, onComplete);
  }

  cancel(): void {
    this.sprite?.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.sprite?.destroy();
    this.sprite = undefined;
  }

  // Ширина поля тянет кадр на весь холст. Пиксель остаётся квадратным, верх уходит за кромку.
  place(): void {
    const sprite = this.sprite;
    if (!sprite) {
      return;
    }
    const scale = GAME.width / FRAME.w;
    sprite.setPosition(GAME.width / 2, GAME.bannerY);
    sprite.setScale(scale);
  }
}
