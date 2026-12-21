// База и поворот дороги неподвижны. За правым краем повторяется только открытый луг.
import type Phaser from 'phaser';
import { preloadFieldStages } from './fieldStages';

export function preloadBattlefield(scene: Phaser.Scene): void {
  scene.load.image('battlefield', 'assets/field/battlefield.png');
  scene.load.image('meadow', 'assets/field/meadow.png');
  preloadFieldStages(scene);
}

export function createBattlefield(scene: Phaser.Scene, width: number) {
  const base = scene.add.image(0, 0, 'battlefield').setOrigin(0).setDepth(-1);
  const meadowWidth = scene.textures.getFrame('meadow').width;
  const strips: Phaser.GameObjects.Image[] = [];

  // Камера обрезает последнюю полосу. При остановке сцены Phaser удаляет весь её список объектов.
  function resize(fieldWidth: number): void {
    const count = Math.max(0, Math.ceil((fieldWidth - base.width) / meadowWidth));
    while (strips.length > count) {
      strips.pop()?.destroy();
    }
    while (strips.length < count) {
      const x = base.width + strips.length * meadowWidth;
      strips.push(scene.add.image(x, 0, 'meadow').setOrigin(0).setDepth(-1));
    }
  }

  resize(width);
  return { resize };
}
