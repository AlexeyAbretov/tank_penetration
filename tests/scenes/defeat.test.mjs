// Завершение партии и пауза после взрыва базы без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

const { PlayerController } = await load('./src/controllers/PlayerController.ts');
const { tankBoom } = await load('./src/gfx/tankBoom.ts');
const { RunStats } = await load('./src/scenes/RunStats.ts');

function sprite() {
  const node = {
    setOrigin() { return node; },
    setTexture() { return node; },
    setDepth() { return node; },
    setScale() { return node; },
    setBlendMode() { return node; },
    setVisible() { return node; },
    setPosition() { return node; },
    play() { return node; },
    once() { return node; },
    destroy() {},
  };
  return node;
}

function container() {
  const node = Object.assign(new EventEmitter(), {
    list: [],
    add(child) {
      const kids = Array.isArray(child) ? child : [child];
      node.list.push(...kids);
      return node;
    },
    setDepth() { return node; },
    setSize() { return node; },
    setVisible() { return node; },
  });
  return node;
}

function defeatScene() {
  const keys = new Set(['tank-hull', 'tank-turret', 'tank-gun', 'tank-wreck', 'tank-boom', 'shell']);
  const timers = [];
  const events = new EventEmitter();
  const scene = {
    events,
    cameras: { main: { shake() {}, flash() {} } },
    tweens: { add() {}, killTweensOf() {} },
    textures: {
      exists: key => keys.has(key),
      get: () => ({ setFilter() {}, get: () => ({ width: 192, height: 192 }) }),
      remove() {},
    },
    anims: {
      exists: () => true,
      remove() {},
      create() {},
      generateFrameNumbers: () => [],
    },
    add: {
      image: () => sprite(),
      sprite: () => sprite(),
      container: () => container(),
      circle: () => sprite(),
      existing() {},
      graphics() {
        return {
          fillStyle() {}, fillEllipse() {}, fillCircle() {}, fillRect() {},
          generateTexture(key) { keys.add(key); },
          destroy() {},
        };
      },
      particles() {
        return { setDepth() {}, destroy() {} };
      },
    },
    time: {
      delayedCall(ms, fn) {
        const timer = {
          ms,
          fn,
          removed: false,
          remove() { this.removed = true; },
        };
        timers.push(timer);
        return timer;
      },
    },
  };
  return { scene, timers, events };
}

function fallenBase() {
  const { scene, timers, events } = defeatScene();
  const opened = [];
  const player = new PlayerController(
    scene,
    { setHp() {}, setMaxHp() {} },
    {
      stopCombat() {},
      clearPlayerCombat() {},
      enemyShots: { clear() {} },
      enemies: { getChildren: () => [] },
    },
    () => opened.push(true),
    { play() {} },
  );
  return { player, timers, opened, events };
}

test('смертельное касание первого штурмовика завершает партию один раз за кадр', async t => {
  globalThis.window = { location: { search: '' } };
  t.after(() => { delete globalThis.window; });
  const { prepareCombat, AssaultInfantry } = await load('./tests/gameFixture.mjs');
  const { player } = fallenBase();
  const units = [player.health, 7].map(amount => Object.assign(Object.create(AssaultInfantry.prototype), {
    active: true, reachesBase: true, outOfCombat: false, x: 0,
    touchDamage: () => amount,
    kill() { this.outOfCombat = true; },
  }));
  const previousRun = { wave: 2, fightMs: 400, kills: 3, score: 5 };
  const game = prepareCombat(units, {}, { score: 10, previousRun, recordWave: 2, bestScore: 5 });
  game.profile.waves.wave = 3;
  const { run } = game;
  run.player = player;
  run.wallet.score = 8;
  run.stats = new RunStats();
  const { combat } = run;
  combat.tank = { containsPoint: () => true };
  combat.wall = { up: () => false };
  combat.effects.assaultExplosion = { play() {} };
  combat.callbacks.stats = run.stats;
  combat.callbacks.onBaseHit = amount => game.onBaseHit(amount);
  const assemble = t.mock.method(run.stats, 'buildReport');
  const finish = t.mock.method(run.result, 'finish');
  combat.checkBaseReach();
  game.onBaseHit(7);
  assert.equal(finish.mock.callCount(), 1);
  run.result.finish('defeat');
  assert.equal(assemble.mock.callCount(), 1);
  assert.equal(units[0].outOfCombat, true);
  assert.equal(units[1].outOfCombat, false);
  assert.equal(run.stats.capture().kills, 1);
  const progress = game.profile.campaign.progressSave.load();
  assert.equal(progress.score, 18);
  const report = progress.defeatReport;
  assert.deepEqual(report.lastHit, { source: 'assault', amount: units[0].touchDamage() });
  assert.equal(report.baseHits.assault.hits, 1);
  assert.deepEqual(report.previous, previousRun);
  assert.equal(report.beatWaveRecord, true);
  assert.equal(report.beatScoreRecord, true);
});

test('живая статистика и обновление подписей не записывают результат партии', async t => {
  globalThis.window = { location: { search: '' } };
  t.after(() => { delete globalThis.window; });
  const { prepareCombat } = await load('./tests/gameFixture.mjs');
  const game = prepareCombat([], {}, { score: 10, bestScore: 3 });
  const { run } = game;
  game.settingsOpen = false;
  run.stats = new RunStats();
  run.wallet.score = 8;
  run.specializations.grant('crit');
  run.hud.hideKeys = () => {};
  run.clock = { setMode() {} };
  const views = [];
  run.report = {
    show: view => views.push(view), applyLanguage: view => views.push(view),
    isOpen: () => true, hide() {},
  };
  const { progressSave, combatSave } = game.profile.campaign;
  const before = structuredClone(progressSave.load());
  const save = t.mock.method(progressSave, 'save');
  const clear = t.mock.method(combatSave, 'clear');
  run.result.toggleLiveStats();
  run.result.applyLanguage();
  run.result.pressReport();
  assert.equal(views.length, 2);
  assert.deepEqual(views[1], views[0]);
  assert.equal(run.result.liveStats, false);
  assert.equal(save.mock.callCount(), 0);
  assert.equal(clear.mock.callCount(), 0);
  assert.deepEqual(progressSave.load(), before);
  assert.equal(run.snapshot.enabled, true);
});

test('после гибели магазин очков ждёт конец взрыва и паузу', () => {
  const { player, timers, opened } = fallenBase();
  player.damage(player.health);
  assert.equal(player.isGameOver, true);
  assert.equal(opened.length, 0);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, tankBoom.goneMs + PlayerController.defeatShopDelayMs);
  timers[0].fn();
  assert.equal(opened.length, 1);
});

test('повторный урон после гибели не ставит второе ожидание магазина', () => {
  const { player, timers, opened } = fallenBase();
  player.damage(player.health);
  player.damage(10);
  assert.equal(timers.length, 1);
  timers[0].fn();
  assert.equal(opened.length, 1);
});

test('сдача в дебаге тоже ждёт конец взрыва и паузу до магазина очков', () => {
  const { player, timers, opened } = fallenBase();
  player.forfeit();
  assert.equal(player.isGameOver, true);
  assert.equal(player.health, 0);
  assert.equal(opened.length, 0);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, tankBoom.goneMs + PlayerController.defeatShopDelayMs);
  timers[0].fn();
  assert.equal(opened.length, 1);
});

test('остановка сцены снимает ожидание магазина после взрыва', () => {
  const { player, timers, events } = fallenBase();
  player.damage(player.health);
  events.emit('shutdown');
  assert.equal(timers[0].removed, true);
});
