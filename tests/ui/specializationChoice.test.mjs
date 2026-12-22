// Окно выбора рисует готовые карточки и не даёт отказаться.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { SpecializationChoicePanel, specializationChoiceView, setLanguage } = await load('./tests/gameFixture.mjs');

class Item extends EventEmitter {
  visible = true;
  setPosition(x, y) { Object.assign(this, { x, y }); return this; }
  setSize(width, height) { Object.assign(this, { width, height }); return this; }
  setText(text) { this.text = text; return this; }
  setVisible(visible) { this.visible = visible; return this; }
  setInteractive() { this.input = { enabled: true }; return this; }
  disableInteractive() { if (this.input) this.input.enabled = false; return this; }
  click() { if (this.input?.enabled !== false) this.emit('pointerup'); }
}
for (const method of [
  'setDepth', 'setOrigin', 'setWordWrapWidth', 'clear', 'fillStyle', 'fillRect',
  'lineStyle', 'beginPath', 'moveTo', 'lineTo', 'strokePath',
]) {
  Item.prototype[method] = function () { return this; };
}

function makePanel() {
  const item = (x, y) => Object.assign(new Item(), { x, y });
  const scene = {
    add: {
      container: (x, y, list = []) => Object.assign(item(x, y), { list, visible: true }),
      graphics: () => item(0, 0),
      rectangle: (x, y, w, h) => item(x, y).setSize(w, h),
      text: (x, y, text) => item(x, y).setText(text),
    },
  };
  return new SpecializationChoicePanel(scene, { width: 1280, height: 720 });
}

test('окно выбора показывает три карточки, отказ недоступен, клик берёт специализацию', (context) => {
  context.after(() => setLanguage('ru'));
  const panel = makePanel();
  const view = specializationChoiceView({ kind: 'pick', ids: ['he', 'crit', 'cassette'] });
  const picks = [];
  panel.open(view, (id) => picks.push(id));
  assert.equal(panel.isOpen(), true);
  const { list } = panel.container;
  assert.equal(list.some(node => node.text === '×'), false);
  const names = list.filter(node => node.text === 'ФУГАС' || node.text === 'КРИТИЧЕСКИЙ УДАР' || node.text === 'КАССЕТНЫЙ СНАРЯД');
  assert.equal(names.length, 3);
  const hits = list.filter(node => node.width === 320 && node.height === 340);
  hits[1].click();
  assert.deepEqual(picks, ['crit']);

  setLanguage('en');
  panel.applyLanguage(specializationChoiceView({ kind: 'pick', ids: ['he', 'crit', 'cassette'] }));
  assert.ok(list.some(node => node.text === 'HIGH EXPLOSIVE'));
});

test('ранг на карточке стоит выше первой характеристики и не пересекается с ней', () => {
  const panel = makePanel();
  panel.open(specializationChoiceView({
    kind: 'upgrade',
    cards: [
      { id: 'doubleShot', rank: 2, nextRank: 3 },
      { id: 'crit', rank: 2, nextRank: 3 },
    ],
  }), () => {});
  const { list } = panel.container;
  const rank = list.find(node => node.text === 'ранг 2 → 3' && node.visible);
  const first = list.find(node => node.text === 'второй снаряд 55% → 70%');
  const name = list.find(node => node.text === 'ДВОЙНОЙ ВЫСТРЕЛ');
  assert.ok(rank && first && name);
  assert.ok(name.y < rank.y);
  // Центры с origin 0.5: 22 px имени, 16 px ранга и 15 px строки не должны сходиться.
  assert.ok(rank.y - name.y >= 28);
  assert.ok(first.y - rank.y >= 28);
  const card = list.find(node => node.width === 320 && node.height === 340);
  const last = list.find(node => node.text === 'перезарядка +80% → +80%' && node.visible);
  assert.ok(card && last);
  assert.ok(last.y < card.y + 170);
});
