// Окно выбора сложности. Само число не считает: строка живёт в списке сложностей.
// Первая партия закрывается только выбором. «Новая игра» поверх паузы или магазина очков ещё и крестиком.
// Иконка «i» у заголовка открывает базовую механику. Иконка на плашке открывает отличие этой ступени.
// Справка сложность не выбирает. Плашка начинает ступень сначала. «Продолжить» справа от плашки
// открывает её запись и молчит, пока записи нет.

import type Phaser from 'phaser';
import {
  difficultyBadge,
  difficultyOptions,
  LEGACY_DIFFICULTY_IDS,
  type SaveSlotId,
} from '@/difficulty';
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

const PANEL_W = 980;
const BAR_W = 680;
const BAR_H = 84;
const GAP = 12;
const TITLE_BAND = 132;
const BRIEF_W = 700;
const RESUME_W = 156;
const RESUME_GAP = 14;

type Option = ReturnType<typeof difficultyBadge>;

type Choice = {
  option: Option;
  face: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  hint: Phaser.GameObjects.Text;
  mark: Phaser.GameObjects.Container;
  resume: Phaser.GameObjects.Container;
  resumeFace: Phaser.GameObjects.Graphics;
  resumeHit: Phaser.GameObjects.Rectangle;
  resumeLabel: Phaser.GameObjects.Text;
};

export type DifficultyOpen = {
  canResume?: (id: SaveSlotId) => boolean;
  onResume?: (id: SaveSlotId) => void;
};

export class DifficultyPanel {
  private readonly container: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly plate: Phaser.GameObjects.Graphics;
  private readonly rule: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly headerInfo: Phaser.GameObjects.Container;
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
  private onPick?: (id: SaveSlotId) => void;
  private onCancel?: () => void;
  private canResume?: (id: SaveSlotId) => boolean;
  private onResume?: (id: SaveSlotId) => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly frame: { width: number; height: number },
  ) {
    this.dim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.55).setInteractive();
    this.plate = scene.add.graphics();
    this.rule = scene.add.graphics();
    this.title = scene.add
      .text(0, 0, t().difficulty.title, {
        fontSize: '40px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const nodes: Phaser.GameObjects.GameObject[] = [this.dim, this.plate, this.rule, this.title];
    const options: Option[] = [
      ...difficultyOptions,
      ...LEGACY_DIFFICULTY_IDS.map((id) => difficultyBadge(id)),
    ];
    this.choices = options.map((option) => this.makeChoice(scene, option, nodes));

    this.headerInfo = this.makeInfo(scene, 36, () => this.showBrief(t().difficulty.briefTitle, t().difficulty.brief));
    nodes.push(this.headerInfo);

    this.closeRoot = this.makeClose(scene, () => this.onCancel?.());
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
    this.placeChoices();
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

  // Крестик и Esc есть только когда под окном уже идёт партия, отчёт или магазин очков.
  canDismiss(): boolean {
    return this.onCancel !== undefined;
  }

  open(onPick: (id: SaveSlotId) => void, onCancel?: () => void, extra?: DifficultyOpen): void {
    this.onPick = onPick;
    this.onCancel = onCancel;
    this.canResume = extra?.canResume;
    this.onResume = extra?.onResume;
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
    this.canResume = undefined;
    this.onResume = undefined;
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
      const stats = price === null ? copy.sandboxHint(SANDBOX_LAST_WAVE) : copy.stats(health, damage, price, reward);
      choice.hint.setText(stats);
      choice.resumeLabel.setText(copy.resume);
    }
    this.placeChoices();
  }

  private briefKind: 'basics' | SaveSlotId | null = null;

  private makeChoice(
    scene: Phaser.Scene,
    option: Option,
    nodes: Phaser.GameObjects.GameObject[],
  ): Choice {
    const face = scene.add.graphics();
    paintOrderBar(face, BAR_W, BAR_H);
    const hit = scene.add.rectangle(0, 0, BAR_W, BAR_H, 0x000000, 0).setInteractive({ useHandCursor: true });
    const name = scene.add
      .text(0, 0, '', {
        fontSize: '22px',
        color: fieldInk,
      })
      .setOrigin(0.5);
    const hint = scene.add
      .text(0, 0, '', {
        fontSize: '16px',
        color: fieldPaper,
        align: 'center',
        wordWrap: { width: BAR_W - 120 },
      })
      .setOrigin(0.5);
    hit.on('pointerup', () => this.onPick?.(option.id));
    const mark = this.makeInfo(scene, 32, () => this.showDiff(option.id));
    const resumeFace = scene.add.graphics();
    paintOrderBar(resumeFace, RESUME_W, BAR_H);
    const resumeHit = scene.add.rectangle(0, 0, RESUME_W, BAR_H, 0x000000, 0);
    const resumeLabel = scene.add
      .text(0, 0, '', {
        fontSize: '16px',
        color: fieldInk,
        align: 'center',
        wordWrap: { width: RESUME_W - 16 },
      })
      .setOrigin(0.5);
    const resume = scene.add.container(0, 0, [resumeFace, resumeHit, resumeLabel]);
    resumeHit.on('pointerup', () => {
      if (this.canResume?.(option.id)) {
        this.onResume?.(option.id);
      }
    });
    nodes.push(face, hit, name, hint, mark, resume);
    return { option, face, hit, name, hint, mark, resume, resumeFace, resumeHit, resumeLabel };
  }

  // Старые «Легко» и «Тяжело» видны, только пока у них осталось сохранение.
  private visibleChoices(): Choice[] {
    return this.choices.filter((choice) => {
      if (!LEGACY_DIFFICULTY_IDS.includes(choice.option.id as 'easy' | 'hard')) {
        return true;
      }
      return this.canResume?.(choice.option.id) === true;
    });
  }

  private placeChoices(): void {
    const visible = this.visibleChoices();
    const room = this.frame.height - 24;
    let barH = BAR_H;
    let gap = GAP;
    let panelH = TITLE_BAND + visible.length * barH + Math.max(0, visible.length - 1) * gap + 28;
    if (panelH > room && visible.length > 0) {
      gap = 8;
      barH = Math.max(64, Math.floor((room - TITLE_BAND - 28 - gap * (visible.length - 1)) / visible.length));
      panelH = TITLE_BAND + visible.length * barH + Math.max(0, visible.length - 1) * gap + 28;
    }
    paintFieldPlate(this.plate, PANEL_W, panelH);
    this.rule.clear();
    paintFieldRule(this.rule, -panelH / 2 + 86, 220);
    this.title.setPosition(0, -panelH / 2 + 52);
    this.headerInfo.setPosition(-PANEL_W / 2 + 40, -panelH / 2 + 38);
    this.closeRoot.setPosition(PANEL_W / 2 - 40, -panelH / 2 + 38);

    const firstY = -panelH / 2 + TITLE_BAND + barH / 2;
    const shown = new Set(visible);
    for (const choice of this.choices) {
      const on = shown.has(choice);
      choice.face.setVisible(on);
      choice.hit.setVisible(on);
      choice.name.setVisible(on);
      choice.hint.setVisible(on);
      choice.mark.setVisible(on);
      choice.resume.setVisible(on);
      if (!on) {
        choice.hit.disableInteractive();
        choice.resumeHit.disableInteractive();
        continue;
      }
      choice.hit.setInteractive({ useHandCursor: true });
    }
    const rowW = BAR_W + RESUME_GAP + RESUME_W;
    const barX = -rowW / 2 + BAR_W / 2;
    const resumeX = barX + BAR_W / 2 + RESUME_GAP + RESUME_W / 2;
    visible.forEach((choice, index) => {
      const y = firstY + index * (barH + gap);
      choice.face.setPosition(barX, y);
      choice.hit.setPosition(barX, y).setSize(BAR_W, barH);
      choice.name.setPosition(barX, y - 16);
      choice.hint.setPosition(barX, y + 16);
      choice.mark.setPosition(barX + BAR_W / 2 - 28, y);
      choice.resume.setPosition(resumeX, y);
      paintOrderBar(choice.resumeFace, RESUME_W, barH);
      choice.resumeHit.setSize(RESUME_W, barH);
      const ready = this.canResume?.(choice.option.id) === true && this.onResume !== undefined;
      choice.resume.setAlpha(ready ? 1 : 0.35);
      if (ready) {
        choice.resumeHit.setInteractive({ useHandCursor: true });
      } else {
        choice.resumeHit.disableInteractive();
      }
    });
  }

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

  private showDiff(id: SaveSlotId): void {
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

  private showBrief(title: string, body: string, kind: 'basics' | SaveSlotId = 'basics'): void {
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
