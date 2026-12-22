// Окно выбора специализации после босса. Карточки уже посчитаны, отказ закрывает окно без слота.
import type Phaser from 'phaser';
import { specializationIconKey, specializationIconSize } from '@/gfx/specializationIcons';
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
// Кнопка отказа стоит под карточками: низ карточки около 194, низ плашки 280.
const DECLINE_Y = 230;
const DECLINE_W = 280;
const DECLINE_H = 52;
// Первая характеристика ниже ранга: иначе «ранг 2 → 3» ложится на строку чисел.
const LINE_TOP = -64;
const LINE_GAP = 28;

type CardNodes = {
  face: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  rank: Phaser.GameObjects.Text;
  labels: Phaser.GameObjects.Text[];
  now: Phaser.GameObjects.Text[];
  next: Phaser.GameObjects.Text[];
};

export class SpecializationChoicePanel {
  private readonly container: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly cards: CardNodes[];
  private readonly declineFace: Phaser.GameObjects.Graphics;
  private readonly declineHit: Phaser.GameObjects.Rectangle;
  private readonly declineLabel: Phaser.GameObjects.Text;
  private onPick?: (id: SpecializationId) => void;
  private onDecline?: () => void;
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
      const icon = scene.add
        .image(0, 0, specializationIconKey('he'))
        .setDisplaySize(specializationIconSize, specializationIconSize);
      const name = scene.add
        .text(0, 0, '', {
          fontSize: '20px',
          color: fieldInk,
          align: 'center',
          wordWrap: { width: CARD_W - 72 },
        })
        .setOrigin(0.5);
      const rank = scene.add
        .text(0, 0, '', {
          fontSize: '16px',
          color: fieldPaper,
        })
        .setOrigin(0.5);
      const labels = Array.from({ length: 6 }, () => scene.add
        .text(0, 0, '', {
          fontSize: '14px',
          color: fieldPaper,
        })
        .setOrigin(0, 0.5));
      const now = Array.from({ length: 6 }, () => scene.add
        .text(0, 0, '', {
          fontSize: '14px',
          color: fieldInk,
        })
        .setOrigin(1, 0.5));
      const next = Array.from({ length: 6 }, () => scene.add
        .text(0, 0, '', {
          fontSize: '14px',
          color: fieldInk,
        })
        .setOrigin(0, 0.5));
      hit.on('pointerup', () => {
        const card = this.view?.cards[index];
        if (card) {
          this.onPick?.(card.id);
        }
      });
      nodes.push(face, hit, icon, name, rank, ...labels, ...now, ...next);
      return { face, hit, icon, name, rank, labels, now, next };
    });

    this.declineFace = scene.add.graphics().setPosition(0, DECLINE_Y);
    paintOrderBar(this.declineFace, DECLINE_W, DECLINE_H);
    this.declineHit = scene.add.rectangle(0, DECLINE_Y, DECLINE_W, DECLINE_H, 0x000000, 0);
    this.declineHit.setInteractive({ useHandCursor: true });
    this.declineHit.on('pointerup', () => this.onDecline?.());
    this.declineLabel = scene.add
      .text(0, DECLINE_Y, '', {
        fontSize: '18px',
        color: fieldInk,
      })
      .setOrigin(0.5);
    nodes.push(this.declineFace, this.declineHit, this.declineLabel);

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

  open(
    view: SpecializationChoiceView,
    onPick: (id: SpecializationId) => void,
    onDecline: () => void,
  ): void {
    this.view = view;
    this.onPick = onPick;
    this.onDecline = onDecline;
    this.paint();
    this.container.setVisible(true);
  }

  hide(): void {
    this.onPick = undefined;
    this.onDecline = undefined;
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
    this.declineLabel.setText(view.decline);
    const count = view.cards.length;
    const span = count * CARD_W + Math.max(0, count - 1) * CARD_GAP;
    const firstX = -span / 2 + CARD_W / 2;
    this.cards.forEach((nodes, index) => {
      const card = view.cards[index];
      const visible = card !== undefined;
      const x = firstX + index * (CARD_W + CARD_GAP);
      nodes.face.setPosition(x, CARD_Y).setVisible(visible);
      nodes.hit.setPosition(x, CARD_Y).setVisible(visible);
      nodes.icon.setPosition(x - 118, CARD_Y - 132).setVisible(visible);
      nodes.name.setPosition(x + 16, CARD_Y - 132).setVisible(visible);
      nodes.rank.setPosition(x, CARD_Y - 100).setVisible(visible);
      if (visible && card) {
        nodes.hit.setInteractive({ useHandCursor: true });
        nodes.icon.setTexture(specializationIconKey(card.id));
        nodes.name.setText(card.name);
        nodes.rank.setText(card.rank);
      } else {
        nodes.hit.disableInteractive();
      }
      const upgrade = Boolean(card?.lines[0]?.next);
      nodes.labels.forEach((label, lineIndex) => {
        const line = card?.lines[lineIndex];
        const y = CARD_Y + LINE_TOP + lineIndex * LINE_GAP;
        const shown = visible && Boolean(line);
        label.setPosition(x - CARD_W / 2 + 18, y).setVisible(shown).setText(line?.label ?? '');
        nodes.now[lineIndex]!
          .setPosition(upgrade ? x + 28 : x + CARD_W / 2 - 18, y)
          .setVisible(shown)
          .setText(line?.now ?? '');
        nodes.next[lineIndex]!
          .setPosition(x + 48, y)
          .setVisible(shown && Boolean(line?.next))
          .setText(line?.next ? `→ ${line.next}` : '');
      });
    });
  }
}
