// Переходы между боем, магазином, настройками и паузой без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { ABILITY_IDS, BattleClock, prepareResult, stubFinishRun, GameSceneFactory, GameObjects, abilityCombat, EmpFlash, combatBonuses, soldier } =
  await load('./tests/gameFixture.mjs');

function animations() {
  return {
    pauseAll() { this.paused = true; },
    resumeAll() { this.paused = false; },
  };
}

function battle(search = '', keyboard) {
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
    children: { each: visit => visit(emitter) }, input: { keyboard }, events: new EventEmitter(),
  });
  const run = game.run = {
    snapshot: { request() {}, stop() {} },
    music: audio(), fx: audio(), player: { isGameOver: false },
    settings: { setOpen() {} }, difficulty: { isOpen: () => false },
    hud: {
      onPause() {}, onResume() {}, setPaused() {}, hideKeys() {},
      onHasteCycle() {}, onSettings() {}, setAutoFire() {},
      onBuildCard() {}, buildCardOpen: () => false, closeBuildCard() {},
      onCombatInfo() {}, combatInfoOpen: () => false, closeCombatInfo() {},
      pauseScreen: { onNewGame() {}, onMainMenu() {} },
      abilityRow: {
        setAbility() {}, setAutoApply() {}, setOwnedOrder() {}, onAbility() {}, onAutoApply() {},
        autoAim: { set() {}, onClick() {} }, autoShop: { set() {}, onClick() {} }, autoFire: { set() {}, onClick() {} },
      },
    },
    choice: { isOpen: () => false, hide() {}, open() {}, applyLanguage() {} },
    specializations: { reset() {}, pending: () => null },
    report: { hide() {}, show() {}, isOpen: () => false },
  };
  game.run.clock = new BattleClock(game, game.run.music, game.run.fx);
  game.profile.progressShop.panel = { setPaused() {} };
  const bonuses = combatBonuses(game.profile.campaign.progressSave.load());
  game.run.shop = new game.profile.Shop(game, game.run.hud, {}, {}, bonuses, () => {}, () => {}, () => game.syncMode(),
    class { show() {} hide() {} setPaused() {} coverForPause() {} });
  game.run.shop.view = () => ({});
  const fixture = abilityCombat(game.profile, run.shop.purchases, bonuses);
  run.combat = fixture.combat;
  run.commands = new game.profile.Commands({
    scene: game, hud: run.hud, combat: run.combat, progress: game.profile.progressShop,
    actions: { forfeit() {}, restartWave() {} },
  });
  stubFinishRun(run);
  run.specializations.owned = () => [];
  prepareResult(game);
  game.attachPauses();

  function check({ fighting = false, frozen = false, silent = false } = {}) {
    assert.equal(game.run.clock.fighting, fighting);
    assert.equal(game.registry.get('combat'), fighting);
    assert.equal(world.isPaused, !fighting);
    assert.equal(game.time.paused, frozen);
    assert.equal(game.tweens.paused, frozen);
    assert.equal(game.anims.paused, frozen);
    assert.equal(emitter.active, !frozen);
    assert.equal(game.run.music.paused, silent);
    assert.equal(game.run.fx.paused, silent);
  }
  return { game, world, check, fixture };
}

test('автострельба действует только на текущий шаг и не требует нажатия ЛКМ', () => {
  for (const search of ['', '?debug']) {
    const { game, fixture } = battle(search);
    const { combat } = game.run;
    fixture.units.splice(0, fixture.units.length, soldier(0));
    let shots = 0;
    combat.shoot = () => shots++;
    const pointer = { leftButtonDown: () => false };
    combat.handleFireInput(pointer, true);
    assert.equal(shots, 1);
    combat.handleFireInput(pointer, false);
    assert.equal(shots, 1);
    combat.handleFireInput({ leftButtonDown: () => true }, false);
    assert.equal(shots, 2);
  }
});

test('настройки останавливают поле и оставляют музыку, Esc возвращает в бой', () => {
  const { game, check } = battle();
  check({ fighting: true });
  game.openSettings();
  game.profile.pauses.onHidden();
  check({ frozen: true });
  game.run.commands.pausePressed = () => true;
  game.updateFrame(16);
  check({ fighting: true });
});

test('живая статистика останавливает часы и Esc закрывает её без паузы', () => {
  const { game, check } = battle();
  game.run.result.toggleLiveStats();
  game.run.report.hide = () => {
    game.run.report.hidden = true;
  };
  game.syncMode();
  check({ frozen: true });
  game.run.commands.pausePressed = () => true;
  game.updateFrame(16);
  assert.equal(game.run.result.liveStats, false);
  assert.equal(game.run.report.hidden, true);
  check({ fighting: true });
});

test('окно характеристик останавливает часы и Esc закрывает его без паузы', () => {
  const { game, check } = battle();
  let open = false;
  game.run.hud.combatInfoOpen = () => open;
  game.run.hud.closeCombatInfo = () => {
    open = false;
    game.syncMode();
  };
  check({ fighting: true });
  open = true;
  game.syncMode();
  check({ frozen: true });
  game.run.commands.pausePressed = () => true;
  game.updateFrame(16);
  assert.equal(open, false);
  check({ fighting: true });
});

test('выбор специализации останавливает часы и оставляет музыку', () => {
  const { game, check } = battle();
  let open = false;
  game.run.choice.isOpen = () => open;
  check({ fighting: true });
  open = true;
  game.syncMode();
  check({ frozen: true });
  open = false;
  game.syncMode();
  check({ fighting: true });
});

test('в магазине перезарядка всех способностей стоит, а начатая вспышка продолжается до открытия настроек и после их закрытия', () => {
  const { game, world, check, fixture } = battle();
  const { combat, holds } = fixture;
  const { abilities } = combat;
  const icons = new Map();
  game.run.hud.abilityRow.setAbility = (id, ...values) => icons.set(id, values);
  game.run.shop.purchases.empOwned = true;
  abilities.request('emp');
  abilities.tick(0, true);
  abilities.tick(EmpFlash.playMs - 100, true);
  for (const id of ABILITY_IDS) {
    game.run.shop.purchases[id + 'Owned'] = true;
    abilities.setCooldown(id, 100);
  }
  game.run.shop.open();
  game.profile.pauses.tick(true);
  check();
  game.updateFrame(40);
  game.openSettings();
  check({ frozen: true });
  game.updateFrame(1000);
  assert.deepEqual(holds, []);
  for (const id of ABILITY_IDS) {
    const { remainingMs, durationMs } = abilities.status(id);
    assert.equal(remainingMs, 100, id);
    assert.deepEqual(icons.get(id), [true, 100, durationMs], id);
  }

  game.closeSettings();
  check();
  assert.equal(world.resumes, 0);
  for (const id of ABILITY_IDS) abilities.request(id);
  game.updateFrame(60);
  assert.deepEqual(holds, [2000]);
  for (const id of ABILITY_IDS) assert.equal(abilities.status(id).remainingMs, 100, id);
  game.run.shop.closeAndContinue();
  check({ fighting: true });
  assert.equal(world.resumes, 1);
  abilities.tick(100, true);
  for (const id of ABILITY_IDS) assert.equal(abilities.status(id).remainingMs, 0, id);
});

test('пауза и кадр её снятия не передают время в бой', () => {
  const { game, check } = battle();
  game.run.combat.tick = () => assert.fail('На паузе отсчёт до второго снаряда должен стоять');
  game.run.commands.pausePressed = () => true;
  game.updateFrame(16);
  check({ frozen: true, silent: true });
  game.run.commands.pausePressed = () => false;
  game.updateFrame(1000);
  game.run.commands.pausePressed = () => true;
  game.updateFrame(100);
  check({ fighting: true });
});

test('обычная пауза сменяет тихую без промежуточного запуска физики и звука', () => {
  const { game, world, check } = battle('?debug');
  const paused = { frozen: true, silent: true };
  game.events.emit('debug-quiet-pause');
  check(paused);
  game.profile.pauses.tick(true);
  check(paused);
  assert.equal(world.resumes, 0);
  game.profile.pauses.yieldAll();
  check({ fighting: true });
  assert.equal(world.resumes, 1);
});

test('поражение из настроек над магазином не возобновляет бой', () => {
  const { game, world, check } = battle();
  game.run.shop.open();
  game.openSettings();
  game.profile.progressShop.open = () => {};
  game.run.result.openResult();
  check();
  assert.equal(game.run.shop.shopOpen, false);
  assert.equal(world.resumes, 0);
  assert.ok(game.run.music.stopped && game.run.fx.stopped);
});

test('остановка сцены на паузе освобождает часы и анимации без обращения к миру', () => {
  const { game } = battle();
  game.profile.pauses.tick(true);
  game.physics.world = null;
  game.run.clock.shutdown();
  assert.equal(game.time.paused, false);
  assert.equal(game.tweens.paused, false);
  assert.equal(game.anims.paused, false);
});

test('клавиша U сбрасывает специализации только в дебаге', () => {
  for (const search of ['', '?debug']) {
    const keys = new Map();
    const { game } = battle(search, {
      addCapture() {},
      addKey(code) {
        const key = { justDown: false };
        keys.set(code, key);
        return key;
      },
    });
    for (const code of [76, 74, 75, 72]) {
      assert.equal(keys.has(code), false);
    }
    assert.equal(keys.has(85), !!search);
    if (keys.has(85)) keys.get(85).justDown = true;
    assert.equal(game.run.commands.resetSpecializationsPressed(), !!search);
    assert.equal(game.run.commands.resetSpecializationsPressed(), false);
  }
});

test('оба плюса меняют темп только в дебаге', () => {
  for (const search of ['', '?debug']) {
    const keys = new Map();
    const { game } = battle(search, {
      addCapture() {},
      addKey(code) {
        const key = { justDown: false };
        keys.set(code, key);
        return key;
      },
    });
    for (const code of [187, 107]) {
      assert.equal(keys.has(code), !!search);
      if (keys.has(code)) keys.get(code).justDown = true;
      assert.equal(game.run.commands.hastePressed(), !!search);
      assert.equal(game.run.commands.hastePressed(), false);
    }
  }
});
