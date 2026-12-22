// Окно выбора специализации после босса. Карточки уже посчитаны, отказ недоступен.
import type Phaser from 'phaser';
import type { SpecializationId } from '@/specializations/specializationIds';
import {
  fieldInk,
  fieldInkStroke,
  fieldPaper,
  paintFieldPlate,
  paintFieldRule,
  paintOrderBar,
} from './militaryDialog';
import type { SpecializationChoiceView } from './specializationChoiceView';

const PANEL_W = 1080;
const PANEL_H = 560;
const CARD_W = 320;
const CARD_H = 340;
const CARD_GAP = 24;
const TITLE_Y = -236;
const RULE_Y = -200;
const CARD_Y = 24;
// Первая характеристика ниже ранга: иначе «ранг 2 → 3» ложится на строку чисел.
const LINE_TOP = -64;
const LINE_GAP = 28;

type CardNodes = {
  face: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  rank: Phaser.GameObjects.Text;
  lines: Phaser.GameObjects.Text[];
};

export class SpecializationChoicePanel {
  private readonly container: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly cards: CardNodes[];
  private onPick?: (id: SpecializationId) => void;
  private view?: SpecializationChoiceView;

  constructor(
    scene: Phaser.Scene,
    private readonly frame: { width: number; height: number },
  ) {
    this.dim = scene.add.rectangle(0, 0, frame.width, frame.height, 0x000000, 0.62).setInteractive();
    const plate = scene.add.graphics();
    paintFieldPlate(plate, PANEL_W, PANEL_H);
    const rule = scene.add.graphics();
    paintFieldRule(rule, RULE_Y, 220);
    this.title = scene.add
      .text(0, TITLE_Y, '', {
        fontSize: '40px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const nodes: Phaser.GameObjects.GameObject[] = [this.dim, plate, rule, this.title];
    this.cards = [0, 1, 2].map((index) => {
      const face = scene.add.graphics();
      paintOrderBar(face, CARD_W, CARD_H);
      const hit = scene.add.rectangle(0, 0, CARD_W, CARD_H, 0x000000, 0);
      const name = scene.add
        .text(0, 0, '', {
          fontSize: '22px',
          color: fieldInk,
          align: 'center',
          wordWrap: { width: CARD_W - 36 },
        })
        .setOrigin(0.5);
      const rank = scene.add
        .text(0, 0, '', {
          fontSize: '16px',
          color: fieldPaper,
        })
        .setOrigin(0.5);
      const lines = Array.from({ length: 6 }, () => scene.add
        .text(0, 0, '', {
          fontSize: '15px',
          color: fieldPaper,
          align: 'center',
          wordWrap: { width: CARD_W - 40 },
        })
        .setOrigin(0.5));
      hit.on('pointerup', () => {
        const card = this.view?.cards[index];
        if (card) {
          this.onPick?.(card.id);
        }
      });
      nodes.push(face, hit, name, rank, ...lines);
      return { face, hit, name, rank, lines };
    });

    this.container = scene.add
      .container(frame.width / 2, frame.height / 2, nodes)
      .setDepth(72)
      .setVisible(false);
  }

  layout(): void {
    this.container.setPosition(this.frame.width / 2, this.frame.height / 2);
    this.dim.setSize(this.frame.width, this.frame.height);
  }

  isOpen(): boolean {
    return this.container.visible;
  }

  open(view: SpecializationChoiceView, onPick: (id: SpecializationId) => void): void {
    this.view = view;
    this.onPick = onPick;
    this.paint();
    this.container.setVisible(true);
  }

  hide(): void {
    this.onPick = undefined;
    this.view = undefined;
    this.container.setVisible(false);
  }

  applyLanguage(view: SpecializationChoiceView): void {
    if (!this.container.visible) {
      return;
    }
    this.view = view;
    this.paint();
  }

  private paint(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    this.title.setText(view.title);
    const count = view.cards.length;
    const span = count * CARD_W + Math.max(0, count - 1) * CARD_GAP;
    const firstX = -span / 2 + CARD_W / 2;
    this.cards.forEach((nodes, index) => {
      const card = view.cards[index];
      const visible = card !== undefined;
      const x = firstX + index * (CARD_W + CARD_GAP);
      nodes.face.setPosition(x, CARD_Y).setVisible(visible);
      nodes.hit.setPosition(x, CARD_Y).setVisible(visible);
      nodes.name.setPosition(x, CARD_Y - 132).setVisible(visible);
      nodes.rank.setPosition(x, CARD_Y - 100).setVisible(visible);
      if (visible) {
        nodes.hit.setInteractive({ useHandCursor: true });
        nodes.name.setText(card.name);
        nodes.rank.setText(card.rank);
      } else {
        nodes.hit.disableInteractive();
      }
      nodes.lines.forEach((line, lineIndex) => {
        const text = card?.lines[lineIndex];
        line.setPosition(x, CARD_Y + LINE_TOP + lineIndex * LINE_GAP);
        line.setVisible(visible && Boolean(text));
        line.setText(text ?? '');
      });
    });
  }
}
