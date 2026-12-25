// Магазин после гибели базы. Оплата накопленным score.
// Слева закладки, справа карточки выбранной. Скролла нет:
// лишняя закладка ужимает колонку, низ остаётся внутри плашки.
// Высота карточки не сжимается. Больше четырёх встают в два узких столбца.
// Покупки и тексты карточек приходят из контроллера: окно их список не знает.

import Phaser from 'phaser';
import { shownAmount } from '@/gfx/damageFloat';
import { scoreMarkKey } from '@/gfx/scoreMark';
import { t } from '@/locale';
import {
  fieldInk,
  fieldInkStroke,
  fieldPaper,
  paintFieldPlate,
  paintFieldRule,
  paintOrderBar,
} from '../militaryDialog';
import { ShopTabs, type ShopTabView } from './ShopTabs';

export type ProgressShopView = {
  victory: boolean;
  score: number;
  tabs: ShopTabView[];
};

// «Новая игра» и «в бой». Сами покупки приходят в карточке.
export type ProgressShopDelegate = {
  closeAndRestart(): void;
  requestNewGame(): void;
};

const PANEL_W = 980;
const PANEL_H = 704;

const SIDE = 22;
const TAB_W = 250;
// Счёт уехал в правый верхний угол: колонка закладок занимает его прежний ряд.
// 42 px — пока колонка доходит до внутреннего края. Дальше высота падает, но не тоньше подписи.
const TAB_MAX_H = 42;
const TAB_MIN_H = 28;
const TAB_GAP = 4;
const CONTENT_TOP = -260;
// Край плашки 352, оливковая рамка 10 и ещё воздух, чтобы последняя закладка не вылезала.
const TAB_LIMIT = PANEL_H / 2 - 18;
const TAB_X = -PANEL_W / 2 + SIDE + TAB_W / 2;

const CARD_GAP_X = 16;
const CARD_W = PANEL_W - SIDE * 2 - TAB_W - CARD_GAP_X;
const CARD_X = TAB_X + TAB_W / 2 + CARD_GAP_X + CARD_W / 2;
const CARD_H = 92;
const CARD_GAP = 10;

const TITLE_Y = -310;
const SCORE_X = PANEL_W / 2 - SIDE;
const RULE_Y = -278;
const BUTTON_Y = 314;
const BUTTON_W = 260;
const BUTTON_GAP = 30;
// Пара стоит в колонке карточек. Иначе «Ресурсы» внизу закладок наезжает на «Новую игру».
const BUTTON_PAIR = BUTTON_W * 2 + BUTTON_GAP;
const FRESH_X = CARD_X - BUTTON_PAIR / 2 + BUTTON_W / 2;
const NEXT_X = CARD_X + BUTTON_PAIR / 2 - BUTTON_W / 2;

export class ProgressShopPanel {
  readonly container: Phaser.GameObjects.Container;

  private readonly scoreText: Phaser.GameObjects.Text;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly freshLabel: Phaser.GameObjects.Text;
  private readonly fightLabel: Phaser.GameObjects.Text;
  // Правый край знака прижат к числу. Дебаг-наследник ставит «+» слева от него.
  protected readonly scoreMark: Phaser.GameObjects.Image;
  private readonly scoreAspect: number;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly tabs: ShopTabs;

  private paused = false;

  constructor(
    scene: Phaser.Scene,
    shop: ProgressShopDelegate,
    private readonly screen: { width: number; height: number },
  ) {
    this.dim = scene.add.rectangle(0, 0, screen.width, screen.height, 0x000000, 0.62).setInteractive();
    const panel = scene.add.graphics();
    paintFieldPlate(panel, PANEL_W, PANEL_H);
    const wellTop = CONTENT_TOP - 8;
    const wellBottom = BUTTON_Y - 26 - 14;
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
      .text(0, TITLE_Y, t().defeat.title, {
        fontSize: '40px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.titleText = title;

    const frame = scene.textures.get(scoreMarkKey).get();
    this.scoreAspect = frame.width / frame.height;
    this.scoreMark = scene.add.image(SCORE_X, TITLE_Y, scoreMarkKey).setOrigin(1, 0.5);
    this.scoreText = scene.add
      .text(SCORE_X, TITLE_Y, '0', {
        fontSize: '22px',
        color: fieldPaper,
      })
      .setOrigin(1, 0.5);
    this.placeScoreBalance();

    this.container = scene.add.container(screen.width / 2, screen.height / 2, [
      this.dim,
      panel,
      well,
      rule,
      title,
      this.scoreMark,
      this.scoreText,
    ]);

    const fresh = this.makeButton(scene, FRESH_X, BUTTON_Y, BUTTON_W, t().defeat.newGame, () => shop.requestNewGame());
    const next = this.makeButton(scene, NEXT_X, BUTTON_Y, BUTTON_W, t().defeat.fight, () => shop.closeAndRestart());
    this.freshLabel = fresh.label;
    this.fightLabel = next.label;
    this.container.add([fresh.root, next.root]);

    this.tabs = new ShopTabs(this.container, fresh.root, {
      top: CONTENT_TOP,
      tabX: TAB_X, tabWidth: TAB_W, tabGap: TAB_GAP,
      cardX: CARD_X, cardWidth: CARD_W, cardHeight: CARD_H, cardGap: CARD_GAP,
    }, scoreMarkKey, this.scoreAspect, () => this.blocked());

    // Выше игрового UI и окна между волнами. Пауза (90) остаётся сверху.
    this.container.setDepth(85).setVisible(false);
    this.layout();
  }

  applyLanguage(): void {
    const copy = t().defeat;
    this.titleText.setText(copy.title);
    this.freshLabel.setText(copy.newGame);
    this.fightLabel.setText(copy.fight);
  }

  // Поле шире 1280 — окно и затемнение остаются по центру.
  layout(): void {
    this.container.setPosition(this.screen.width / 2, this.screen.height / 2);
    this.dim.setSize(this.screen.width, this.screen.height);
  }

  show(view: ProgressShopView): void {
    this.tabs.reset();
    this.refresh(view);
    this.container.setVisible(true);
  }

  hide(): void {
    this.container.setVisible(false);
  }

  // Покупки ждут продолжения. «В бой» и «Новая игра» паузу не спрашивают.
  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  refresh(view: ProgressShopView): void {
    this.titleText.setText(view.victory ? t().defeat.victory : t().defeat.title);
    this.scoreText.setText(shownAmount(view.score));
    this.placeScoreBalance();
    this.tabs.refresh(view.tabs, this.tabHeight(view.tabs.length));
  }

  // Колонка не скроллится: лишняя закладка короче, пол оставляет место подписи.
  private tabHeight(count: number): number {
    const slots = Math.max(count, 1);
    const room = TAB_LIMIT - CONTENT_TOP - (slots - 1) * TAB_GAP;
    return Math.min(TAB_MAX_H, Math.max(TAB_MIN_H, Math.floor(room / slots)));
  }

  private blocked(): boolean {
    return this.paused || !this.container.visible;
  }

  // Знак той же высоты, что строка, и стоит вплотную слева от числа.
  private placeScoreBalance(): void {
    const height = this.scoreText.height;
    this.scoreMark.setDisplaySize(height * this.scoreAspect, height);
    this.scoreMark.setPosition(SCORE_X - this.scoreText.width - 6, TITLE_Y);
  }

  private makeButton(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    label: string,
    fire: () => void,
  ): { root: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text } {
    const button = scene.add.container(x, y);
    const face = scene.add.graphics();
    paintOrderBar(face, w, 52);
    const text = scene.add
      .text(0, 0, label, {
        fontSize: '18px',
        color: fieldInk,
      })
      .setOrigin(0.5);
    button.add([face, text]);
    this.arm(button, w, 52, () => {
      if (this.container.visible) {
        fire();
      }
    });
    return { root: button, label: text };
  }

  private arm(zone: Phaser.GameObjects.Container, w: number, h: number, fire: () => void): void {
    zone.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    zone.on('pointerup', fire);
  }
}
