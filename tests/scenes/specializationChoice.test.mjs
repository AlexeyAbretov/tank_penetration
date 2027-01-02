// Поток выбора после босса: магазин ждёт карточку, автопокупка не закрывает окно.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { RunStats } = await load('./src/scenes/RunStats.ts');

const combatKey = 'tank-penetration-combat:v1:normal';
const difficultyKey = 'tank-penetration-difficulty:v1';

async function loadGame(debug = false) {
  const data = new Map([[difficultyKey, 'normal']]);
  globalThis.window = { location: { search: debug ? '?debug' : '' } };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    },
  });
  return load('./tests/gameFixture.mjs');
}

function choiceBattle(fixture, { wave = 10, boss = true } = {}) {
  const [, , , game] = fixture.GameSceneFactory.scenes();
  const opened = [];
  let pick;
  let decline;
  let shops = 0;
  const timers = [];
  game.time = {
    paused: false,
    delayedCall(ms, fn) {
      const timer = { ms, fn, remove() { this.removed = true; } };
      timers.push(timer);
      return timer;
    },
  };
  game.profile.waves.wave = wave;
  game.profile.waves.awaitingClear = true;
  game.profile.waves.isBossWave = () => boss;
  game.profile.waves.resumeShop = (next) => {
    game.profile.waves.wave = next;
    game.profile.waves.awaitingClear = true;
  };
  game.run = {
    player: { isGameOver: false, health: 100, tank: fixture.lookTank() },
    snapshot: { write() {}, stop() {}, restore() {} },
    wallet: { score: 0, getCoins: () => 0 },
    shop: {
      shopOpen: false,
      open() { this.shopOpen = true; shops += 1; },
      dismiss() { this.shopOpen = false; },
      syncTankStats() {},
      spendTankThenGun() {},
      closeAndContinue() { this.shopOpen = false; },
      purchases: { ownedAbilities: () => [] },
      panel: { coverForPause() {} },
    },
    hud: { hideKeys() {}, setPaused() {} },
    music: { stop() {} },
    fx: { stop() {} },
    clock: { setMode() {}, fighting: false },
    specializations: new fixture.SpecializationBuild(),
    choicePanel: {
      visible: false,
      isOpen() { return this.visible; },
      open(view, onPick, onDecline) {
        this.visible = true;
        opened.push(view);
        pick = onPick;
        decline = onDecline;
      },
      hide() { this.visible = false; },
      applyLanguage(view) { opened.push(view); },
    },
    difficulty: { isOpen: () => false },
    settings: { setOpen() {} },
    stats: new RunStats(),
    report: { show() {}, hide() {}, isOpen: () => false },
  };
  fixture.prepareChoice(game, game.run.choicePanel);
  game.settingsOpen = false;
  game.holdDepth = 0;
  return {
    game,
    opened,
    timers,
    shops: () => shops,
    pick: (id) => pick(id),
    decline: () => decline(),
  };
}

test('после 9-й волны магазин открывается сразу, после 10-й сначала выбор', async () => {
  const fixture = await loadGame();
  const ninth = choiceBattle(fixture, { wave: 9, boss: false });
  ninth.game.showWaveResult();
  assert.equal(ninth.shops(), 1);
  assert.equal(ninth.opened.length, 0);

  const tenth = choiceBattle(fixture, { wave: 10, boss: true });
  tenth.game.showWaveResult();
  assert.equal(tenth.shops(), 0);
  assert.equal(tenth.game.run.choice.isOpen(), true);
  assert.equal(tenth.opened[0].cards.length, 3);
  assert.equal(tenth.game.run.specializations.pending().kind, 'pick');
});

test('отказ после 10-й волны открывает магазин и слот не занимает', async () => {
  const fixture = await loadGame();
  const battle = choiceBattle(fixture, { wave: 10, boss: true });
  battle.game.profile.progressShop.autoShopEnabled = () => true;
  battle.game.showWaveResult();
  assert.equal(battle.game.run.choice.isOpen(), true);
  battle.decline();
  assert.equal(battle.game.run.choice.isOpen(), false);
  assert.equal(battle.shops(), 1);
  assert.deepEqual(battle.game.run.specializations.owned(), []);
  assert.deepEqual(battle.game.run.player.tank.look(), []);
  assert.equal(battle.game.run.specializations.pending(), null);
  assert.equal(battle.game.run.specializations.answeredWave(), 10);
  assert.equal(battle.timers.length, 1);

  battle.game.showWaveResult();
  assert.equal(battle.game.run.choice.isOpen(), false);
  assert.equal(battle.shops(), 2);
});

test('автопокупка ждёт выбор и не закрывает окно сама', async () => {
  const fixture = await loadGame();
  const battle = choiceBattle(fixture, { wave: 10, boss: true });
  battle.game.profile.progressShop.autoShopEnabled = () => true;
  battle.game.showWaveResult();
  battle.game.armShopAutoBuy();
  assert.equal(battle.timers.length, 0);
  assert.equal(battle.game.run.shop.shopOpen, false);

  const id = battle.game.run.specializations.pending().ids[0];
  battle.pick(id);
  assert.equal(battle.game.run.choice.isOpen(), false);
  assert.equal(battle.shops(), 1);
  assert.equal(battle.game.run.specializations.owned()[0].id, id);
  assert.deepEqual(battle.game.run.player.tank.look(), [id]);
  assert.equal(battle.game.run.specializations.answeredWave(), 10);
  assert.equal(battle.timers.length, 1);
  assert.equal(battle.timers[0].ms, 1000);
  battle.timers[0].fn();
  assert.equal(battle.game.run.shop.shopOpen, false);
});

test('загрузка с открытым выбором возвращает те же карточки, а не новый набор', async () => {
  const fixture = await loadGame();
  const first = choiceBattle(fixture, { wave: 10, boss: true });
  first.game.run.specializations.openChoice({ kind: 'pick', ids: ['he', 'armorPiercing', 'crit'] });
  first.game.continueRun({
    phase: 'shop', wave: 10, spawned: 0, enemies: [],
    specializations: [null, null],
    specializationChoice: { kind: 'pick', ids: ['he', 'armorPiercing', 'crit'] },
    shop: {},
  });
  assert.equal(first.shops(), 0);
  assert.deepEqual(first.opened[0].cards.map(card => card.id), ['he', 'armorPiercing', 'crit']);
  assert.deepEqual(first.game.run.player.tank.look(), []);
});

test('победа песочницы выбор не открывает, после 40-й волны выбор есть', async () => {
  const fixture = await loadGame();
  const fortieth = choiceBattle(fixture, { wave: 40, boss: true });
  fortieth.game.profile.campaign.startNewCampaign('sandbox');
  fortieth.game.showWaveResult();
  assert.equal(fortieth.shops(), 0);
  assert.equal(fortieth.game.run.choice.isOpen(), true);

  const last = choiceBattle(fixture, { wave: 50, boss: true });
  last.game.profile.campaign.startNewCampaign('sandbox');
  last.game.profile.campaign.combatSave.clear = () => {};
  last.game.profile.progressShop.open = () => {};
  last.game.showWaveResult();
  assert.equal(last.game.run.choice.isOpen(), false);
  assert.equal(last.shops(), 0);
  assert.equal(last.game.run.result.finished, true);
  assert.equal(last.game.profile.progressShop.isReportOpen(), true);
});

test('в дебаге пропуск босса открывает выбор, обычная волна идёт дальше', async () => {
  const fixture = await loadGame(true);
  const { prepareCombat, soldier } = fixture;
  const units = [soldier(0)];
  const game = prepareCombat(units, {
    blast: 0, damage: 0, fireRate: 0, wire: false, machineGun: false, artillery: false,
  });
  const waves = game.profile.waves;
  let cleared = 0;
  waves.onWaveCleared = () => { cleared += 1; };
  waves.wave = 7;
  waves.awaitingClear = false;
  waves.remainingToSpawn = 0;
  waves.skipToNext();
  assert.equal(waves.wave, 8);
  assert.equal(cleared, 0);

  waves.awaitingClear = false;
  waves.remainingToSpawn = 0;
  waves.skipToNext();
  assert.equal(waves.wave, 8);
  assert.equal(waves.awaitingClear, true);
  assert.equal(cleared, 1);
});

function debugChoiceFrame(fixture, { awaitingClear = false, wave = 3 } = {}) {
  const battle = choiceBattle(fixture, { wave, boss: false });
  const game = battle.game;
  game.profile.waves.awaitingClear = awaitingClear;
  game.profile.pauses = { blocking: false, tick() {} };
  game.settingsOpen = false;
  let pressed = true;
  game.run.commands = {
    forfeitPressed: () => false,
    pausePressed: () => false,
    hastePressed: () => false,
    resetSpecializationsPressed: () => false,
    openSpecializationChoicePressed() {
      const down = pressed;
      pressed = false;
      return down;
    },
    applyAuto() {},
    paintAbilities() {},
  };
  game.run.clock = {
    fighting: !awaitingClear,
    mode: awaitingClear ? 'shop' : 'combat',
    setMode(mode) {
      this.mode = mode;
      this.fighting = mode === 'combat';
    },
  };
  game.run.combat = { abilities: { tick() {} }, tick() {}, aimPoint: () => null, dropPendingShot() {} };
  game.run.hud.coversPointer = () => false;
  game.run.projectiles = { tick() {} };
  game.profile.waves.tick = () => {};
  game.run.snapshot.advance = () => {};
  game.run.player.tick = () => {};
  game.input = { activePointer: { worldX: 0, worldY: 0 } };
  game.profile.progressShop.autoAimEnabled = () => false;
  game.profile.progressShop.autoFireEnabled = () => false;
  if (awaitingClear) {
    game.run.shop.shopOpen = true;
  }
  return battle;
}

test('сброс до первого кадра снимает навеску, но сохраняет историю выбора', async () => {
  const battle = choiceBattle(await loadGame(true));
  const { run, profile } = battle.game;
  const saves = [];
  run.snapshot.write = () => saves.push(run.stats.capture());
  run.specializations.openChoice({ kind: 'pick', ids: ['crit', 'cassette'] });
  battle.game.showWaveResult();
  battle.pick('crit');
  run.choice.reset();
  run.result.finish('forfeit');
  const report = profile.progressShop.defeatReport();
  assert.deepEqual(report.build, []);
  assert.equal(report.hadCrit, true);
  assert.equal(report.hadCassette, false);
  assert.deepEqual(saves.map(s => s.hadCrit), [true, true]);
});

test('боевые кадры без смены сборки не читают слоты для статистики', async t => {
  const battle = debugChoiceFrame(await loadGame(true));
  const { game } = battle;
  game.updateFrame(16);
  battle.decline();
  game.run.shop.aimSpeed = () => 1;
  const owned = t.mock.method(game.run.specializations, 'owned');
  for (let i = 0; i < 60; i++) game.updateFrame(16);
  assert.equal(game.run.stats.capture().fightMs, 960);
  assert.equal(owned.mock.callCount(), 0);
});

test('клавиша O в дебаге открывает выбор и посреди волны', async () => {
  const fixture = await loadGame(true);
  const battle = debugChoiceFrame(fixture);
  battle.game.updateFrame(16);
  assert.equal(battle.game.run.choice.isOpen(), true);
  assert.equal(battle.game.run.shop.shopOpen, false);
  assert.equal(battle.opened[0].cards.length, 3);

  const id = battle.game.run.specializations.pending().ids[0];
  battle.pick(id);
  assert.equal(battle.game.run.choice.isOpen(), false);
  assert.equal(battle.game.run.shop.shopOpen, false);
  assert.equal(battle.game.run.specializations.owned()[0].id, id);
  assert.deepEqual(battle.game.run.player.tank.look(), [id]);
  assert.equal(battle.game.run.clock.fighting, true);
});

test('отказ посреди волны в дебаге возвращает бой и слот не занимает', async () => {
  const fixture = await loadGame(true);
  const battle = debugChoiceFrame(fixture);
  battle.game.updateFrame(16);
  assert.equal(battle.game.run.choice.isOpen(), true);
  battle.decline();
  assert.equal(battle.game.run.choice.isOpen(), false);
  assert.equal(battle.game.run.shop.shopOpen, false);
  assert.deepEqual(battle.game.run.specializations.owned(), []);
  assert.deepEqual(battle.game.run.player.tank.look(), []);
  assert.equal(battle.game.run.specializations.pending(), null);
  assert.equal(battle.game.run.clock.fighting, true);
});

test('клавиша O между волнами закрывает магазин и после выбора открывает его снова', async () => {
  const fixture = await loadGame(true);
  const battle = debugChoiceFrame(fixture, { awaitingClear: true, wave: 4 });
  battle.game.updateFrame(16);
  assert.equal(battle.game.run.choice.isOpen(), true);
  assert.equal(battle.game.run.shop.shopOpen, false);

  battle.pick(battle.game.run.specializations.pending().ids[0]);
  assert.equal(battle.game.run.choice.isOpen(), false);
  assert.equal(battle.shops(), 1);
});

test('загрузка боя с открытым выбором снова показывает те же карточки', async () => {
  const fixture = await loadGame(true);
  const battle = choiceBattle(fixture, { wave: 3, boss: false });
  battle.game.run.specializations.openChoice({ kind: 'pick', ids: ['he', 'armorPiercing', 'crit'] });
  battle.game.profile.waves.resumeCombat = (wave) => {
    battle.game.profile.waves.wave = wave;
    battle.game.profile.waves.awaitingClear = false;
  };
  battle.game.continueRun({
    phase: 'combat', wave: 3, spawned: 1, enemies: [],
    specializations: [null, null],
    specializationChoice: { kind: 'pick', ids: ['he', 'armorPiercing', 'crit'] },
    shop: {},
  });
  assert.equal(battle.shops(), 0);
  assert.equal(battle.game.run.choice.isOpen(), true);
  assert.deepEqual(battle.opened[0].cards.map(card => card.id), ['he', 'armorPiercing', 'crit']);
});

test('клавиша O открывает выбор только в дебаге', async () => {
  for (const search of ['', '?debug']) {
    window.location.search = search;
    const keys = new Map();
    const { GameSceneFactory } = await load('./tests/gameFixture.mjs');
    const [, , , game] = GameSceneFactory.scenes();
    game.input = {
      keyboard: {
        addCapture() {},
        addKey(code) {
          const key = { justDown: false };
          keys.set(code, key);
          return key;
        },
      },
    };
    game.events = { on() {}, once() {} };
    const hud = {
      onSettings() {}, onHasteCycle() {}, setAutoFire() {},
      pauseScreen: { onNewGame() {}, onMainMenu() {} },
      abilityRow: {
        onAbility() {}, onAutoApply() {},
        autoAim: { set() {}, onClick() {} },
        autoShop: { set() {}, onClick() {} },
        autoFire: { set() {}, onClick() {} },
      },
    };
    const commands = new game.profile.Commands({
      scene: game, hud, combat: { abilities: { request() {}, setAuto() {} } },
      progress: game.profile.progressShop,
      actions: { forfeit() {}, restartWave() {}, blocksPlay: () => false },
    });
    assert.equal(keys.has(79), !!search);
    if (keys.has(79)) keys.get(79).justDown = true;
    assert.equal(commands.openSpecializationChoicePressed(), !!search);
    assert.equal(commands.openSpecializationChoicePressed(), false);
  }
});

test('загрузка передаёт танку взятые слоты, старая запись без слотов оставляет пустой вид', async () => {
  const fixture = await loadGame();
  const loaded = choiceBattle(fixture, { wave: 12, boss: false });
  loaded.game.run.specializations.restore({
    specializations: [{ id: 'he', rank: 2 }, { id: 'crit', rank: 1 }],
    specializationChoice: null,
  });
  loaded.game.profile.waves.resumeCombat = () => {};
  loaded.game.continueRun({
    phase: 'combat', wave: 12, spawned: 1, enemies: [],
    specializations: [{ id: 'he', rank: 2 }, { id: 'crit', rank: 1 }],
    shop: {},
  });
  assert.deepEqual(loaded.game.run.player.tank.look(), ['he', 'crit']);

  const old = choiceBattle(fixture, { wave: 4, boss: false });
  old.game.profile.waves.resumeCombat = () => {};
  old.game.continueRun({
    phase: 'combat', wave: 4, spawned: 1, enemies: [],
    shop: {},
  });
  assert.deepEqual(old.game.run.specializations.owned(), []);
  assert.deepEqual(old.game.run.player.tank.look(), []);
});

test('прокачка не меняет состав навесок, сброс U снимает вид', async () => {
  const fixture = await loadGame(true);
  const battle = choiceBattle(fixture, { wave: 30, boss: true });
  battle.game.run.specializations.grant('he');
  battle.game.run.specializations.grant('crit');
  battle.game.run.specializations.raise('he');
  battle.game.profile.waves.resumeCombat = () => {};
  battle.game.continueRun({
    phase: 'combat', wave: 30, spawned: 1, enemies: [],
    shop: {},
  });
  assert.deepEqual(battle.game.run.player.tank.look(), ['he', 'crit']);

  battle.game.run.choice.reset();
  assert.deepEqual(battle.game.run.specializations.owned(), []);
  assert.deepEqual(battle.game.run.player.tank.look(), []);
});

test('смена языка в бою сохраняет порядок карточек и обработчик выбора', async (context) => {
  const fixture = await loadGame(true);
  context.after(() => fixture.setLanguage('ru'));
  const battle = debugChoiceFrame(fixture);
  battle.game.updateFrame(16);
  const ids = battle.opened[0].cards.map(card => card.id);
  fixture.setLanguage('en');
  battle.game.run.choice.applyLanguage();
  assert.notEqual(battle.opened[1].decline, battle.opened[0].decline);
  assert.deepEqual(battle.opened[1].cards.map(card => card.id), ids);
  assert.equal(battle.game.run.clock.mode, 'choice');
  battle.pick(ids[1]);
  assert.deepEqual(battle.game.run.player.tank.look(), [ids[1]]);
  assert.equal(battle.game.run.clock.mode, 'combat');
});

test('после O в магазине автопокупка ждёт новую секунду с момента ответа', async () => {
  const battle = debugChoiceFrame(await loadGame(true), { awaitingClear: true });
  battle.game.profile.progressShop.autoShopEnabled = () => true;
  battle.game.armShopAutoBuy();
  battle.game.updateFrame(16);
  assert.equal(battle.timers[0].removed, true);
  assert.equal(battle.timers.length, 1);
  battle.decline();
  assert.equal(battle.timers.length, 2);
  assert.equal(battle.timers[1].ms, 1000);
  assert.equal(battle.game.run.shop.shopOpen, true);
  battle.timers[1].fn();
  assert.equal(battle.game.run.shop.shopOpen, false);
});

test('ответы старой панели после остановки партии не открывают магазин', async () => {
  const fixture = await loadGame();
  const battle = choiceBattle(fixture);
  const { game } = battle;
  game.showWaveResult();
  game.run.choice.shutdown();
  fixture.prepareChoice(game);
  battle.pick(battle.opened[0].cards[0].id);
  battle.decline();
  assert.equal(battle.shops(), 0);
  assert.deepEqual(game.run.specializations.owned(), []);
  assert.equal(game.run.specializations.answeredWave(), null);
  game.showWaveResult();
  assert.equal(game.run.choice.isOpen(), true);
});
