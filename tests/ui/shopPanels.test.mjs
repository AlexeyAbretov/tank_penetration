// Проверяем обе витрины через объекты сцены и их обработчики без запуска игры.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { ShopPanel, ProgressShopPanel, setLanguage, t } = await load('./tests/gameFixture.mjs');

class Item extends EventEmitter {
  visible = true;
  strokeCircle() { this.hasCircle = true; return this; }
  setPosition(x, y) { Object.assign(this, { x, y }); return this; }
  setSize(width, height) { Object.assign(this, { width, height }); return this; }
  setDisplaySize(width) { this.displayWidth = width; return this; }
  setText(text) { this.text = text; return this; }
  setVisible(visible) { this.visible = visible; return this; }
  setInteractive() { this.input = { enabled: true }; return this; }
  disableInteractive() { if (this.input) this.input.enabled = false; return this; }
  click() { if (this.input?.enabled) this.emit('pointerup'); }
  add(items) { this.list.push(...items); }
  addAt(item, at) { this.list.splice(at, 0, item); }
  getIndex(item) { return this.list.indexOf(item); }
  destroy() { this.removeAllListeners(); this.visible = false; }
}
for (const method of [
  'setDepth', 'setOrigin', 'setStrokeStyle', 'setColor', 'setWordWrapWidth', 'setFillStyle',
  'setTint', 'clearTint', 'clear', 'fillStyle', 'fillRect', 'fillCircle', 'lineStyle',
  'beginPath', 'moveTo', 'lineTo', 'strokePath',
]) {
  Item.prototype[method] = function () { return this; };
}

function makePanel(Panel) {
  const item = (x, y) => Object.assign(new Item(), { scene, x, y });
  const scene = {
    textures: { get: () => ({ get: () => ({ width: 1, height: 1 }) }) },
    add: {
      container: (x, y, list = []) => Object.assign(item(x, y), { list }),
      graphics: () => item(0, 0),
      rectangle: (x, y, w, h) => item(x, y).setSize(w, h),
      image: (x, y, key) => Object.assign(item(x, y), { key }),
      text: (x, y, text) => item(x, y).setText(text).setSize(50, 18),
    },
  };
  return new Panel(scene, {}, { width: 1280, height: 720 });
}

for (const Panel of [ShopPanel, ProgressShopPanel]) {
  const wave = Panel === ShopPanel;
  test(Panel.name + ' сохраняет вкладку при переводе и отключает скрытые карточки', (context) => {
    context.after(() => setLanguage('ru'));
    const panel = makePanel(Panel);
    const { list } = panel.container;
    const buys = [];
    const card = title => ({
      title, info: '', cost: '¤ 25', open: true, canBuy: true, owned: false, buy: () => buys.push(title),
    });
    const first = { id: 'a', label: 'A', cards: Array.from('12345', card) };
    const second = { id: 'b', label: 'Б', cards: [card('Товар')] };
    const view = { coins: 50, score: 50, tabs: [first, second], nextHint: wave ? 'МЯСОРУБКА: 21 штурмовик' : null };
    panel.show(view);
    if (wave) {
      assert.ok(list.some(node => node.visible && node.text === view.nextHint));
    }
    const tabs = list.filter(node => node.width === 250);
    const cards = list.filter(node => node.height === 92);
    const icon = list.find(node => node.key && node.y > cards[0].y);
    assert.equal(icon.key, wave ? 'coin-mark' : 'score-mark');
    assert.equal(cards[0].width, 330);
    cards[4].click();
    tabs[1].click();
    assert.equal(cards[0].width, 670);
    assert.equal(cards[4].visible, false);
    assert.equal(cards[4].input.enabled, false);
    cards[4].click();
    cards[0].click();
    assert.deepEqual(buys, ['5', 'Товар']);

    setLanguage('en');
    panel.applyLanguage();
    const translated = { ...second, label: 'B', cards: [card('Item')] };
    panel.refresh({ ...view, tabs: [first, translated] });
    for (const text of [wave ? t().shop.title : t().defeat.title, 'B', 'Item']) {
      assert.ok(list.some(node => node.visible && node.text === text), text);
    }
    if (wave) {
      panel.coverForPause(true);
      assert.equal(cards[0].visible, false);
      assert.equal(cards[0].input.enabled, false);
      panel.coverForPause(false);
    }
    panel.setPaused(true);
    tabs[0].click();
    cards[0].click();
    panel.setPaused(false);
    cards[0].click();
    const mark = list.find(node => node.hasCircle);
    assert.equal(mark.visible, false);
    translated.cards = [{ ...card('Item'), owned: true, open: false, canBuy: false }];
    panel.refresh({ ...view, tabs: [first, translated] });
    assert.equal(mark.visible, true);
    assert.equal(icon.visible, false);
    assert.ok(!list.some(node => node.visible && node.text === '25'));
    cards[0].click();
    assert.deepEqual(buys, ['5', 'Товар', 'Item']);

    const many = Array.from({ length: wave ? 15 : 16 }, (_, i) => ({ ...first, id: String(i) }));
    panel.refresh({ ...view, tabs: many });
    assert.equal(list.find(node => node.visible && node.width === 250).height, wave ? 35 : 33);
    assert.equal(mark.visible, false);
    assert.equal(icon.visible, true);
  });
}
