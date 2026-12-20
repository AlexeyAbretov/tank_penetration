// Координаты и команды HUD без холста, движка и настоящих сохранений.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from './load.mjs';

globalThis.window = { location: { search: '' } };
const { GameSceneFactory, ABILITY_IDS, AUTO_APPLY_IDS } = await load('./tests/gameFixture.mjs');

// Храним только положение, видимость и подписки. Иконки в игре занимают 64 × 64.
class Item extends EventEmitter {
  constructor(scene, x, y, width = 64, height = 64) {
    super();
    Object.assign(this, { scene, x, y, width, height, visible: true, frame: { width, height } });
  }
  setPosition(x, y) { Object.assign(this, { x, y }); return this; }
  setSize(width, height) { Object.assign(this, { width, height }); return this; }
  setVisible(visible) { this.visible = visible; return this; }
  setX(x) { this.x = x; return this; }
  setY(y) { this.y = y; return this; }
  getBounds() {
    return { contains: (x, y) => Math.abs(x - this.x) < this.width / 2 && Math.abs(y - this.y) < this.height / 2 };
  }
}
for (const method of [
  'setDepth', 'setOrigin', 'setDisplaySize', 'setTileScale', 'setAlpha', 'setBlendMode',
  'setInteractive', 'disableInteractive', 'add', 'clear', 'destroy', 'setText', 'fillStyle', 'fillRect',
  'fillCircle', 'lineStyle', 'beginPath', 'arc', 'strokePath', 'moveTo', 'lineTo', 'closePath', 'fillPath', 'strokeCircle',
]) {
  Item.prototype[method] = function () { return this; };
}

function makeHud(debug = false) {
  window.location.search = debug ? '?debug' : '';
  const [, , , { profile }] = GameSceneFactory.scenes();
  const frame = { width: 1280, height: 720, bannerY: 638 };
  const scene = {
    events: new EventEmitter(), input: {},
    textures: { exists: () => false, get: () => ({ get: () => ({ width: 1, height: 1 }) }) },
    add: {
      image: (x, y) => new Item(scene, x, y),
      text: (x, y) => new Item(scene, x, y),
      graphics: () => new Item(scene, 0, 0),
      container: (x, y) => new Item(scene, x, y),
      rectangle: (...args) => new Item(scene, ...args),
      tileSprite: (...args) => Object.assign(new Item(scene, ...args), { frame: { width: 256, height: 37 } }),
    },
  };
  const hud = new profile.Hud(scene, frame, 100);
  const covers = (worldX, worldY) => hud.coversPointer({ worldX, worldY });
  return { profile, scene, frame, hud, covers, row: hud.abilityRow };
}

test('справка с полным набором покупок помещается на поле, выключатели не добавляют строк', () => {
  for (const debug of [false, true]) {
    const { frame, hud, row } = makeHud(debug);
    hud.keys.setKeysOpen(true);
    const baseRows = debug ? 10 : 3;
    assert.equal(hud.controlHints().length, baseRows);
    for (const id of ABILITY_IDS) row.setAbility(id, true, 0);
    const hints = hud.controlHints();
    assert.equal(hints.some(line => line.key === '+'), debug);
    assert.equal(hints.length, baseRows + ABILITY_IDS.length);
    assert.equal(hud.keys.keyRows.length, hints.length * 2);
    for (const id of AUTO_APPLY_IDS) row.setAutoApply(id, true, true);
    for (const toggle of [row.autoFire, row.autoAim, row.autoShop]) toggle.set(true, true);
    assert.deepEqual(hud.controlHints(), hints);
    assert.ok(hud.keys.keysPanel.height <= frame.height - 64);
  }
});

test('версия остаётся на тёмной плашке между названием и справкой при смене ширины', () => {
  const { frame, hud } = makeHud();
  const { title, versionText, banner } = hud;
  title.width = 328;
  versionText.width = 84;
  const scale = 86 / banner.frame.height;
  for (const width of [1280, 1600, 1800, 1920, 2560, 3440, 1701, 1280]) {
    frame.width = width;
    hud.layout();
    assert.ok(versionText.x - versionText.width / 2 >= title.x + title.width / 2 + 12, width);
    assert.ok(versionText.x + versionText.width / 2 <= hud.keys.buttonLeft - 8, width);
    const pixel = (versionText.x / scale + banner.tilePositionX) % banner.frame.width;
    assert.ok(Math.abs(pixel - 184) < 0.5, width);
  }
  assert.equal(banner.tilePositionX, 0);
});

test('скрытые иконки пропускают выстрел, видимые сдвигаются при покупке и изменении ширины', () => {
  const { row, frame, hud, covers } = makeHud();
  const y = frame.bannerY - 48;
  assert.equal(covers(56, y), false);
  assert.equal(covers(1224, y), false);
  row.setAbility('ion', true, 0);
  row.setAutoApply('ion', true, false);
  assert.equal(covers(56, y), true);
  assert.equal(covers(71, y - 38), true);
  assert.equal(covers(71, y - 39), false);
  row.setAbility('mines', true, 0);
  assert.equal(covers(71, y - 38), false);
  assert.equal(covers(159, y - 38), true);
  row.autoFire.set(true, false);
  row.autoShop.set(true, true);
  assert.equal(covers(1136, y), true);
  frame.width += 400;
  hud.layout();
  assert.equal(covers(1136, y), false);
  assert.equal(covers(1536, y), true);
});

test('справка перекрывает всё поле, отладочные кнопки и круг урона есть только в дебаге', () => {
  const normal = makeHud();
  const { hud, covers } = makeHud(true);
  assert.equal(normal.covers(1224, 590), false);
  assert.equal(covers(1224, 590), true);
  for (const button of hud.plates) assert.equal(covers(button.x, button.y), true);
  assert.equal(hud.plates.length, 7);
  assert.equal(normal.hud.plates.length, 2);
  assert.equal(normal.hud.hastePlate, undefined);
  assert.equal(normal.hud.pausePlate.x, hud.hastePlate.x);
  let clicks = 0;
  hud.onHasteCycle(() => clicks++);
  hud.hastePlate.emit('pointerup');
  assert.equal(clicks, 1);
  assert.equal(covers(1224, 677), true);
  assert.equal(covers(500, 300), false);
  hud.keys.keysButton.emit('pointerup');
  assert.equal(covers(500, 300), true);
  hud.setPaused(true);
  assert.equal(covers(500, 300), true);
  hud.setPaused(false);
  assert.equal(covers(500, 300), false);
});

test('команды иконок учитывают блокировку, клик по выключателю не вызывает удар', () => {
  const { profile, hud, scene, row } = makeHud(true);
  const requests = [];
  const auto = new Map();
  let blocked = true;
  let restarts = 0;
  const combat = {
    abilities: {
      request: id => requests.push(id),
      setAuto: (id, on) => auto.set(id, on),
      status: () => ({ owned: true, remainingMs: 0, durationMs: 1000 }),
    },
  };
  const commands = new profile.Commands({
    scene, hud, combat, progress: profile.progressShop,
    actions: { blocksPlay: () => blocked, restartWave: () => restarts++, forfeit() {} },
  });
  commands.paintAbilities();
  const click = root => root.emit('pointerup', { worldX: root.x, worldY: root.y }, 0, 0, { stopPropagation() {} });
  const labels = [];
  hud.tankStatsText.setText = text => labels.push(text.split(' ').at(-1));
  hud.setTankStats(1, 1, 0, 1000, 500);
  click(row.autoFire.root);
  assert.deepEqual(labels, ['авто']);
  for (const icon of row.abilities) click(icon.root);
  assert.deepEqual(requests, []);
  blocked = false;
  click(row.autoFire.root);
  assert.equal(profile.progressShop.autoFireEnabled(), false);
  commands.paintAbilities();
  click(row.autoFire.root);
  assert.deepEqual(labels, ['авто', 'ЛКМ', 'авто']);
  for (const icon of row.abilities) click(icon.root);
  assert.deepEqual(requests, ABILITY_IDS);
  for (const badge of row.autoApplies) {
    assert.equal(badge.shown, true);
    click(badge.root);
    row.ability(badge.id).root.emit('pointerup', { worldX: badge.root.x, worldY: badge.root.y });
  }
  assert.deepEqual(requests, ABILITY_IDS);
  for (const id of AUTO_APPLY_IDS) assert.equal(auto.get(id), true, id);
  scene.events.emit('debug-restart-wave');
  scene.events.emit('shutdown');
  scene.events.emit('debug-restart-wave');
  assert.equal(restarts, 1);
});
