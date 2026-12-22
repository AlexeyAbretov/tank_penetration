// Окно выбора рисует готовые карточки и кнопку отказа.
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
  'setDepth', 'setOrigin', 'setWordWrapWidth', 'setDisplaySize', 'setTexture', 'clear', 'fillStyle', 'fillRect',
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
      image: (x, y, key) => Object.assign(item(x, y), { key }),
      text: (x, y, text) => item(x, y).setText(text),
    },
  };
  return new SpecializationChoicePanel(scene, { width: 1280, height: 720 });
}

test('окно выбора показывает три карточки, отказ закрывает окно, клик берёт специализацию', (context) => {
  context.after(() => setLanguage('ru'));
  const panel = makePanel();
  const view = specializationChoiceView({ kind: 'pick', ids: ['he', 'crit', 'cassette'] });
  const picks = [];
  let declined = 0;
  panel.open(view, (id) => picks.push(id), () => { declined += 1; });
  assert.equal(panel.isOpen(), true);
  const { list } = panel.container;
  assert.equal(list.some(node => node.text === 'ОТКАЗАТЬСЯ'), true);
  const names = list.filter(node => node.text === 'ФУГАС' || node.text === 'КРИТИЧЕСКИЙ УДАР' || node.text === 'КАССЕТНЫЙ СНАРЯД');
  assert.equal(names.length, 3);
  assert.equal(list.filter(node => node.key === 'spec-he' || node.key === 'spec-crit' || node.key === 'spec-cassette').length, 3);
  const hits = list.filter(node => node.width === 320 && node.height === 340);
  hits[1].click();
  assert.deepEqual(picks, ['crit']);
  const decline = list.find(node => node.width === 280 && node.height === 52);
  decline.click();
  assert.equal(declined, 1);
  panel.dim.click();
  assert.equal(declined, 1);

  setLanguage('en');
  panel.applyLanguage(specializationChoiceView({ kind: 'pick', ids: ['he', 'crit', 'cassette'] }));
  assert.ok(list.some(node => node.text === 'HIGH EXPLOSIVE'));
  assert.ok(list.some(node => node.text === 'DECLINE'));
});

test('карточка бронебойного называет шанс пробития', () => {
  const pick = specializationChoiceView({ kind: 'pick', ids: ['armorPiercing', 'he', 'crit'] });
  assert.deepEqual(pick.cards[0].lines[0], { label: 'Шанс пробития', now: '20%' });
  const upgrade = specializationChoiceView({
    kind: 'upgrade',
    cards: [{ id: 'armorPiercing', rank: 4, nextRank: 5 }],
  });
  assert.deepEqual(upgrade.cards[0].lines[0], { label: 'Шанс пробития', now: '80%', next: '100%' });
});

test('карточка зажигательного называет урон горения и длительность', () => {
  const pick = specializationChoiceView({ kind: 'pick', ids: ['incendiary', 'he', 'crit'] });
  assert.deepEqual(pick.cards[0].lines.slice(0, 3), [
    { label: 'Шанс огня', now: '10%' },
    { label: 'Горение', now: '20%' },
    { label: 'Длительность', now: '2.0 с' },
  ]);
  const upgrade = specializationChoiceView({
    kind: 'upgrade',
    cards: [{ id: 'incendiary', rank: 4, nextRank: 5 }],
  });
  assert.deepEqual(upgrade.cards[0].lines.slice(0, 3), [
    { label: 'Шанс огня', now: '33%', next: '40%' },
    { label: 'Горение', now: '20%', next: '25%' },
    { label: 'Длительность', now: '3.5 с', next: '4.0 с' },
  ]);
});

test('ранг на карточке стоит выше первой характеристики и не пересекается с ней', () => {
  const panel = makePanel();
  panel.open(specializationChoiceView({
    kind: 'upgrade',
    cards: [
      { id: 'doubleShot', rank: 2, nextRank: 3 },
      { id: 'crit', rank: 2, nextRank: 3 },
    ],
  }), () => {}, () => {});
  const { list } = panel.container;
  const rank = list.find(node => node.text === 'ранг 2 → 3' && node.visible);
  const first = list.find(node => node.text === '40%' && node.visible);
  const name = list.find(node => node.text === 'ДВОЙНОЙ ВЫСТРЕЛ');
  assert.ok(rank && first && name);
  assert.ok(name.y < rank.y);
  // Центры с origin 0.5: 22 px имени, 16 px ранга и 15 px строки не должны сходиться.
  assert.ok(rank.y - name.y >= 28);
  assert.ok(first.y - rank.y >= 28);
  const card = list.find(node => node.width === 320 && node.height === 340);
  const last = list.find(node => node.text === '→ +80%' && node.visible);
  assert.ok(card && last);
  assert.ok(last.y < card.y + 170);
});
