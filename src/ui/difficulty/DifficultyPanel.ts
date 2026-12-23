// Окно выбора сложности. Само число не считает: строка живёт в списке сложностей.
// Первая партия закрывается только выбором. «Новая игра» поверх паузы или магазина очков ещё и крестиком.
// Иконка «i» у заголовка открывает базовую механику. Иконка на плашке открывает отличие этой ступени.
// Справка сложность не выбирает.

import type Phaser from 'phaser';
import { difficultyOptions, type DifficultyId } from '@/difficulty';
import { t } from '@/locale';
import { SANDBOX_LAST_WAVE } from '@/systems/waves/planWave';
import { difficultyDiffView } from '../difficultyDiff';
import {
  helpCardHeight,
  helpParagraphs,
  helpParagraphsHeight,
  makeHelpParagraph,
  placeHelpParagraphs,
} from '../helpCard';
import { fieldInk, fieldInkStroke, fieldPaper, paintFieldPlate, paintFieldRule, paintOrderBar } from '../militaryDialog';

const PANEL_W = 760;
const BAR_W = 680;
const BAR_H = 84;
const GAP = 12;
const TITLE_BAND = 132;
const BRIEF_W = 700;

type Choice = {
  option: (typeof difficultyOptions)[number];
  name: Phaser.GameObjects.Text;
  hint: Phaser.GameObjects.Text;
};

export class DifficultyPanel {
  private readonly container: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly closeRoot: Phaser.GameObjects.Container;
  private closeHit!: Phaser.GameObjects.Rectangle;
  private readonly brief: Phaser.GameObjects.Container;
  private readonly briefDim: Phaser.GameObjects.Rectangle;
  private readonly briefPlate: Phaser.GameObjects.Graphics;
  private readonly briefRule: Phaser.GameObjects.Graphics;
  private readonly briefTitle: Phaser.GameObjects.Text;
  private briefBodies: Phaser.GameObjects.Text[] = [];
  private readonly briefClose: Phaser.GameObjects.Container;
  private briefCloseHit!: Phaser.GameObjects.Rectangle;
  private readonly choices: Choice[];
  private onPick?: (id: DifficultyId) => void;
  private onCancel?: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly frame: { width: number; height: number },
  ) {
    const stack = difficultyOptions.length * BAR_H + Math.max(0, difficultyOptions.length - 1) * GAP;
    const panelH = TITLE_BAND + stack + 28;
    const firstY = -panelH / 2 + TITLE_BAND + BAR_H / 2;

    this.dim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.55).setInteractive();
    const plate = scene.add.graphics();
    paintFieldPlate(plate, PANEL_W, panelH);
    const rule = scene.add.graphics();
    paintFieldRule(rule, -panelH / 2 + 86, 220);
    this.title = scene.add
      .text(0, -panelH / 2 + 52, t().difficulty.title, {
        fontSize: '40px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const nodes: Phaser.GameObjects.GameObject[] = [this.dim, plate, rule, this.title];
    this.choices = difficultyOptions.map((row, index) => {
      const y = firstY + index * (BAR_H + GAP);
      const face = scene.add.graphics().setPosition(0, y);
      paintOrderBar(face, BAR_W, BAR_H);
      const hit = scene.add.rectangle(0, y, BAR_W, BAR_H, 0x000000, 0).setInteractive({ useHandCursor: true });
      const name = scene.add
        .text(0, y - 16, '', {
          fontSize: '22px',
          color: fieldInk,
        })
        .setOrigin(0.5);
      const hint = scene.add
        .text(0, y + 16, '', {
          fontSize: '16px',
          color: fieldPaper,
          align: 'center',
          wordWrap: { width: BAR_W - 120 },
        })
        .setOrigin(0.5);
      hit.on('pointerup', () => this.onPick?.(row.id));
      nodes.push(face, hit, name, hint);
      return { option: row, name, hint };
    });

    const info = this.makeInfo(scene, 36, () => this.showBrief(t().difficulty.briefTitle, t().difficulty.brief));
    info.setPosition(-PANEL_W / 2 + 40, -panelH / 2 + 38);
    nodes.push(info);
    this.choices.forEach((choice, index) => {
      const y = firstY + index * (BAR_H + GAP);
      const mark = this.makeInfo(scene, 32, () => this.showDiff(choice.option.id));
      mark.setPosition(BAR_W / 2 - 28, y);
      nodes.push(mark);
    });

    this.closeRoot = this.makeClose(scene, () => this.onCancel?.());
    this.closeRoot.setPosition(PANEL_W / 2 - 40, -panelH / 2 + 38);
    this.closeRoot.setVisible(false);
    this.closeHit = this.closeRoot.list[0] as Phaser.GameObjects.Rectangle;
    nodes.push(this.closeRoot);

    const brief = this.makeBrief(scene);
    this.brief = brief.root;
    this.briefDim = brief.dim;
    this.briefPlate = brief.plate;
    this.briefRule = brief.rule;
    this.briefTitle = brief.title;
    this.briefClose = brief.close;
    this.briefCloseHit = brief.closeHit;
    nodes.push(this.brief);
    this.fitBrief();

    this.container = scene.add
      .container(frame.width / 2, frame.height / 2, nodes)
      .setDepth(96)
      .setVisible(false);
    this.applyLanguage();
  }

  layout(): void {
    this.container.setPosition(this.frame.width / 2, this.frame.height / 2);
    this.dim.setSize(this.frame.width, this.frame.height);
    this.briefDim.setSize(this.frame.width, this.frame.height);
  }

  isOpen(): boolean {
    return this.container.visible;
  }

  // Крестик и Esc есть только когда под окном уже идёт партия или магазин очков.
  canDismiss(): boolean {
    return this.onCancel !== undefined;
  }

  open(onPick: (id: DifficultyId) => void, onCancel?: () => void): void {
    this.onPick = onPick;
    this.onCancel = onCancel;
    this.closeRoot.setVisible(onCancel !== undefined);
    if (onCancel) {
      this.closeHit.setInteractive({ useHandCursor: true });
    } else {
      this.closeHit.disableInteractive();
    }
    this.hideBrief();
    this.applyLanguage();
    this.container.setVisible(true);
  }

  hide(): void {
    this.onPick = undefined;
    this.onCancel = undefined;
    this.closeHit.disableInteractive();
    this.closeRoot.setVisible(false);
    this.hideBrief();
    this.container.setVisible(false);
  }

  // Esc сначала снимает справку. Само окно сложности закрывается только если назад уже есть куда.
  back(): void {
    if (this.brief.visible) {
      this.hideBrief();
      return;
    }
    if (this.canDismiss()) {
      this.hide();
    }
  }

  applyLanguage(): void {
    const copy = t().difficulty;
    this.title.setText(copy.title);
    if (this.brief.visible) {
      this.refreshBrief();
    }
    for (const choice of this.choices) {
      const { id, health, damage, price, reward } = choice.option;
      choice.name.setText(copy.options[id]);
      choice.hint.setText(price === null ? copy.sandboxHint(SANDBOX_LAST_WAVE) : copy.stats(health, damage, price, reward));
    }
  }

  private briefKind: 'basics' | DifficultyId | null = null;

  private makeInfo(scene: Phaser.Scene, size: number, open: () => void): Phaser.GameObjects.Container {
    const hit = scene.add.rectangle(0, 0, size, size, 0x000000, 0.001).setInteractive({ useHandCursor: true });
    const face = scene.add.graphics();
    face.fillStyle(0xc4a15a, 1);
    face.fillCircle(0, 0, size / 2 - 2);
    face.fillStyle(0x1a1814, 1);
    face.fillCircle(0, 0, size / 2 - 5);
    const mark = scene.add
      .text(0, -1, 'i', {
        fontSize: size > 32 ? '18px' : '16px',
        color: '#f0d56a',
      })
      .setOrigin(0.5);
    hit.on('pointerup', open);
    return scene.add.container(0, 0, [hit, face, mark]);
  }

  private showDiff(id: DifficultyId): void {
    const view = difficultyDiffView(id);
    this.showBrief(view.title, view.body, id);
  }

  private refreshBrief(): void {
    if (this.briefKind === 'basics' || this.briefKind === null) {
      this.showBrief(t().difficulty.briefTitle, t().difficulty.brief);
      return;
    }
    this.showDiff(this.briefKind);
  }

  private makeBrief(scene: Phaser.Scene): {
    root: Phaser.GameObjects.Container;
    dim: Phaser.GameObjects.Rectangle;
    plate: Phaser.GameObjects.Graphics;
    rule: Phaser.GameObjects.Graphics;
    title: Phaser.GameObjects.Text;
    close: Phaser.GameObjects.Container;
    closeHit: Phaser.GameObjects.Rectangle;
  } {
    const dim = scene.add
      .rectangle(0, 0, this.frame.width, this.frame.height, 0x000000, 0.45)
      .setInteractive();
    dim.on('pointerup', () => this.hideBrief());
    const plate = scene.add.graphics();
    const rule = scene.add.graphics();
    const title = scene.add
      .text(0, 0, t().difficulty.briefTitle, {
        fontSize: '32px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    const close = this.makeClose(scene, () => this.hideBrief());
    const closeHit = close.list[0] as Phaser.GameObjects.Rectangle;
    const root = scene.add.container(0, 0, [dim, plate, rule, title, close]).setVisible(false);
    return { root, dim, plate, rule, title, close, closeHit };
  }

  private showBrief(title: string, body: string, kind: 'basics' | DifficultyId = 'basics'): void {
    this.briefKind = kind;
    this.briefTitle.setText(title);
    this.fillBrief(body);
    this.brief.setVisible(true);
    this.briefCloseHit.setInteractive({ useHandCursor: true });
  }

  private fillBrief(body: string): void {
    for (const paragraph of this.briefBodies) {
      paragraph.destroy();
    }
    this.briefBodies = helpParagraphs(body).map((part) => makeHelpParagraph(this.scene, part, BRIEF_W - 72));
    this.brief.add(this.briefBodies);
    this.fitBrief();
  }

  // Карточка растёт под абзацы и остаётся внутри поля.
  private fitBrief(): void {
    const h = helpCardHeight(helpParagraphsHeight(this.briefBodies), this.frame.height);
    paintFieldPlate(this.briefPlate, BRIEF_W, h);
    this.briefRule.clear();
    paintFieldRule(this.briefRule, -h / 2 + 78, 180);
    this.briefTitle.setPosition(0, -h / 2 + 46);
    placeHelpParagraphs(this.briefBodies, -h / 2 + 108, BRIEF_W);
    this.briefClose.setPosition(BRIEF_W / 2 - 36, -h / 2 + 36);
  }

  private hideBrief(): void {
    this.briefKind = null;
    this.briefCloseHit.disableInteractive();
    this.brief.setVisible(false);
  }

  private makeClose(scene: Phaser.Scene, onClose: () => void): Phaser.GameObjects.Container {
    const hit = scene.add.rectangle(0, 0, 48, 48, 0x000000, 0.001);
    const mark = scene.add
      .text(0, -1, '×', {
        fontSize: '32px',
        color: fieldInk,
      })
      .setOrigin(0.5);
    hit.on('pointerup', onClose);
    return scene.add.container(0, 0, [hit, mark]);
  }
}
