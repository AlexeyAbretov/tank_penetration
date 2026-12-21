// Огонь раскрывается от середины к краям поля. После него остаётся только уголь.
import type Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { campfire, placeCampfires, scorchedEarth } from '@/gfx/flame';
import { smokePuffKey } from '@/gfx/smokePuff';
import { ARMOR_SPARK_KEY } from '@/gfx/sparks';
import { napalmRules as rules } from './napalmRules';

export class NapalmStrip {
  private earth?: Phaser.GameObjects.Container;
  private fire?: Phaser.GameObjects.Container;
  private readonly width: number;

  constructor(scene: Phaser.Scene, private readonly duration: number, private readonly widthLevel: number) {
    this.width = rules.widthFor(GAME.width, widthLevel);
    if (!scene.textures.exists(campfire.sheetKey)) return;
    const height = GAME.bannerY;
    this.earth = scene.add.container(0, 0).setDepth(0.1);
    const fire = scene.add.container(0, 0).setDepth(0.2);
    this.fire = fire;
    if (scene.textures.exists(scorchedEarth.sheetKey)) {
      for (let y = 0, i = 0; y < height; y += 68, i++) {
        this.earth.add(scene.add.sprite(0, y, scorchedEarth.sheetKey, i % scorchedEarth.frames)
          .setDisplaySize(this.width * 1.28, 165).setFlipX(i % 2 === 0));
      }
    }

    const columns = rules.columnsFor(GAME.width, widthLevel);
    const points = [];
    for (let row = 0; row < 15; row++) {
      for (let col = 0; col < columns; col++) {
        points.push({
          x: ((col + 0.4 + (row % 2) * 0.2) / columns - 0.5) * this.width,
          y: (row + 1) * height / 15 - (col * 7 + row * 3) % 13,
        });
      }
    }
    placeCampfires(scene, points).forEach((sprite, i) => {
      sprite.setScale(1.12, 0.78 + (i * 13 % 11) * 0.05).setFlipX(i % 3 === 0);
      fire.add(sprite);
    });
    const area = {
      x: { min: -this.width / 2, max: this.width / 2 },
      y: { min: 0, max: height },
    };
    fire.add(scene.add.particles(0, 0, smokePuffKey(scene), {
      ...area, frequency: 35, lifespan: 1100, speedY: -64, speedX: 18,
      scale: { start: 0.6, end: 2.2 }, alpha: { start: 0.48, end: 0 }, tint: 0x292220,
    }));
    fire.add(scene.add.particles(0, 0, ARMOR_SPARK_KEY, {
      ...area, frequency: 20, lifespan: 540, speedY: { min: -130, max: -60 },
      speedX: { min: -25, max: 25 }, scale: { start: 0.65, end: 0 }, tint: 0xffaa33,
    }));
  }

  update(left: number): void {
    const center = GAME.width / 2;
    const scale = rules.widthFor(GAME.width, this.widthLevel) / this.width;
    this.earth?.setX(center).setScale(scale, 1).setAlpha(Math.min(1, (rules.scorchMs + left) / 900));
    if (left <= 0) {
      this.fire?.destroy();
      this.fire = undefined;
    } else if (this.fire) {
      const spread = Math.min(1, (this.duration - left) / 180);
      this.fire.setPosition(center, GAME.bannerY * (1 - spread) / 2)
        .setScale(scale, spread).setAlpha(Math.min(1, left / 1000));
    }
  }

  destroy(): void {
    this.fire?.destroy();
    this.earth?.destroy();
  }
}
