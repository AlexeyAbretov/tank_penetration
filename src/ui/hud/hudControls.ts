// Общие детали ленты, плашек и экранов HUD.
import Phaser from 'phaser';
import { setTextureFilter } from '@/gfx/textureFilter';
import { fieldInk } from '../militaryDialog';

export function covers(
  item: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Container | Phaser.GameObjects.Text,
  pointer: Phaser.Input.Pointer,
): boolean {
  return item.visible && item.getBounds().contains(pointer.worldX, pointer.worldY);
}

export function nearest(scene: Phaser.Scene, key: string): void {
  if (!scene.textures.exists(key)) {
    return;
  }
  setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
}

// Та же метка, что у окна клавиш. Зона шире глифа: на телефоне в 36 px трудно попасть.
export function makeCornerClose(scene: Phaser.Scene, onClose: () => void): Phaser.GameObjects.Container {
  const hit = scene.add.rectangle(0, 0, 48, 48, 0x000000, 0.001).setInteractive({ useHandCursor: true });
  const mark = scene.add
    .text(0, -1, '×', {
      fontSize: '32px',
      color: fieldInk,
    })
    .setOrigin(0.5);
  hit.on('pointerup', () => onClose());
  return scene.add.container(0, 0, [hit, mark]);
}

// Та же пластина, что у кнопки клавиш: тёмный металл, толстая латунь, пробоины по углам.
export function drawMetalPlate(g: Phaser.GameObjects.Graphics): void {
  const size = 40;
  const left = -size / 2;
  const top = -size / 2;

  g.fillStyle(0xc4a15a, 1);
  g.fillRect(left, top, size, size);
  g.fillStyle(0x1a1814, 1);
  g.fillRect(left + 3, top + 3, size - 6, size - 6);
  g.fillStyle(0x2a261f, 1);
  g.fillRect(left + 6, top + 6, size - 12, size - 12);

  const bulletHole = (x: number, y: number): void => {
    g.fillStyle(0x4a4336, 1);
    g.fillCircle(x + 0.5, y + 0.6, 3.3);
    g.fillStyle(0x8a7a56, 1);
    g.fillCircle(x - 0.6, y - 0.7, 2.3);
    g.fillStyle(0x12100c, 1);
    g.fillCircle(x + 0.3, y + 0.3, 1.7);
    g.fillStyle(0x050403, 1);
    g.fillCircle(x + 0.6, y + 0.7, 1);
  };
  bulletHole(left + 7, top + 7);
  bulletHole(left + size - 7, top + 7);
  bulletHole(left + 7, top + size - 7);
  bulletHole(left + size - 7, top + size - 7);
}
