// Карточка сборки поверх поля. Пока она открыта, сцена держит бой на паузе.
import type Phaser from 'phaser';
import { specializationIconKey, specializationIconSize } from '@/gfx/specializationIcons';
import { t } from '@/locale';
import { fieldInk, fieldInkStroke, fieldPaper, paintFieldPlate, paintFieldRule } from '../militaryDialog';
import type { SpecializationBuildView } from '../specializationBuildView';
import { makeCornerClose } from './hudControls';
import type { HudFrame } from './hudTypes';

export class SpecializationCard {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly overlay: Phaser.GameObjects.Container;
  private readonly panel: Phaser.GameObjects.Rectangle;
  private readonly plate: Phaser.GameObjects.Graphics;
  private readonly close: Phaser.GameObjects.Container;
  private readonly title: Phaser.GameObjects.Text;
  private readonly rule: Phaser.GameObjects.Graphics;
  private rows: Phaser.GameObjects.GameObject[] = [];
  private view?: SpecializationBuildView;
  private open = false;
  private onToggle?: (open: boolean) => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly frame: HudFrame,
  ) {
    this.dim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.28).setInteractive();
    this.panel = scene.add.rectangle(0, 0, 560, 320, 0x000000, 0);
    this.panel.setInteractive();
    this.plate = scene.add.graphics();
    this.close = makeCornerClose(scene, () => this.setOpen(false));
    this.title = scene.add
      .text(0, 0, t().hud.build, {
        fontSize: '32px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.rule = scene.add.graphics();
    this.overlay = scene.add
      .container(frame.width / 2, frame.height / 2, [
        this.dim,
        this.plate,
        this.panel,
        this.title,
        this.rule,
        this.close,
      ])
      .setDepth(82)
      .setVisible(false);
    this.dim.on('pointerup', () => this.setOpen(false));
  }

  onChange(request: (open: boolean) => void): void {
    this.onToggle = request;
  }

  isOpen(): boolean {
    return this.open;
  }

  layout(): void {
    const { width, height } = this.frame;
    this.dim.setSize(width, height);
    this.overlay.setPosition(width / 2, height / 2);
  }

  applyLanguage(view: SpecializationBuildView): void {
    this.view = view;
    this.title.setText(t().hud.build);
    if (this.open) {
      this.paint();
    }
  }

  setView(view: SpecializationBuildView): void {
    this.view = view;
    if (this.open) {
      this.paint();
    }
  }

  setOpen(open: boolean): void {
    if (this.open === open) {
      if (open) {
        this.paint();
      }
      return;
    }
    this.open = open;
    if (open) {
      this.paint();
    }
    this.overlay.setVisible(open);
    this.onToggle?.(open);
  }

  coversPointer(_pointer: Phaser.Input.Pointer): boolean {
    return this.overlay.visible;
  }

  private paint(): void {
    for (const row of this.rows) {
      row.destroy();
    }
    this.rows = [];
    const view = this.view;
    const slots = view?.slots ?? [];
    const w = 560;
    const slotH = 28 + slots.reduce((sum, slot) => sum + 36 + slot.lines.length * 22 + 28, 0);
    const h = Math.max(180, 72 + slotH);
    this.panel.setSize(w, h);
    paintFieldPlate(this.plate, w, h, 0.88);
    this.title.setText(view?.title ?? t().hud.build);
    this.title.setY(-h / 2 + 34);
    this.close.setPosition(w / 2 - 40, -h / 2 + 38);
    this.rule.clear();
    paintFieldRule(this.rule, -h / 2 + 58, w / 2 - 28);

    let y = -h / 2 + 78;
    for (const slot of slots) {
      const icon = this.scene.add
        .image(-w / 2 + 44, y, specializationIconKey(slot.id))
        .setDisplaySize(specializationIconSize, specializationIconSize);
      const name = this.scene.add
        .text(-w / 2 + 68, y, slot.name, {
          fontSize: '20px',
          color: fieldInk,
          stroke: fieldInkStroke,
          strokeThickness: 3,
        })
        .setOrigin(0, 0.5)
        .setText(slot.name);
      const rank = this.scene.add
        .text(w / 2 - 36, y, slot.rank, {
          fontSize: '16px',
          color: fieldPaper,
        })
        .setOrigin(1, 0.5)
        .setText(slot.rank);
      this.overlay.add([icon, name, rank]);
      this.rows.push(icon, name, rank);
      y += 28;
      for (const line of slot.lines) {
        const label = this.scene.add
          .text(-w / 2 + 40, y, line.label, { fontSize: '16px', color: fieldPaper })
          .setOrigin(0, 0.5)
          .setText(line.label);
        const value = this.scene.add
          .text(w / 2 - 36, y, line.now, { fontSize: '16px', color: fieldInk })
          .setOrigin(1, 0.5)
          .setText(line.now);
        this.overlay.add([label, value]);
        this.rows.push(label, value);
        y += 22;
      }
      const now = this.scene.add
        .text(-w / 2 + 40, y, slot.now, { fontSize: '15px', color: fieldInk })
        .setOrigin(0, 0.5)
        .setText(slot.now);
      this.overlay.add(now);
      this.rows.push(now);
      y += 32;
    }
  }
}
