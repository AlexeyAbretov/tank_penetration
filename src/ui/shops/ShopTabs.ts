// Вкладки обеих витрин сохраняют выбор при обновлении цен и языка.
import type Phaser from 'phaser';
import { fieldInk, fieldPaper } from '../militaryDialog';
import { ShopCard, type ShopCardView } from './ShopCard';

export type ShopTabView = {
  id: string;
  label: string;
  cards: ShopCardView[];
};

type Tab = {
  id: string;
  face: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
};

type ShopLayout = {
  top: number;
  tabX: number;
  tabWidth: number;
  tabGap: number;
  cardX: number;
  cardWidth: number;
  cardHeight: number;
  cardGap: number;
};

export class ShopTabs {
  private readonly tabs: Tab[] = [];
  private readonly cards: ShopCard[] = [];
  private views: ShopTabView[] = [];
  private selected = '';

  constructor(
    private readonly container: Phaser.GameObjects.Container,
    private readonly before: Phaser.GameObjects.GameObject,
    private readonly layout: ShopLayout,
    private readonly currencyKey: string,
    private readonly aspect: number,
    private readonly blocked: () => boolean,
    private readonly covered: () => boolean = () => false,
  ) {}

  reset(): void {
    this.selected = '';
  }

  refresh(views: ShopTabView[], height: number): void {
    this.views = views;
    if (views.length !== this.tabs.length || views.some((view, i) => view.id !== this.tabs[i].id)) {
      this.destroyTabs();
      views.forEach((view, index) => {
        this.tabs.push(this.makeTab(view.id, view.label, index, height));
      });
    } else {
      views.forEach((view, index) => this.tabs[index].label.setText(view.label));
    }
    this.select(views.find(view => view.id === this.selected)?.id ?? views[0]?.id ?? '');
  }

  private select(id: string): void {
    this.selected = id;
    for (const tab of this.tabs) {
      this.paintTab(tab, tab.id === id);
    }
    this.refreshCards();
  }

  // Короткая вкладка прячет лишние плашки и отключает их до следующего показа.
  refreshCards(): void {
    const views = this.views.find(view => view.id === this.selected)?.cards ?? [];
    const { cardX, cardWidth, cardHeight, cardGap, top } = this.layout;
    const columns = views.length > 4 ? 2 : 1;
    const width = columns === 2 ? (cardWidth - cardGap) / 2 : cardWidth;
    const covered = this.covered();
    while (this.cards.length < views.length) {
      this.cards.push(new ShopCard(this.container, this.before, this.currencyKey, this.aspect, this.blocked));
    }
    this.cards.forEach((card, i) => {
      const view = views[i];
      if (!view || covered) {
        card.hide();
        return;
      }
      const x = cardX - cardWidth / 2 + width / 2 + (i % columns) * (width + cardGap);
      const y = top + cardHeight / 2 + Math.floor(i / columns) * (cardHeight + cardGap);
      card.show(view, x, y, width, cardHeight);
    });
  }

  private makeTab(id: string, label: string, index: number, height: number): Tab {
    const { top, tabX, tabWidth: width, tabGap } = this.layout;
    const scene = this.container.scene;
    const y = top + height / 2 + index * (height + tabGap);
    const face = scene.add.graphics().setPosition(tabX, y);
    const hit = scene.add.rectangle(tabX, y, width, height, 0x000000, 0);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      if (this.blocked() || this.selected === id) {
        return;
      }
      this.select(id);
    });
    const text = scene.add
      .text(tabX - width / 2 + 18, y, label, {
        fontSize: '16px',
        color: fieldPaper,
      })
      .setOrigin(0, 0.5);
    this.container.add([face, hit, text]);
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
    this.tabs.length = 0;
  }
}
