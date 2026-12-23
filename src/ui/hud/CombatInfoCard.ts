// Окно текущих характеристик. Пока оно открыто, сцена держит бой на паузе.
import type Phaser from 'phaser';
import { t } from '@/locale';
import { fieldInk, fieldInkStroke, fieldPaper, paintFieldPlate, paintFieldRule } from '../militaryDialog';
import type { CombatInfoTabId, CombatInfoView } from '../combatInfoView';
import { makeCornerClose } from './hudControls';
import type { HudFrame } from './hudTypes';

type Tab = {
  id: CombatInfoTabId;
  face: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
};

export class CombatInfoCard {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly overlay: Phaser.GameObjects.Container;
  private readonly panel: Phaser.GameObjects.Rectangle;
  private readonly plate: Phaser.GameObjects.Graphics;
  private readonly close: Phaser.GameObjects.Container;
  private readonly title: Phaser.GameObjects.Text;
  private readonly rule: Phaser.GameObjects.Graphics;
  private tabs: Tab[] = [];
  private rows: Phaser.GameObjects.GameObject[] = [];
  private view?: CombatInfoView;
  private selected: CombatInfoTabId = 'tank';
  private open = false;
  private onToggle?: (open: boolean) => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly frame: HudFrame,
  ) {
    this.dim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.28).setInteractive();
    this.panel = scene.add.rectangle(0, 0, 560, 420, 0x000000, 0);
    this.panel.setInteractive();
    this.plate = scene.add.graphics();
    this.close = makeCornerClose(scene, () => this.setOpen(false));
    this.title = scene.add
      .text(0, 0, t().hud.infoTitle, {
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

  applyLanguage(view: CombatInfoView): void {
    this.view = view;
    this.title.setText(t().hud.infoTitle);
    if (this.open) {
      this.paint();
    }
  }

  setView(view: CombatInfoView): void {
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
    } else {
      this.selected = 'tank';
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
    this.destroyTabs();
    const view = this.view;
    const tabs = view?.tabs ?? [];
    const tab = tabs.find((item) => item.id === this.selected) ?? tabs[0];
    const lines = tab?.lines ?? [];
    const w = 560;
    const h = Math.max(280, 148 + lines.length * 26);
    this.panel.setSize(w, h);
    paintFieldPlate(this.plate, w, h, 0.88);
    this.title.setText(view?.title ?? t().hud.infoTitle);
    this.title.setY(-h / 2 + 34);
    this.close.setPosition(w / 2 - 40, -h / 2 + 38);
    this.rule.clear();
    paintFieldRule(this.rule, -h / 2 + 58, w / 2 - 28);

    const tabW = 160;
    const tabH = 32;
    const tabGap = 8;
    const tabsWidth = tabs.length * tabW + Math.max(0, tabs.length - 1) * tabGap;
    const firstX = -tabsWidth / 2 + tabW / 2;
    const tabY = -h / 2 + 86;
    tabs.forEach((item, index) => {
      this.tabs.push(this.makeTab(item.id, item.label, firstX + index * (tabW + tabGap), tabY, tabW, tabH));
    });
    for (const item of this.tabs) {
      this.paintTab(item, item.id === (tab?.id ?? this.selected));
    }

    let y = -h / 2 + 124;
    for (const line of lines) {
      const label = this.scene.add
        .text(-w / 2 + 40, y, line.label, { fontSize: '16px', color: fieldPaper })
        .setOrigin(0, 0.5)
        .setText(line.label);
      const value = this.scene.add
        .text(w / 2 - 36, y, line.value, { fontSize: '16px', color: fieldInk })
        .setOrigin(1, 0.5)
        .setText(line.value);
      this.overlay.add([label, value]);
      this.rows.push(label, value);
      y += 26;
    }
  }

  private makeTab(
    id: CombatInfoTabId,
    label: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ): Tab {
    const face = this.scene.add.graphics().setPosition(x, y);
    const hit = this.scene.add.rectangle(x, y, width, height, 0x000000, 0);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      if (this.selected === id) {
        return;
      }
      this.selected = id;
      this.paint();
    });
    const text = this.scene.add
      .text(x, y, label, { fontSize: '16px', color: fieldPaper })
      .setOrigin(0.5)
      .setText(label);
    this.overlay.add([face, hit, text]);
    return { id, face, hit, label: text };
  }

  private paintTab(tab: Tab, selected: boolean): void {
    const { width, height } = tab.hit;
    const g = tab.face;
    g.clear();
    const left = -width / 2;
    const top = -height / 2;
    g.fillStyle(selected ? 0x6e6240 : 0x3e4634, 1);
    g.fillRect(left, top, width, height);
    g.fillStyle(selected ? 0x3a4630 : 0x1e2618, 1);
    g.fillRect(left + 3, top + 3, width - 6, height - 6);
    if (selected) {
      g.fillStyle(0xc4a15a, 1);
      g.fillRect(left + 3, top + 3, 5, height - 6);
    }
    tab.label.setColor(selected ? fieldInk : fieldPaper);
  }

  private destroyTabs(): void {
    for (const tab of this.tabs) {
      tab.face.destroy();
      tab.hit.destroy();
      tab.label.destroy();
    }
    this.tabs = [];
  }
}
