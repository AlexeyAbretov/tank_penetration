// Одна плашка витрины меняет предложение при переходе между вкладками.
import type Phaser from 'phaser';
import { fieldInk, fieldMuted, fieldPaper } from '../militaryDialog';

export type ShopCardView = {
  title: string;
  info: string;
  cost: string;
  // false — клик не покупает: уровень максимальный, вещь уже взята или сначала нужна установка.
  open: boolean;
  canBuy: boolean;
  // Галочка вместо слов «куплено» и «установлена».
  owned?: boolean;
  buy: () => void;
};

// Вместо метки перед числом витрина рисует знак своей валюты.
export const costPrefix = '¤ ';

const BRASS = 0xc4a15a;
const PRICE_MUTED = 0x7d7868;

export class ShopCard {
  private readonly card: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly info: Phaser.GameObjects.Text;
  private readonly cost: Phaser.GameObjects.Text;
  private readonly currency: Phaser.GameObjects.Image;
  private readonly mark: Phaser.GameObjects.Graphics;
  private view?: ShopCardView;

  constructor(
    container: Phaser.GameObjects.Container,
    before: Phaser.GameObjects.GameObject,
    currencyKey: string,
    private readonly aspect: number,
    blocked: () => boolean,
  ) {
    const { scene } = container;
    this.card = scene.add.rectangle(0, 0, 1, 1, 0x343e2a).setStrokeStyle(2, 0x6e6848);
    this.title = scene.add.text(0, 0, '', {
      fontSize: '18px', color: fieldInk, align: 'center',
    }).setOrigin(0.5, 0);
    this.info = scene.add.text(0, 0, '', {
      fontSize: '16px', color: fieldPaper, align: 'center',
    }).setOrigin(0.5);
    this.cost = scene.add.text(0, 0, '', {
      fontSize: '18px', color: fieldInk, align: 'center',
    });
    this.currency = scene.add.image(0, 0, currencyKey).setOrigin(0, 0.5);
    this.mark = scene.add.graphics();
    paintOwnedMark(this.mark);
    this.card.on('pointerup', () => {
      if (this.view?.open && !blocked()) {
        this.view.buy();
      }
    });
    // Нижние кнопки окна остаются поверх карточек.
    const at = container.getIndex(before);
    const nodes = [this.card, this.title, this.info, this.currency, this.cost, this.mark];
    nodes.forEach((node, index) => container.addAt(node, at + index));
  }

  hide(): void {
    this.view = undefined;
    this.card.disableInteractive().setVisible(false);
    this.title.setVisible(false);
    this.info.setVisible(false);
    this.cost.setVisible(false);
    this.currency.setVisible(false);
    this.mark.setVisible(false);
  }

  show(view: ShopCardView, x: number, y: number, width: number, height: number): void {
    this.view = view;
    this.card.setPosition(x, y).setSize(width, height).setVisible(true);
    this.card.setInteractive({ useHandCursor: true });
    if (this.card.input) {
      this.card.input.cursor = view.open ? 'pointer' : 'default';
    }
    this.title.setPosition(x, y - height / 2 + 12).setWordWrapWidth(width - 16).setText(view.title).setVisible(true);
    this.info.setPosition(x, y + 4).setWordWrapWidth(width - 16).setText(view.info).setVisible(true);
    this.mark.setPosition(x - width / 2 + 28, y + height / 2 - 26).setVisible(view.owned === true);
    this.card.setFillStyle(!view.open ? 0x2c3224 : view.canBuy ? 0x3a4630 : 0x242a1c);
    this.cost.setColor(view.open && !view.canBuy ? fieldMuted : fieldInk);
    this.layoutPrice(view);
  }

  // У купленной вещи остаётся только галочка, у максимального уровня — текст без знака.
  private layoutPrice(view: ShopCardView): void {
    const priced = view.cost.startsWith(costPrefix);
    this.cost.setText(priced ? view.cost.slice(costPrefix.length) : view.cost);
    this.cost.setVisible(!view.owned);
    this.currency.setVisible(priced && !view.owned);
    const bottom = this.card.y + this.card.height / 2 - 10;
    const mid = this.card.x;
    if (!priced || view.owned) {
      this.cost.setOrigin(0.5, 1).setPosition(mid, bottom);
      return;
    }
    const height = this.cost.height;
    this.currency.setDisplaySize(height * this.aspect, height);
    const gap = 4;
    const left = mid - (this.currency.displayWidth + gap + this.cost.width) / 2;
    const y = bottom - height / 2;
    this.currency.setPosition(left, y);
    this.cost.setOrigin(0, 0.5).setPosition(left + this.currency.displayWidth + gap, y);
    if (view.open && !view.canBuy) {
      this.currency.setTint(PRICE_MUTED);
    } else {
      this.currency.clearTint();
    }
  }
}

function paintOwnedMark(g: Phaser.GameObjects.Graphics): void {
  g.clear();
  g.fillStyle(0x1a2214, 1);
  g.fillCircle(0, 0, 14);
  g.lineStyle(2, BRASS, 1);
  g.strokeCircle(0, 0, 14);
  g.lineStyle(3, BRASS, 1);
  g.beginPath();
  g.moveTo(-7, 1);
  g.lineTo(-2, 6);
  g.lineTo(8, -6);
  g.strokePath();
}
