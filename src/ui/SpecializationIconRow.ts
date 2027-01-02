// Ряд знаков сборки с рангом. Подписи нет: имя открывается в карточке.
import type Phaser from 'phaser';
import {
  ensureSpecializationIcons,
  specializationIconKey,
  specializationIconSize,
} from '@/gfx/specializationIcons';
import type { SpecializationId, SpecializationRank } from '@/specializations/specializationIds';
import { nearest } from './hud/hudControls';

export type SpecializationIconSlot = {
  id: SpecializationId;
  rank: SpecializationRank;
};

type SlotNodes = {
  hit: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  rank: Phaser.GameObjects.Text;
};

const GAP = 6;

export class SpecializationIconRow {
  private readonly slots: SlotNodes[];
  private shown: SpecializationIconSlot[] = [];

  constructor(
    scene: Phaser.Scene,
    private origin: { x: number; y: number },
    private readonly onOpen: () => void,
    depth: number,
    parent?: Phaser.GameObjects.Container,
  ) {
    ensureSpecializationIcons(scene);
    this.slots = [0, 1].map(() => {
      const hit = scene.add
        .rectangle(0, 0, specializationIconSize, specializationIconSize, 0x000000, 0)
        .setDepth(depth)
        .setVisible(false);
      const icon = scene.add
        .image(0, 0, specializationIconKey('he'))
        .setDisplaySize(specializationIconSize, specializationIconSize)
        .setDepth(depth)
        .setVisible(false);
      const rank = scene.add
        .text(0, 0, '', {
          fontSize: '12px',
          color: '#f3d56a',
          stroke: '#2a0a08',
          strokeThickness: 3,
        })
        .setOrigin(1, 1)
        .setDepth(depth + 1)
        .setVisible(false);
      hit.on('pointerup', () => this.onOpen());
      parent?.add([hit, icon, rank]);
      return { hit, icon, rank };
    });
  }

  setSlots(slots: readonly SpecializationIconSlot[]): void {
    this.shown = slots.slice(0, 2);
    this.slots.forEach((nodes, index) => {
      const slot = this.shown[index];
      const visible = slot !== undefined;
      nodes.hit.setVisible(visible);
      nodes.icon.setVisible(visible);
      nodes.rank.setVisible(visible);
      if (!slot) {
        nodes.hit.disableInteractive();
        return;
      }
      nearest(nodes.icon.scene, specializationIconKey(slot.id));
      nodes.icon.setTexture(specializationIconKey(slot.id));
      nodes.rank.setText(String(slot.rank));
      nodes.hit.setInteractive({ useHandCursor: true });
    });
    this.layout(this.origin.x, this.origin.y);
  }

  layout(x: number, y: number): void {
    this.origin.x = x;
    this.origin.y = y;
    this.slots.forEach((nodes, index) => {
      const left = x + index * (specializationIconSize + GAP);
      const cx = left + specializationIconSize / 2;
      const cy = y + specializationIconSize / 2;
      nodes.hit.setPosition(cx, cy);
      nodes.icon.setPosition(cx, cy);
      nodes.rank.setPosition(left + specializationIconSize - 1, y + specializationIconSize - 1);
    });
  }

  covers(pointer: Phaser.Input.Pointer): boolean {
    return this.slots.some((nodes) => nodes.hit.visible && nodes.hit.getBounds().contains(pointer.worldX, pointer.worldY));
  }

  get visible(): boolean {
    return this.shown.length > 0;
  }
}
