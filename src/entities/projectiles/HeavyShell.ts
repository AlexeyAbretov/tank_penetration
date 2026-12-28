// Снаряд тяжёлого танка. Нос картинки смотрит влево, к базе.
// Лазер его не берёт: это не ракета. Стена и броня танка встречают его как чужой выстрел.

import Phaser, { type Scene } from 'phaser';
import { preloadShellBurst, shellBurstAt } from '@/gfx/shellBurst';
import { setTextureFilter } from '@/gfx/textureFilter';
import { EnemyShot } from './EnemyShot';

export class HeavyShell extends EnemyShot {
  static readonly textureKey = 'heavy-tank-shell';
  static readonly imagePath = 'assets/enemies/heavy-tank/heavy-tank-shell.png';
  // Кадр 192×96. Нос и огонь занимают почти всю ширину, тело ниже середины.
  static readonly frame = { w: 192, h: 96 };
  // Вдвое меньше кадра на поле: болванка уже ствола, из которого вылетела.
  static readonly scale = 0.25;
  // Хитбокс по стальному телу, без ореола огня по краям картинки.
  static readonly bodySize = { w: 78, h: 28, x: 48, y: 32 };
  static preload(scene: Scene): void {
    preloadShellBurst(scene);
  }

  protected ensureTextures(scene: Scene): void {
    if (scene.textures.exists(HeavyShell.textureKey)) {
      setTextureFilter(scene.textures.get(HeavyShell.textureKey), Phaser.Textures.FilterMode.LINEAR);
    }
  }

  // Вспышка, огонь и серый дым на броне. Тот же лист играет снаряд САУ.
  static burstAt(scene: Scene, x: number, y: number): void {
    shellBurstAt(scene, x, y);
  }

  constructor(scene: Scene, x: number, y: number, damage: number) {
    super(scene, x, y, damage, HeavyShell.textureKey);

    this.ensureTextures(scene);

    this.setScale(HeavyShell.scale);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(HeavyShell.bodySize.w, HeavyShell.bodySize.h);
    body.setOffset(HeavyShell.bodySize.x, HeavyShell.bodySize.y);
  }

  // Картинка уже смотрит влево. Угол полёта 0 — вправо, поэтому от него отнимается разворот.
  override launch(angle: number, speed: number): this {
    const shot = super.launch(angle, speed);
    this.setRotation(Phaser.Math.Angle.Wrap(angle - Math.PI));
    return shot;
  }

  // Хлопок пули здесь лишний: пушку озвучивает сам танк.
  protected override reportShot(): void {}
}
