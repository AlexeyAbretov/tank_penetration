// Переходы между боем, магазином, настройками и паузой без запуска Phaser.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { runnerImport } from 'vite';

globalThis.window = { location: { search: '' } };
const { module: { BattleClock, GameSceneFactory, GameObjects } } = await runnerImport('./tests/gameFixture.mjs', {
  configFile: false,
  resolve: { alias: { phaser: resolve('tests/phaserStub.mjs') } },
});

function animations() {
  return {
    pauseAll() { this.paused = true; },
    resumeAll() { this.paused = false; },
  };
}

function battle(search = '') {
  window.location.search = search;
  const [, , , game] = GameSceneFactory.scenes();
  const world = {
    isPaused: false, resumes: 0,
    pause() { this.isPaused = true; },
    resume() { this.isPaused = false; this.resumes++; },
  };
  const emitter = Object.assign(new GameObjects.Particles.ParticleEmitter(), {
    scene: game, active: true,
    pause() { this.active = false; },
    resume() { this.active = true; },
  });
  const audio = () => ({
    paused: false,
    setPaused(on) { this.paused = on; },
    applyVolume() {},
    stop() { this.stopped = true; },
  });
  Object.assign(game, {
    time: {}, registry: new Map(), physics: { world }, tweens: animations(), anims: animations(),
    children: { each: visit => visit(emitter) }, input: {}, events: new EventEmitter(),
    music: audio(), fx: audio(), player: { isGameOver: false },
    settings: { setOpen() {} }, difficulty: { isOpen: () => false },
    hud: {
      onPause() {}, onResume() {}, setPaused() {}, hideKeys() {},
      setAbility() {}, setAutoApply() {}, setAutoAimToggle() {}, setAutoShopToggle() {}, setAutoFireToggle() {},
    },
  });
  game.clock = new BattleClock(game, game.music, game.fx);
  game.progressShop.panel = { setPaused() {} };
  game.shop = new game.Shop(game, game.hud, {}, {}, {}, () => {}, () => {}, () => game.syncMode(),
    class { show() {} hide() {} setPaused() {} coverForPause() {} });
  game.shop.view = () => ({});
  game.attachPauses();

  function check({ fighting = false, frozen = false, silent = false } = {}) {
    assert.equal(game.clock.fighting, fighting);
    assert.equal(game.registry.get('combat'), fighting);
    assert.equal(world.isPaused, !fighting);
    assert.equal(game.time.paused, frozen);
    assert.equal(game.tweens.paused, frozen);
    assert.equal(game.anims.paused, frozen);
    assert.equal(emitter.active, !frozen);
    assert.equal(game.music.paused, silent);
    assert.equal(game.fx.paused, silent);
  }
  return { game, world, check };
}

test('настройки останавливают поле и оставляют музыку, Esc возвращает в бой', () => {
  const { game, check } = battle();
  check({ fighting: true });
  game.openSettings();
  game.pauses.onHidden();
  check({ frozen: true });
  game.pausePressed = () => true;
  game.updateFrame(16);
  check({ fighting: true });
});

test('в магазине семь откатов и начатая вспышка идут только при закрытых настройках', () => {
  const { game, world, check } = battle();
  const abilities = ['Artillery', 'Mines', 'Nuclear', 'Ion', 'Wall', 'Bomber', 'Emp'];
  let flashMs = 0;
  const combat = game.combat = Object.assign(Object.create(game.Combat.prototype), {
    shop: game.shop, progressShop: game.progressShop,
    strikeKeys: [], mineKeys: [], nuclearKeys: [], ionKeys: [], wallKeys: [], bomberKeys: [], empKeys: [],
    wall: { tick() {} }, empFlash: { tick(delta) { flashMs += delta; } },
  });
  const cooldowns = [];
  for (const name of abilities) {
    const id = name[0].toLowerCase() + name.slice(1);
    game.shop[id + 'Owned'] = true;
    combat['set' + name + 'Cooldown'](100);
    cooldowns.push(id + 'Cooldown');
  }
  game.shop.open();
  game.pauses.tick(true);
  check();
  game.updateFrame(40);
  game.openSettings();
  check({ frozen: true });
  game.updateFrame(1000);
  assert.equal(flashMs, 40);
  for (const key of cooldowns) assert.equal(combat[key], 60, key);

  game.closeSettings();
  check();
  assert.equal(world.resumes, 0);
  for (const name of abilities) combat['request' + name]();
  game.updateFrame(60);
  assert.equal(flashMs, 100);
  for (const key of cooldowns) assert.equal(combat[key], 0, key);
  game.shop.closeAndContinue();
  check({ fighting: true });
  assert.equal(world.resumes, 1);
});

test('обычная пауза сменяет тихую без промежуточного запуска физики и звука', () => {
  const { game, world, check } = battle('?debug');
  const paused = { frozen: true, silent: true };
  game.events.emit('debug-quiet-pause');
  check(paused);
  game.pauses.tick(true);
  check(paused);
  assert.equal(world.resumes, 0);
  game.pauses.yieldAll();
  check({ fighting: true });
  assert.equal(world.resumes, 1);
});

test('поражение из настроек над магазином не возобновляет бой', () => {
  const { game, world, check } = battle();
  game.shop.open();
  game.openSettings();
  game.progressShop.open = () => {};
  game.openDefeatShop();
  check();
  assert.equal(game.shop.shopOpen, false);
  assert.equal(world.resumes, 0);
  assert.ok(game.music.stopped && game.fx.stopped);
});

test('остановка сцены на паузе освобождает часы и анимации без обращения к миру', () => {
  const { game } = battle();
  game.pauses.tick(true);
  game.physics.world = null;
  game.clock.shutdown();
  assert.equal(game.time.paused, false);
  assert.equal(game.tweens.paused, false);
  assert.equal(game.anims.paused, false);
});
