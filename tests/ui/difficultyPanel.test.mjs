// Окно сложности открывает базовую механику и отличие ступени, само при этом остаётся.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { DifficultyPanel, setLanguage } = await load('./tests/gameFixture.mjs');

class Item extends EventEmitter {
  visible = true;
  list = [];
  setPosition(x, y) { Object.assign(this, { x, y }); return this; }
  setSize(width, height) { Object.assign(this, { width, height }); return this; }
  setText(text) { this.text = text; return this; }
  setVisible(visible) { this.visible = visible; return this; }
  setInteractive() { this.input = { enabled: true }; return this; }
  disableInteractive() { if (this.input) this.input.enabled = false; return this; }
  click() { if (this.input?.enabled !== false) this.emit('pointerup'); }
  add(items) { this.list.push(...(Array.isArray(items) ? items : [items])); return this; }
}
for (const method of [
  'setDepth', 'setOrigin', 'setWordWrapWidth', 'clear', 'destroy', 'fillStyle', 'fillRect', 'fillCircle',
  'lineStyle', 'beginPath', 'moveTo', 'lineTo', 'strokePath',
]) {
  Item.prototype[method] = function () { return this; };
}
Item.prototype.setAlpha = function (alpha) {
  this.alpha = alpha;
  return this;
};

function makePanel() {
  const item = (x, y) => Object.assign(new Item(), { x, y });
  const scene = {
    add: {
      container: (x, y, list = []) => Object.assign(item(x, y), { list: [...list] }),
      graphics: () => item(0, 0),
      rectangle: (x, y, w, h) => item(x, y).setSize(w, h),
      text: (x, y, text) => item(x, y).setText(text),
    },
  };
  return new DifficultyPanel(scene, { width: 1280, height: 720 });
}

function briefOf(panel) {
  return panel.container.list.at(-1);
}

function headerInfo(panel) {
  return panel.container.list.find((node) => node.list?.[0]?.width === 36);
}

function plaqueInfos(panel) {
  return panel.container.list.filter((node) => node.list?.[0]?.width === 32 && node.visible !== false);
}

test('иконка у заголовка открывает базовую механику, крестик оставляет выбор сложности', (context) => {
  context.after(() => setLanguage('ru'));
  const panel = makePanel();
  const picks = [];
  panel.open((id) => picks.push(id), () => {});
  const brief = briefOf(panel);
  assert.equal(brief.visible, false);
  headerInfo(panel).list[0].click();
  assert.equal(brief.visible, true);
  assert.equal(panel.isOpen(), true);
  assert.equal(brief.list.some((node) => node.text === 'МЕХАНИКА'), true);
  const basics = brief.list.map((node) => node.text).filter((text) => typeof text === 'string');
  assert.equal(basics.some((text) => text.includes('Танк стоит слева') && text.includes('волнами')), false);
  assert.match(basics.find((text) => text.includes('Ракетчик')), /садится дальше/);
  assert.equal(brief.list.find((node) => typeof node.text === 'string' && node.text.includes('Ракетчик')).x, -314);
  brief.list.find((node) => node.list?.[0]?.width === 48).list[0].click();
  assert.equal(brief.visible, false);
  assert.equal(panel.isOpen(), true);
  assert.deepEqual(picks, []);
});

test('иконка на плашке открывает отличие ступени и сложность не выбирает', () => {
  const panel = makePanel();
  const picks = [];
  panel.open((id) => picks.push(id));
  const marks = plaqueInfos(panel);
  assert.equal(marks.length, 5);
  marks[0].list[0].click();
  const brief = briefOf(panel);
  assert.equal(brief.visible, true);
  assert.equal(brief.list.some((node) => node.text === 'НОВИЧОК'), true);
  assert.equal(brief.list.some((node) => typeof node.text === 'string' && node.text.includes('остаётся на месте')), true);
  marks[1].list[0].click();
  const standard = brief.list.map((node) => node.text).filter((text) => typeof text === 'string');
  assert.equal(standard.some((text) => text.includes('меняет высоту') && text.includes('штурмовик')), false);
  assert.equal(standard.some((text) => text.includes('шаг в сторону')), true);
  assert.equal(standard.some((text) => text.includes('пятно зажигательного')), true);
  assert.equal(brief.list.find((node) => typeof node.text === 'string' && node.text.includes('шаг в сторону')).x, -314);
  marks[3].list[0].click();
  assert.equal(brief.list.some((node) => node.text === 'КОШМАР'), true);
  assert.equal(brief.list.some((node) => typeof node.text === 'string' && node.text.includes('может уйти дальше')), true);
  assert.deepEqual(picks, []);
});

test('Esc сначала закрывает справку, затем окно, если его можно закрыть', () => {
  const panel = makePanel();
  panel.open(() => {}, () => {});
  const brief = briefOf(panel);
  headerInfo(panel).list[0].click();
  panel.back();
  assert.equal(brief.visible, false);
  assert.equal(panel.isOpen(), true);
  panel.back();
  assert.equal(panel.isOpen(), false);
});

test('на первой партии Esc закрывает только справку', () => {
  const panel = makePanel();
  panel.open(() => {});
  const brief = briefOf(panel);
  plaqueInfos(panel)[1].list[0].click();
  panel.back();
  assert.equal(brief.visible, false);
  assert.equal(panel.isOpen(), true);
  panel.back();
  assert.equal(panel.isOpen(), true);
});

test('плашка начинает игру, продолжение справа активно только при записи', () => {
  const panel = makePanel();
  const picks = [];
  const resumed = [];
  panel.open((id) => picks.push(id), () => {}, {
    canResume: (id) => id === 'veteran',
    onResume: (id) => resumed.push(id),
  });
  const veteran = panel.choices.find((choice) => choice.option.id === 'veteran');
  const rookie = panel.choices.find((choice) => choice.option.id === 'rookie');
  assert.equal(veteran.hint.text.includes('Продолжить'), false);
  assert.equal(veteran.resumeLabel.text, 'Продолжить');
  assert.ok(veteran.resume.x > veteran.face.x);
  assert.equal(veteran.resume.alpha, 1);
  assert.equal(rookie.resume.alpha, 0.35);
  veteran.hit.click();
  veteran.resumeHit.click();
  rookie.resumeHit.click();
  assert.deepEqual(picks, ['veteran']);
  assert.deepEqual(resumed, ['veteran']);
});

test('справка переключается на английский', (context) => {
  context.after(() => setLanguage('ru'));
  const panel = makePanel();
  panel.open(() => {});
  headerInfo(panel).list[0].click();
  setLanguage('en');
  panel.applyLanguage();
  const brief = briefOf(panel);
  assert.equal(brief.list.some((node) => node.text === 'BASICS'), true);
  plaqueInfos(panel)[0].list[0].click();
  panel.applyLanguage();
  assert.equal(brief.list.some((node) => node.text === 'ROOKIE'), true);
  assert.equal(brief.list.some((node) => typeof node.text === 'string' && node.text.includes('stays in place')), true);
});
