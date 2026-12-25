// Магазин между волнами: слева закладки, справа карточки выбранной.
// Высота карточки не сжимается. Больше четырёх встают в два узких столбца, скролла нет.
// Покупки делегируются ShopController через ShopDelegate.

import type Phaser from 'phaser';
import { coinMarkKey } from '@/gfx/coinMark';
import { shownAmount } from '@/gfx/damageFloat';
import { specializationIconSize } from '@/gfx/specializationIcons';
import { t } from '@/locale';
import type { SpecializationIconSlot } from '../specializationIconRow';
import { SpecializationIconRow } from '../specializationIconRow';
import {
  fieldInk,
  fieldInkStroke,
  fieldPaper,
  paintFieldPlate,
  paintFieldRule,
  paintOrderBar,
} from '../militaryDialog';
import { ShopTabs, type ShopTabView } from './ShopTabs';

export type ShopView = {
  coins: number;
  tabs: ShopTabView[];
  // Готовая строка про следующую особую волну. Пусто — обычная волна без подсказки.
  nextHint: string | null;
  // Готовый ряд сборки. Пустой список прячет иконки.
  specializations?: SpecializationIconSlot[];
};

// «Следующая волна». Сами покупки приходят в карточке: окно их список не знает.
export type ShopDelegate = {
  closeAndContinue(): void;
  openBuildCard(): void;
};

const PANEL_W = 980;
const PANEL_H = 680;

const SIDE = 22;
const TAB_W = 250;
// Монеты в правом верхнем углу: белый знак и число. Колонка занимает их прежний ряд.
// Вкладки кончаются над нижним уголком плашки.
const TAB_H = 35;
const TAB_GAP = 2;
const CONTENT_TOP = -264;
const TAB_X = -PANEL_W / 2 + SIDE + TAB_W / 2;

const CARD_GAP_X = 16;
const CARD_W = PANEL_W - SIDE * 2 - TAB_W - CARD_GAP_X;
const CARD_X = TAB_X + TAB_W / 2 + CARD_GAP_X + CARD_W / 2;
const CARD_H = 92;
const CARD_GAP = 10;

const TITLE_Y = -302;
const COINS_X = PANEL_W / 2 - SIDE;
const RULE_Y = -276;
const BUTTON_Y = 292;
const HINT_Y = 248;

export class ShopPanel {
  readonly container: Phaser.GameObjects.Container;

  private readonly coinsText: Phaser.GameObjects.Text;
  // Правый край знака прижат к числу. Дебаг-наследник ставит «+» слева от него.
  protected readonly coinMark: Phaser.GameObjects.Image;
  private readonly coinAspect: number;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly tabs: ShopTabs;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly nextLabel: Phaser.GameObjects.Text;
  private readonly nextHint: Phaser.GameObjects.Text;
  private readonly specializationRow: SpecializationIconRow;

  private paused = false;
  private cardsCovered = false;

  constructor(
    scene: Phaser.Scene,
    shop: ShopDelegate,
    private readonly screen: { width: number; height: number },
  ) {
    this.dim = scene.add.rectangle(0, 0, this.screen.width, this.screen.height, 0x000000, 0.62);
    const panel = scene.add.graphics();
    paintFieldPlate(panel, PANEL_W, PANEL_H);
    const wellTop = CONTENT_TOP - 8;
    const wellBottom = BUTTON_Y - 26 - 36;
    const well = scene.add.rectangle(
      CARD_X,
      (wellTop + wellBottom) / 2,
      CARD_W + 16,
      wellBottom - wellTop,
      0x12170e,
    );
    const rule = scene.add.graphics();
    paintFieldRule(rule, RULE_Y, PANEL_W / 2 - 36);

    const title = scene.add
      .text(0, TITLE_Y, t().shop.title, {
        fontSize: '40px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.titleText = title;

    const frame = scene.textures.get(coinMarkKey).get();
    this.coinAspect = frame.width / frame.height;
    this.coinMark = scene.add.image(COINS_X, TITLE_Y, coinMarkKey).setOrigin(1, 0.5);
    this.coinsText = scene.add
      .text(COINS_X, TITLE_Y, '0', {
        fontSize: '22px',
        color: fieldPaper,
      })
      .setOrigin(1, 0.5);
    this.placeCoinBalance();

    const nextFace = scene.add.graphics().setPosition(0, BUTTON_Y);
    paintOrderBar(nextFace, 280, 52);
    const next = scene.add.rectangle(0, BUTTON_Y, 280, 52, 0x000000, 0);
    next.setInteractive({ useHandCursor: true });
    next.on('pointerup', () => {
      if (!this.blocked()) {
        shop.closeAndContinue();
      }
    });
    const nextLabel = scene.add
      .text(0, BUTTON_Y, t().shop.nextWave, {
        fontSize: '18px',
        color: fieldInk,
      })
      .setOrigin(0.5);
    this.nextLabel = nextLabel;

    const nextHint = scene.add
      .text(0, HINT_Y, '', {
        fontSize: '16px',
        color: fieldInk,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.nextHint = nextHint;

    this.container = scene.add.container(this.screen.width / 2, this.screen.height / 2, [
      this.dim,
      panel,
      well,
      rule,
      title,
      this.coinMark,
      this.coinsText,
      nextHint,
      nextFace,
      next,
      nextLabel,
    ]);
    // Слева от заголовка, на той же строке: ниже ряд заходит на закладку «Танк».
    this.specializationRow = new SpecializationIconRow(
      scene,
      { x: -PANEL_W / 2 + SIDE, y: TITLE_Y - specializationIconSize / 2 },
      () => {
        if (!this.blocked()) {
          shop.openBuildCard();
        }
      },
      71,
      this.container,
    );
    this.tabs = new ShopTabs(this.container, nextFace, {
      top: CONTENT_TOP,
      tabX: TAB_X, tabWidth: TAB_W, tabGap: TAB_GAP,
      cardX: CARD_X, cardWidth: CARD_W, cardHeight: CARD_H, cardGap: CARD_GAP,
    }, coinMarkKey, this.coinAspect, () => this.blocked(), () => this.cardsCovered);

    // Выше игрового UI (51–60), ниже плашки поражения (80) и паузы (90).
    this.container.setDepth(70).setVisible(false);
    this.place();
  }

  applyLanguage(): void {
    const copy = t().shop;
    this.titleText.setText(copy.title);
    this.nextLabel.setText(copy.nextWave);
  }

  // Поле шире 1280 — окно и затемнение остаются по центру.
  place(): void {
    this.container.setPosition(this.screen.width / 2, this.screen.height / 2);
    this.dim.setSize(this.screen.width, this.screen.height);
  }

  show(view: ShopView): void {
    this.tabs.reset();
    this.refresh(view);
    this.container.setVisible(true);
  }

  hide(): void {
    this.container.setVisible(false);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  // Отдельной камеры нет: плашка паузы и так выше панели. Карточки прячем, чтобы они не торчали по бокам.
  coverForPause(covered: boolean): void {
    this.cardsCovered = covered;
    this.tabs.refreshCards();
  }

  refresh(view: ShopView): void {
    this.coinsText.setText(shownAmount(view.coins));
    this.placeCoinBalance();
    this.nextHint.setText(view.nextHint ?? '');
    this.nextHint.setVisible(Boolean(view.nextHint));
    this.specializationRow.setSlots(view.specializations ?? []);
    this.tabs.refresh(view.tabs, TAB_H);
  }

  private blocked(): boolean {
    return this.paused || !this.container.visible;
  }

  // Знак той же высоты, что строка, и стоит вплотную слева от числа.
  private placeCoinBalance(): void {
    const height = this.coinsText.height;
    this.coinMark.setDisplaySize(height * this.coinAspect, height);
    this.coinMark.setPosition(COINS_X - this.coinsText.width - 6, TITLE_Y);
  }
}
