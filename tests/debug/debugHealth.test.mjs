// Проверки подписей здоровья и урона без запуска Phaser и чтения сохранений игрока.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const stored = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  },
});
const { GameSceneFactory, setDifficulty } = await load('./tests/gameFixture.mjs');

class Mark {
  active = true;
  visible = true;
  setOrigin() { return this; }
  setSize() {}
  setPosition(x, y) { Object.assign(this, { x, y }); }
  setDepth(depth) { this.depth = depth; return this; }
  setText(text) { this.text = text; }
  setVisible(visible) { this.visible = visible; }
  destroy() { this.active = false; }
}

function field(debug) {
  window.location.search = debug ? '?debug' : '';
  const [, , , { profile }] = GameSceneFactory.scenes();
  // После сборки профиля адрес не должен менять поведение его классов.
  window.location.search = debug ? '' : '?debug';
  const labels = [];
  const scene = {
    add: {
      existing() {},
      rectangle: () => new Mark(),
      text(x, y, text) {
        const label = Object.assign(new Mark(), { x, y, text });
        labels.push(label);
        return label;
      },
    },
    physics: { add: { existing() {} } },
    time: { delayedCall() {} },
    tweens: { add() {} },
  };
  const player = Object.assign(Object.create(profile.Player.prototype), {
    scene, hp: 100, hud: { setHp() {} },
    tank: { scene, topPoint: () => ({ x: 50, y: 70 }) },
  });
  const ctx = { scene, wave: 1, x: 500, y: 300 };
  return { enemies: profile.waves.enemyWaves, ctx, player, labels };
}

test('обычный профиль получает урон без подписей даже после добавления ?debug', () => {
  const { enemies, ctx, player, labels } = field(false);
  const unit = enemies.create(0, ctx);
  assert.equal(unit.hit(1), true);
  player.damage(12);
  assert.equal(player.health, 88);
  assert.equal(labels.length, 0);
});

test('в дебаге подпись следует за врагом, скрывается при гибели и удаляется со спрайтом', () => {
  const { enemies, ctx, labels } = field(true);
  const unit = enemies.create(0, ctx);
  const [hp] = labels;
  assert.equal(hp.text, String(unit.hp));
  unit.x += 20;
  unit.hit(0);
  assert.equal(hp.x, unit.x);
  assert.equal(labels.length, 1);
  unit.hit(3);
  assert.equal(labels[1].text, '3');
  assert.equal(labels[1].depth, 16);
  unit.kill();
  assert.equal(hp.visible, false);
  unit.emit('destroy');
  assert.equal(hp.active, false);
  assert.equal(labels[1].active, true);
});

test('крит в дебаге дописывает восклицательный знак к цифре урона', () => {
  const { enemies, ctx, labels } = field(true);
  ctx.wave = 11;
  const unit = enemies.restore('assault', ctx, 10, 11);
  unit.hit(3);
  assert.equal(labels.at(-1).text, '3');
  unit.hit(2, false, true);
  assert.equal(labels.at(-1).text, '2!');
});

test('десант и восстановление получают подписи, ядерный удар показывает снятый остаток', () => {
  const { enemies, ctx, labels } = field(true);
  ctx.wave = 11;
  const troop = enemies.deploy('assault', ctx);
  const saved = enemies.restore('assault', ctx, 4, 11);
  assert.deepEqual(labels.map(mark => mark.text), [String(troop.hp), '4']);
  saved.hit(1);
  assert.equal(labels[1].text, '3');
  saved.hit(1_000_000);
  assert.equal(labels[3].text, '3');
});

test('урон 10,5 по врагу пишется во всплывающей цифре как 10.5', () => {
  const { enemies, ctx, labels } = field(true);
  ctx.wave = 11;
  const unit = enemies.restore('assault', ctx, 21, 11);
  unit.hit(10.5);
  assert.equal(labels.at(-1).text, '10.5');
});

test('дробный урон сложности пишется во всплывающей цифре и в запасе врага', () => {
  setDifficulty('rookie');
  try {
    const { enemies, ctx, player, labels } = field(true);
    ctx.wave = 11;
    const unit = enemies.restore('assault', ctx, 10, 11);
    unit.hit(2.4);
    assert.equal(labels.at(-1).text, '2.4');
    assert.equal(labels[0].text, '5.85');
    player.damage(2.4);
    assert.equal(player.health, 97.6);
    assert.equal(labels.at(-1).text, '2.4');
    assert.equal(labels.at(-1).depth, 32);
  } finally {
    setDifficulty('normal');
  }
});

test('цифра над башней в дебаге появляется только при потере здоровья', () => {
  const { player, labels } = field(true);
  player.damage(0);
  player.damage(12);
  assert.equal(player.health, 88);
  assert.deepEqual(labels.map(mark => [mark.text, mark.depth]), [['12', 32]]);
});
