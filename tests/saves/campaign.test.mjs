// Проверка общих сохранений меню и боя без запуска Phaser и доступа к данным игрока.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const progressKey = 'tank-penetration-progress:v1:normal';
const combatKey = 'tank-penetration-combat:v1:normal';
const legacyProgressKey = 'tank-penetration-progress:v1';
const legacyCombatKey = 'tank-penetration-combat:v1';
const slotProgress = (id) => `tank-penetration-progress:v1:${id}`;
const slotCombat = (id) => `tank-penetration-combat:v1:${id}`;
const difficultyKey = 'tank-penetration-difficulty:v1';
const oldProgress = JSON.stringify({ version: 1, score: 1200, damage: 3, awaitingShop: true });
const oldRun = JSON.stringify({
  version: 1, score: 100, coins: 10, hp: 100, wave: 4, phase: 'combat',
  shop: { blast: 0, damage: 0, fireRate: 0, wire: false, machineGun: false, artillery: false },
});

async function loadGame(data, debug = false) {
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

test('старая запись взрыва срезается до нового потолка уровней', async () => {
  const data = new Map();
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    shop: { ...JSON.parse(oldRun).shop, blast: 80 },
  }));
  data.set(progressKey, JSON.stringify({ ...JSON.parse(oldProgress), blast: 50 }));
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  assert.equal(campaign.combatSave.load()?.shop.blast, 27);
  assert.equal(campaign.progressSave.load().blast, 16);
  assert.equal(campaign.combatSave.load()?.shop.aimSpeed, 0);
  assert.equal(campaign.progressSave.load().aimSpeed, 0);
});

test('старая запись пробивания читается и больше не действует', async () => {
  const data = new Map();
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    shop: { ...JSON.parse(oldRun).shop, pierce: 40 },
  }));
  data.set(progressKey, JSON.stringify({ ...JSON.parse(oldProgress), pierce: 25 }));
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  const saved = campaign.combatSave.load();
  assert.equal(saved?.shop.blast, 0);
  assert.equal('pierce' in (saved?.shop ?? {}), false);
  assert.equal('pierce' in campaign.progressSave.load(), false);
  campaign.combatSave.save(saved);
  campaign.progressSave.save(campaign.progressSave.load());
  assert.equal('pierce' in JSON.parse(data.get(combatKey)).shop, false);
  assert.equal('pierce' in JSON.parse(data.get(progressKey)), false);
});

test('старые записи держат очки в пределах своего счётчика', async () => {
  const data = new Map();
  const { GameSceneFactory } = await loadGame(data);
  for (const [score, run, progress] of [
    [-1, 0, 0], [0, 0, 0], [1.5, 1.5, 1.5],
    [1_000_000, 1_000_000, 1_000_000], [1_000_001, 1_000_000, 1_000_001],
    [100_000_000, 1_000_000, 100_000_000], [100_000_001, 1_000_000, 100_000_000],
    ['3', null, 0],
  ]) {
    data.set(combatKey, JSON.stringify({ ...JSON.parse(oldRun), score }));
    data.set(progressKey, JSON.stringify({ ...JSON.parse(oldProgress), score }));
    const [, , { campaign }] = GameSceneFactory.scenes();
    const saved = campaign.combatSave.load();
    assert.equal(saved && saved.score, run);
    assert.equal(campaign.progressSave.load().score, progress);
  }
});

// Перехватываем только колбэки выбора сложности. Phaser и окна не создаём.
function difficultyChoice(scene) {
  const choice = {};
  scene.difficulty = {
    isOpen: () => false,
    open: (pick, cancel, extra) => Object.assign(choice, { pick, cancel, resume: extra?.onResume }),
    hide() {},
  };
  return choice;
}

test('запас обычной партии берётся из прогресса без записи отдельного ключа', async () => {
  const legacy = 'tank-penetration-tank-hp';
  const data = new Map([[legacy, '400'], [progressKey, JSON.stringify({ ...JSON.parse(oldProgress), hp: 3 })]]);
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  campaign.syncHp();
  assert.equal(campaign.baseHp.currentOf(), 130);
  assert.equal(data.get(legacy), '400');
  data.delete(legacy);
  campaign.startNewCampaign('normal');
  assert.equal(campaign.baseHp.currentOf(), 100);
  assert.equal(data.has(legacy), false);
});

test('сброс из меню сразу виден магазину боя и сохраняется после загрузки', async () => {
  const data = new Map([[slotProgress('easy'), oldProgress], [difficultyKey, 'easy']]);
  const { GameSceneFactory: factory } = await loadGame(data);
  const [, , menu, game] = factory.scenes();
  const { campaign } = menu;
  assert.equal(campaign, game.profile.campaign);
  assert.equal(campaign.canResumeCampaign(), true);
  assert.equal(game.profile.progressShop.isAwaitingShop(), true);
  assert.equal(game.profile.progressShop.progress.damage, 3);
  const choice = difficultyChoice(menu);
  menu.askNewGame();
  choice.cancel();
  assert.equal(data.get(slotProgress('easy')), oldProgress);
  assert.equal(data.get(difficultyKey), 'easy');

  menu.scene = { start() {} };
  menu.askNewGame();
  choice.pick('veteran');
  assert.equal(campaign.canResumeCampaign('easy'), true);
  assert.equal(game.profile.progressShop.progress.damage, 0);
  assert.equal(game.profile.progressShop.isAwaitingShop(), false);
  assert.equal(campaign.progressSave.load().score, 0);
  assert.equal(campaign.canResumeCampaign(), false);
  assert.equal(data.get(difficultyKey), 'veteran');
  assert.equal(data.get(slotProgress('easy')), oldProgress);
  assert.equal(JSON.parse(data.get(slotProgress('veteran'))).damage, 0);
  const [, , reloaded] = factory.scenes();
  assert.equal(reloaded.campaign.progressSave.load().damage, 0);
  assert.equal(reloaded.campaign.canResumeCampaign('easy'), true);
});

test('отмена сохраняет волну, подтверждение отключает автозапись до очистки', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const { GameSceneFactory: factory, prepareSnapshot } = await loadGame(data);
  const [, , menu, game] = factory.scenes();
  game.run = { player: { isGameOver: false }, commands: { pausePressed: () => false, forfeitPressed: () => false } };
  const choice = difficultyChoice(game.run);
  prepareSnapshot(game, {});
  game.run.snapshot.request();
  game.askDifficulty();
  choice.cancel();
  assert.equal(menu.campaign.canResumeCampaign(), true);
  assert.equal(data.get(combatKey), oldRun);
  assert.equal(game.run.snapshot.enabled, true);
  const { combatSave } = game.profile.campaign;
  const clear = combatSave.clear.bind(combatSave);
  combatSave.clear = () => {
    assert.equal(game.run.snapshot.enabled, false);
    clear();
  };
  game.scene = { restart() {} };
  game.askDifficulty();
  choice.pick('normal');
  game.settingsOpen = true;
  game.update(0, 16);
  game.run.snapshot.write();
  assert.equal(data.has(combatKey), false);
  assert.equal(menu.campaign.canResumeCampaign(), false);
});

test('открытый магазин не начисляет награду дважды, «В бой» сохраняет улучшения', async () => {
  const data = new Map([[slotProgress('hard'), oldProgress], [difficultyKey, 'hard']]);
  const { GameSceneFactory: factory } = await loadGame(data);
  const [, , menu, game] = factory.scenes();
  game.profile.progressShop.bank(100);
  assert.equal(menu.campaign.progressSave.load().score, 1200);
  game.profile.progressShop.panel = { hide() {} };
  game.profile.progressShop.closeAndRestart();
  const saved = JSON.parse(data.get(slotProgress('hard')));
  assert.equal(saved.awaitingShop, false);
  assert.equal(saved.score, 1200);
  assert.equal(saved.damage, 3);
  assert.equal(data.get(difficultyKey), 'hard');
  assert.equal(menu.campaign.canResumeCampaign(), false);
});

test('старый прогресс без отчёта открывает магазин, новая игра стирает только свою ступень', async () => {
  const data = new Map([
    [slotProgress('normal'), oldProgress],
    [slotProgress('veteran'), oldProgress],
  ]);
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  const old = campaign.progressSave.load();
  assert.equal(old.defeatReport, null);
  assert.equal(old.reportOpen, false);
  assert.equal(old.recordWave, 0);
  assert.equal(old.previousRun, null);

  const { RunStats } = await load('./src/scenes/RunStats.ts');
  const stats = new RunStats();
  stats.noteKill('assault');
  const report = stats.buildReport({
    victory: false,
    forfeit: false,
    difficulty: 'normal',
    wave: 4,
    score: 40,
    coins: 3,
    hp: 0,
    recordWave: 0,
    bestScore: 0,
    build: [],
    ownedAbilities: [],
    laserOwned: false,
    previous: null,
  });
  const shop = GameSceneFactory.scenes()[3].profile.progressShop;
  shop.bank(40);
  shop.storeReport(report);
  const saved = JSON.parse(data.get(slotProgress('normal')));
  assert.equal(saved.reportOpen, true);
  assert.equal(saved.defeatReport.wave, 4);
  assert.equal(saved.recordWave, 4);
  assert.equal(saved.bestScore, 40);
  assert.equal(saved.previousRun.kills, 1);

  const again = GameSceneFactory.scenes()[2].campaign.progressSave.load();
  assert.equal(again.defeatReport.kills, 1);
  assert.equal(again.reportOpen, true);
  shop.closeReport();
  assert.equal(JSON.parse(data.get(slotProgress('normal'))).reportOpen, false);

  campaign.startNewCampaign('normal');
  const cleared = JSON.parse(data.get(slotProgress('normal')));
  assert.equal(cleared.defeatReport, null);
  assert.equal(cleared.recordWave, 0);
  assert.equal(cleared.previousRun, null);
  assert.equal(JSON.parse(data.get(slotProgress('veteran'))).score, 1200);
});

test('старая партия без поля статистики начинает с нулей', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const { GameSceneFactory } = await loadGame(data);
  const saved = GameSceneFactory.scenes()[2].campaign.combatSave.load();
  assert.equal(saved.stats.kills, 0);
  assert.equal(saved.stats.fightMs, 0);
  saved.stats.kills = 2;
  GameSceneFactory.scenes()[2].campaign.combatSave.save(saved);
  const again = GameSceneFactory.scenes()[2].campaign.combatSave.load();
  assert.equal(again.stats.kills, 2);
});

test('старый прогресс начинает с узкой полосы напалма и сохраняет купленную ширину', async () => {
  const data = new Map([[progressKey, oldProgress]]);
  const { GameSceneFactory, WavePurchases } = await loadGame(data);
  const shop = GameSceneFactory.scenes()[3].profile.progressShop;
  assert.equal(shop.progress.napalmWidth, 0);
  let view;
  shop.panel = { show(v) { view = v; }, refresh(v) { view = v; } };
  shop.open(new WavePurchases());
  view.tabs.find(tab => tab.id === 'napalm').cards[3].buy();
  const restored = GameSceneFactory.scenes()[3].profile.progressShop.progress;
  assert.equal(restored.napalmWidth, 1);
  assert.equal(restored.score, 700);
});

test('старый прогресс получает независимые авторежимы только после оплаты', async () => {
  const data = new Map([[progressKey, JSON.stringify({ ...JSON.parse(oldProgress), score: 80500 })]]);
  const { GameSceneFactory, WavePurchases } = await loadGame(data);
  const [, , , game] = GameSceneFactory.scenes();
  const shop = game.profile.progressShop;
  let view;
  shop.panel = { show(v) { view = v; }, refresh(v) { view = v; } };
  shop.open(new WavePurchases());
  assert.equal(shop.progress.pushCooldown, 0);
  view.tabs.find(tab => tab.id === 'push').cards[0].buy();
  for (const id of ['emp', 'nuclear', 'push', 'napalm']) {
    assert.equal(shop.autoApplyOwned(id), false);
    assert.equal(shop.autoApplyEnabled(id), false);
    const card = view.tabs.find(tab => tab.id === id).cards.at(-1);
    const before = shop.progress.score;
    card.buy();
    card.buy();
    assert.equal(shop.progress.score, before - 20000);
    assert.equal(shop.autoApplyEnabled(id), true);
  }
  shop.toggleAutoApply('emp');
  shop.toggleAutoApply('push');
  const [, , , next] = GameSceneFactory.scenes();
  const restored = next.profile.progressShop;
  assert.equal(restored.autoApplyOwned('emp'), true);
  assert.equal(restored.autoApplyEnabled('emp'), false);
  assert.equal(restored.autoApplyEnabled('nuclear'), true);
  assert.equal(restored.autoApplyOwned('push'), true);
  assert.equal(restored.autoApplyEnabled('napalm'), true);
  assert.equal(restored.progress.pushCooldown, 1);
  assert.equal(restored.autoApplyEnabled('push'), false);
  assert.equal(restored.progress.score, 0);
});

test('в новом дебаге все три режима включены, после загрузки выключатели сохраняют выбор', async () => {
  const data = new Map();
  const { GameSceneFactory: factory, ABILITY_IDS } = await loadGame(data, true);
  const [, , , game] = factory.scenes();
  const shop = game.profile.progressShop;
  assert.equal(shop.autoFireEnabled(), true);
  assert.equal(shop.autoAimEnabled(), true);
  assert.equal(shop.autoShopEnabled(), true);
  const run = game.profile.campaign.combatSave.load();
  for (const id of ABILITY_IDS) {
    assert.equal(run.shop[id], true, id);
    assert.equal(shop.autoApplyOwned(id), true, id);
    assert.equal(shop.autoApplyEnabled(id), false, id);
  }
  shop.toggleAutoApply('emp');
  shop.toggleAutoApply('push');
  shop.toggleAutoAim();
  shop.toggleAutoShop();
  const [, , , reloaded] = factory.scenes();
  assert.equal(reloaded.profile.progressShop.autoApplyEnabled('emp'), true);
  assert.equal(reloaded.profile.progressShop.autoApplyEnabled('nuclear'), false);
  assert.equal(reloaded.profile.progressShop.autoApplyEnabled('push'), true);
  assert.equal(reloaded.profile.progressShop.autoFireEnabled(), true);
  assert.equal(reloaded.profile.progressShop.autoAimOwned(), true);
  assert.equal(reloaded.profile.progressShop.autoAimEnabled(), false);
  assert.equal(reloaded.profile.progressShop.autoShopOwned(), true);
  assert.equal(reloaded.profile.progressShop.autoShopEnabled(), false);
  assert.equal(data.has(progressKey), false);
});

test('сброс в дебаге сохраняет запас здоровья и не меняет обычный профиль', async () => {
  const player = new Map([
    [slotProgress('easy'), oldProgress],
    [slotCombat('easy'), oldRun],
    [difficultyKey, 'easy'],
    ['tank-penetration-tank-hp', '140'],
  ]);
  const data = new Map(player);
  data.set('tank-penetration-progress:debug:easy', JSON.stringify({
    ...JSON.parse(oldProgress), autoFire: true, autoFireOn: false,
  }));
  data.set('tank-penetration-combat:debug:easy', oldRun);
  data.set('tank-penetration-difficulty:debug', 'easy');
  data.set('tank-penetration-tank-hp:debug', '765');
  const { GameSceneFactory: factory } = await loadGame(data, true);
  const [, , menu, game] = factory.scenes();
  assert.equal(game.profile.progressShop.progress.damage, 3);
  assert.equal(game.profile.progressShop.autoFireEnabled(), false);
  assert.equal(game.profile.progressShop.autoAimEnabled(), true);
  assert.equal(game.profile.progressShop.autoShopEnabled(), true);
  assert.equal(menu.campaign.progressSave.load().score, 1200);
  game.profile.progressShop.toggleAutoAim();
  game.profile.progressShop.toggleAutoShop();
  menu.campaign.startNewCampaign('nightmare');
  assert.equal(game.profile.progressShop.isAwaitingShop(), false);
  assert.equal(game.profile.progressShop.progress.damage, 0);
  assert.equal(game.profile.progressShop.autoFireEnabled(), true);
  assert.equal(game.profile.progressShop.autoAimEnabled(), true);
  assert.equal(game.profile.progressShop.autoShopEnabled(), true);
  assert.deepEqual(JSON.parse(data.get('tank-penetration-progress:debug:nightmare')), menu.campaign.progressSave.load());
  assert.equal(data.get('tank-penetration-difficulty:debug'), 'nightmare');
  assert.equal(data.has('tank-penetration-combat:debug:nightmare'), false);
  assert.equal(data.get('tank-penetration-progress:debug:easy') !== undefined, true);
  assert.equal(game.profile.campaign.combatSave.load().hp, 765);
  for (const [key, value] of player) {
    assert.equal(data.get(key), value);
  }
});

// Сцена записывает настоящий магазин и бой. Волна и интерфейс обходятся без холста.
function abilityBattle({ GameSceneFactory, abilityCombat, combatBonuses, prepareSnapshot }, ground) {
  const [, , , game] = GameSceneFactory.scenes();
  game.run = {};
  game.registry = new Map();
  game.run.player = { health: 100, isGameOver: false, restoreHealth(hp) { this.health = hp; } };
  game.run.hud = { setBalance() {}, setCoins() {}, setHaste() {}, setTankStats() {} };
  game.profile.waves.capture = () => ({ wave: 4, phase: 'combat', spawned: 0, enemies: [] });
  game.profile.waves.resumeCombat = () => {};
  const bonuses = combatBonuses(game.profile.campaign.progressSave.load());
  game.run.shop = new game.profile.Shop(game, game.run.hud, {}, {}, bonuses,
    () => {}, () => {}, () => {}, class {});
  game.run.clock = { setMode() {} };
  const { combat, sounds, holds, keys } = abilityCombat(game.profile, game.run.shop.purchases, bonuses);
  game.run.combat = combat;
  game.run.ground = ground;
  prepareSnapshot(game, bonuses);
  return { game, abilities: combat.abilities, sounds, holds, keys };
}

test('ориентиры старой партии целы, пень переживает загрузку и повторную запись', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const fixture = await loadGame(data);
  const { Landmarks } = await load('./src/systems/combat/Landmarks.ts');
  function resume() {
    const { game } = abilityBattle(fixture);
    game.run.landmarks = new Landmarks(() => {});
    fixture.prepareSnapshot(game, {});
    game.continueRun(game.profile.campaign.combatSave.load());
    return game;
  }
  const game = resume();
  assert.deepEqual(game.run.landmarks.capture(), {});
  game.run.combat.callbacks.onFieldImpact = game.run.landmarks.impact;
  game.run.combat.enemies.getChildren().length = 0;
  game.run.combat.blastEnemies(716, 132, 30, 1);
  game.run.snapshot.write();
  const next = resume();
  assert.deepEqual(next.run.landmarks.capture(), { tree: 1 });
  next.run.landmarks.impact({ kind: 'fire', x: 716, y: 132, radius: 10 });
  next.run.landmarks.impact({ kind: 'blast', x: 1080, y: 132, radius: 30 });
  assert.deepEqual(next.run.landmarks.capture(), { tree: 2, signpost: 1 });
  next.run.landmarks.impact({ kind: 'fire', x: 1188, y: 110, radius: 10 });
  next.run.landmarks.impact({ kind: 'blast', x: 290, y: 482, radius: 30 });
  next.run.landmarks.impact({ kind: 'blast', x: 1120, y: 450, radius: 30 });
  next.run.landmarks.impact({ kind: 'blast', x: 620, y: 520, radius: 20 });
  next.run.landmarks.impact({ kind: 'blast', x: 286, y: 598, radius: 16 });
  assert.equal(next.run.landmarks.capture().shrub, undefined);
  next.run.landmarks.impact({ kind: 'fire', x: 666, y: 502, radius: 40 });
  next.run.snapshot.write();
  const restored = resume();
  const damaged = { tree: 2, signpost: 1, crates: 1, woodpile: 1, cart: 1, bricks: 1, shrub: 1, stones: 1 };
  assert.deepEqual(restored.run.landmarks.capture(), damaged);
  restored.run.landmarks.impact({ kind: 'fire', x: 286, y: 598, radius: 20 });
  restored.run.landmarks.impact({ kind: 'blast', x: 1188, y: 110, radius: 30 });
  restored.run.landmarks.impact({ kind: 'blast', x: 1120, y: 450, radius: 30 });
  restored.run.snapshot.write();
  assert.deepEqual(resume().run.landmarks.capture(), { ...damaged, crates: 2, cart: 2 });
  const saved = JSON.parse(data.get(combatKey));
  saved.landmarks = { tree: 2, wall: 2, bush: '1', unknown: 1 };
  data.set(combatKey, JSON.stringify(saved));
  assert.deepEqual(resume().run.landmarks.capture(), { tree: 2 });
  restored.profile.campaign.resume('sandbox');
  restored.run.landmarks = undefined;
  fixture.prepareSnapshot(restored, {});
  restored.run.snapshot.write();
  assert.equal('landmarks' in JSON.parse(data.get(slotCombat('sandbox'))), false);
  assert.deepEqual(JSON.parse(data.get(combatKey)).landmarks, saved.landmarks);
});

test('старая партия без гильз, повторная запись, предел и отдельная песочница', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const fixture = await loadGame(data);
  function resume() {
    const { game } = abilityBattle(fixture);
    let count;
    game.run.base = { capture: () => count, restore(n) { count = n; } };
    fixture.prepareSnapshot(game, {});
    game.continueRun(game.profile.campaign.combatSave.load());
    return game;
  }
  const game = resume();
  assert.equal(game.run.base.capture(), 0);
  game.run.base.restore(5);
  game.run.snapshot.write();
  const next = resume();
  assert.equal(next.run.base.capture(), 5);
  next.run.snapshot.write();
  const saved = JSON.parse(data.get(combatKey));
  assert.equal(saved.baseCasings, 5);
  data.set(combatKey, JSON.stringify({ ...saved, baseCasings: 999 }));
  assert.equal(resume().run.base.capture(), 8);
  next.profile.campaign.resume('sandbox');
  next.run.base = undefined;
  fixture.prepareSnapshot(next, {});
  next.run.snapshot.write();
  assert.equal('baseCasings' in JSON.parse(data.get(slotCombat('sandbox'))), false);
});

test('старая партия получает чистую землю, три вида следов переживают повторную запись', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const fixture = await loadGame(data);
  const { GroundDamage } = fixture;
  const ground = new GroundDamage(() => {});
  const { game } = abilityBattle(fixture, ground);
  game.continueRun(game.profile.campaign.combatSave.load());
  assert.deepEqual(ground.capture(), []);
  ground.stamp('shell', 900, 130);
  ground.stamp('fire', 360, 400);
  ground.trample(800, 200);
  game.run.snapshot.write();
  const saved = JSON.parse(data.get(combatKey));
  assert.deepEqual(saved.ground, ground.capture());
  assert.ok(saved.ground.length > 0);
  const restored = new GroundDamage(() => {});
  const next = abilityBattle(fixture, restored).game;
  next.continueRun(next.profile.campaign.combatSave.load());
  next.run.snapshot.write();
  assert.deepEqual(restored.capture(), saved.ground);
  assert.deepEqual(JSON.parse(data.get(combatKey)).ground, saved.ground);

  next.profile.campaign.resume('sandbox');
  next.run.ground = fixture.createGroundMarks(next, true);
  fixture.prepareSnapshot(next, {});
  next.run.snapshot.write();
  assert.equal('ground' in JSON.parse(data.get(slotCombat('sandbox'))), false);
  assert.deepEqual(JSON.parse(data.get(combatKey)).ground, saved.ground);
});

test('v1 без empCooldownMs даёт готовый ЭМИ, загрузка во время вспышки возвращает только откат', async () => {
  const old = JSON.parse(oldRun);
  Object.assign(old.shop, { emp: true, empCooldown: 1 });
  const data = new Map([
    [combatKey, JSON.stringify(old)],
    [progressKey, JSON.stringify({ version: 1, empCooldown: 2 })],
  ]);
  const fixture = await loadGame(data);
  const first = abilityBattle(fixture);
  const saved = first.game.profile.campaign.combatSave.load();
  assert.equal(saved.empCooldownMs, 0);
  first.game.continueRun(saved);
  first.abilities.request('emp');
  first.abilities.tick(0, true);
  first.abilities.tick(123.75, true);
  assert.deepEqual(first.sounds, ['descent']);
  assert.deepEqual(first.holds, []);
  first.game.run.snapshot.write();
  const raw = JSON.parse(data.get(combatKey));
  assert.equal(raw.version, 1);
  assert.equal(raw.empCooldownMs, 176876);
  assert.equal(raw.shop.empCooldown, 1);

  const next = abilityBattle(fixture);
  next.game.continueRun(next.game.profile.campaign.combatSave.load());
  assert.deepEqual(next.abilities.status('emp'), { owned: true, remainingMs: 176876, durationMs: 177000 });
  next.abilities.request('emp');
  next.abilities.tick(1, true);
  next.abilities.tick(176875, true);
  assert.equal(next.abilities.status('emp').remainingMs, 0);
  assert.deepEqual(next.sounds, []);
  assert.deepEqual(next.holds, []);
});

test('загрузка ограничивает откат ЭМИ покупками обоих магазинов и сохраняет остальные таймеры', async () => {
  const old = JSON.parse(oldRun);
  Object.assign(old.shop, { emp: true, empCooldown: 4 });
  const timers = {
    artilleryCooldownMs: 101, minesCooldownMs: 202, nuclearCooldownMs: 303, ionCooldownMs: 404,
    wallCooldownMs: 505, bomberCooldownMs: 606, flameCooldownMs: 707, pushCooldownMs: 808, napalmCooldownMs: 909,
  };
  const data = new Map([
    [combatKey, JSON.stringify({ ...old, ...timers, empCooldownMs: 180000 })],
    [progressKey, JSON.stringify({ version: 1, empCooldown: 2 })],
  ]);
  const fixture = await loadGame(data);
  const { game, abilities } = abilityBattle(fixture);
  game.continueRun(game.profile.campaign.combatSave.load());
  assert.deepEqual(abilities.status('emp'), { owned: true, remainingMs: 174000, durationMs: 174000 });
  for (const id of fixture.ABILITY_IDS) {
    if (id !== 'emp') assert.equal(abilities.status(id).remainingMs, timers[id + 'CooldownMs'], id);
  }
  game.run.snapshot.write();
  const raw = JSON.parse(data.get(combatKey));
  assert.equal(raw.empCooldownMs, 174000);
  for (const [key, ms] of Object.entries(timers)) assert.equal(raw[key], ms, key);
});

test('старое сохранение без напалма принимает покупку, уровни и остаток отката', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const fixture = await loadGame(data);
  const first = abilityBattle(fixture);
  first.game.continueRun(first.game.profile.campaign.combatSave.load());
  assert.deepEqual(first.abilities.status('napalm'), { owned: false, remainingMs: 0, durationMs: 90000 });
  Object.assign(first.game.run.shop.purchases, {
    napalmOwned: true, napalmCooldownLevel: 7, napalmDurationLevel: 5, napalmDamageLevel: 11,
  });
  first.abilities.setCooldown('napalm', 23456);
  first.game.run.snapshot.write();
  const next = abilityBattle(fixture);
  next.game.continueRun(next.game.profile.campaign.combatSave.load());
  assert.deepEqual(next.abilities.status('napalm'), { owned: true, remainingMs: 23456, durationMs: 83000 });
  assert.equal(next.game.run.shop.purchases.napalmDurationLevel, 5);
  assert.equal(next.game.run.shop.purchases.napalmDamageLevel, 11);
});

test('старая запись без порядка способностей читает ABILITY_IDS, новая хранит порядок покупки', async () => {
  const old = JSON.parse(oldRun);
  Object.assign(old.shop, { artillery: true, napalm: true });
  const data = new Map([[combatKey, JSON.stringify(old)]]);
  const fixture = await loadGame(data);
  const first = abilityBattle(fixture);
  first.game.continueRun(first.game.profile.campaign.combatSave.load());
  assert.deepEqual(first.abilities.ownedOrder(), ['artillery', 'napalm']);
  first.game.run.shop.purchases.abilityOrder = ['napalm', 'artillery'];
  first.game.run.snapshot.write();
  const raw = JSON.parse(data.get(combatKey));
  assert.deepEqual(raw.shop.abilityOrder, ['napalm', 'artillery']);
  const next = abilityBattle(fixture);
  next.game.continueRun(next.game.profile.campaign.combatSave.load());
  assert.deepEqual(next.abilities.ownedOrder(), ['napalm', 'artillery']);
  next.game.run.snapshot.write();
  assert.deepEqual(JSON.parse(data.get(combatKey)).shop.abilityOrder, ['napalm', 'artillery']);
});

test('покупка импульса и откат проходят через снимок, старая запись не выдаёт покупку', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const fixture = await loadGame(data);
  const first = abilityBattle(fixture);
  first.game.continueRun(first.game.profile.campaign.combatSave.load());
  assert.deepEqual(first.abilities.status('push'), { owned: false, remainingMs: 0, durationMs: 180_000 });
  first.game.run.shop.purchases.pushOwned = true;
  first.game.run.shop.purchases.pushCooldownLevel = 7;
  first.abilities.setCooldown('push', 23456);
  first.game.run.snapshot.write();
  const next = abilityBattle(fixture);
  next.game.continueRun(next.game.profile.campaign.combatSave.load());
  assert.deepEqual(next.abilities.status('push'), { owned: true, remainingMs: 23456, durationMs: 173_000 });
});

test('старая дебаг-партия получает импульс при продолжении и сохраняет остаток отката', async () => {
  const debugKey = 'tank-penetration-combat:debug:normal';
  const data = new Map([[debugKey, oldRun]]);
  const fixture = await loadGame(data, true);
  const first = abilityBattle(fixture);
  // Сцена теста обходится без спрайтов уже установленной дебаг-техники.
  Object.assign(first.game.run.shop.purchases, { laser: {}, flame: {}, salvo: {} });
  first.game.continueRun(first.game.profile.campaign.combatSave.load());
  assert.deepEqual(first.abilities.status('push'), { owned: true, remainingMs: 0, durationMs: 180_000 });
  first.abilities.setCooldown('push', 23456);
  first.game.run.snapshot.write();
  const next = abilityBattle(fixture);
  Object.assign(next.game.run.shop.purchases, { laser: {}, flame: {}, salvo: {} });
  next.game.continueRun(next.game.profile.campaign.combatSave.load());
  assert.deepEqual(next.abilities.status('push'), { owned: true, remainingMs: 23456, durationMs: 180_000 });
});

test('двойное нажатие в дебаге записывает нулевой откат ЭМИ только в свой профиль', async t => {
  const data = new Map([[combatKey, oldRun]]);
  const { game, abilities, keys, sounds, holds } = abilityBattle(await loadGame(data, true));
  game.run.shop.purchases.empOwned = true;
  abilities.setCooldown('emp', 5000);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const [time, remaining] of [[0, 5000], [401, 5000], [801, 0]]) {
    now = time;
    keys.get(49).justDown = true;
    abilities.tick(0, true);
    assert.equal(abilities.status('emp').remainingMs, remaining);
  }
  game.run.snapshot.write();
  assert.equal(JSON.parse(data.get('tank-penetration-combat:debug:normal')).empCooldownMs, 0);
  assert.equal(game.profile.campaign.combatSave.load().empCooldownMs, 0);
  assert.equal(data.get(combatKey), oldRun);
  assert.deepEqual(sounds, []);
  assert.deepEqual(holds, []);
});

async function battle(count, debug = false, progress = {}) {
  const key = debug ? 'tank-penetration-combat:debug:normal' : combatKey;
  const data = new Map([[key, oldRun]]);
  const { prepareCombat, soldier } = await loadGame(data, debug);
  const units = Array.from({ length: count }, (_, i) => soldier(i));
  const game = prepareCombat(units, JSON.parse(oldRun).shop, progress);
  // Собираем все снимки, иначе следующая автозапись может скрыть ошибку в первом.
  const writes = [];
  const setItem = localStorage.setItem;
  localStorage.setItem = (name, value) => {
    if (name === key) writes.push(JSON.parse(value));
    setItem(name, value);
  };
  return { game, units, data, writes };
}

test('обычное попадание и луч выбирают звук по признаку техники, атомный удар звучит отдельно', async () => {
  const { game, units } = await battle(5);
  const { combat } = game.run;
  const sounds = [];
  combat.effects = {
    infantryDeath: { play: () => sounds.push('крик') },
    vehicleExplosion: { play: () => sounds.push('взрыв') },
  };
  // Достаточно признака техники даже у вида, которого бой не знает.
  units[1].mechanical = () => true;
  units[2].mechanical = () => true;
  combat.hurtEnemy(units[0], 1);
  combat.hurtEnemy(units[1], 1);
  combat.hurtIon(units[2], 0.5);
  combat.hurtIon(units[3], 0.5);
  combat.hurtIon(units[1], 0.5);
  combat.detonateNuclear();
  assert.deepEqual(sounds, ['крик', 'взрыв', 'взрыв', 'крик']);
  assert.ok(units.every(unit => unit.outOfCombat));
});

test('дошедший до базы с полным здоровьем выбывает из волны и снимка без награды', async () => {
  const { game, units: [unit] } = await battle(1);
  const { combat } = game.run;
  const { waves } = game.profile;
  waves.remainingToSpawn = 0;
  unit.reachesBase = true;
  combat.wall = { up: () => true };
  combat.hitBase(unit);
  combat.hurtEnemy(unit, 1);
  assert.equal(unit.hp, 1);
  assert.equal(unit.outOfCombat, true);
  assert.deepEqual(waves.capture().enemies, []);
  waves.tick();
  assert.equal(waves.capture().phase, 'shop');
  assert.equal(game.run.wallet.score, 0);
  assert.equal(game.run.wallet.getCoins(), 0);
});

test('массовый урон до update даёт один снимок с наградами, живыми и очередью', async () => {
  const { game, units, writes } = await battle(3, false, { points: 2, coins: 1 });
  const [first, second, survivor] = units;
  // Изменение прогресса после старта не меняет награды уже собранного боя.
  Object.assign(game.profile.campaign.progressSave.load(), { points: 0, coins: 0 });
  const blast = { x: 510, y: 320 };
  const order = [];
  const reward = game.run.combat.callbacks.onKill;
  game.run.combat.callbacks.onKill = (...args) => {
    order.push(units.filter(unit => unit.outOfCombat).length);
    reward(...args);
  };
  game.run.combat.hurtEnemy(first, 1, false, blast);
  game.run.combat.hurtIon(second, 0.5);
  game.run.combat.hurtEnemy(first, 1);
  assert.deepEqual(order, [1, 2]);
  assert.equal(first.blastAt, blast);
  assert.equal(second.angle, 0.5);
  assert.equal(writes.length, 0);
  game.update(0, 16);
  assert.equal(writes.length, 1);
  const [snapshot] = writes;
  assert.equal(snapshot.score, 24);
  assert.equal(snapshot.coins, 4);
  assert.equal(snapshot.spawned, 3);
  assert.deepEqual(snapshot.enemies, [
    { kind: 'assault', x: survivor.x, y: survivor.y, hp: 1, pace: 1, slot: 2 },
  ]);

  const saved = game.profile.campaign.combatSave.load();
  const queued = [];
  game.time.delayedCall = (_delay, fn) => queued.push(fn);
  units.length = 0;
  game.profile.waves.resumeCombat(saved.wave, saved.spawned, saved.enemies);
  assert.deepEqual(game.profile.waves.capture().enemies, snapshot.enemies);
  const slots = [];
  game.profile.waves.spawnEnemy = slot => slots.push(slot);
  queued.forEach(fn => fn());
  assert.deepEqual(slots, [3, 4]);
});

test('атомный удар, урон базе, зачистка и автозапись дают один снимок магазина', async () => {
  const { game, units, writes } = await battle(5);
  const reward = game.run.combat.callbacks.onKill;
  let killed = 0;
  game.run.combat.callbacks.onKill = (...args) => {
    assert.equal(units[killed++].outOfCombat, true);
    reward(...args);
  };
  game.run.snapshot.advance(400);
  game.updateFrame = () => {
    game.run.combat.detonateNuclear();
    game.onBaseHit(5);
    game.profile.waves.tick();
    assert.equal(writes.length, 0);
  };
  game.update(0, 16);
  assert.ok(units.every(unit => unit.outOfCombat));
  assert.equal(writes.length, 1);
  const [snapshot] = writes;
  assert.equal(snapshot.phase, 'shop');
  assert.equal(snapshot.hp, 95);
  assert.equal(snapshot.score, 50);
  assert.equal(snapshot.coins, 5);
  assert.deepEqual(snapshot.enemies, []);
});

async function waveResultBattle(data, slot = 'normal', debug = false) {
  const { prepareCombat, prepareSnapshot } = await loadGame(data, debug);
  const { RunStats } = await load('./src/scenes/RunStats.ts');
  return () => {
    const game = prepareCombat([], JSON.parse(oldRun).shop);
    const { run, profile } = game;
    profile.campaign.resume(slot);
    profile.waves.onWaveCleared = () => game.onWaveCleared();
    game.settingsOpen = false;
    run.stats = new RunStats();
    run.player.restoreHealth = hp => { run.player.health = hp; };
    Object.assign(run.shop, {
      restore() {}, syncTankStats() {}, dismiss() {},
      open() { this.shopOpen = true; },
    });
    Object.assign(run.combat, {
      setFlameCooldown() {}, restoreMines() {}, restoreFlameWall() {},
      nuclearCloudLeft: () => 3000, bomberBlastLeft: () => 4000,
    });
    run.combat.abilities.setCooldown = () => {};
    run.clock = { setMode() {} };
    run.hud.hideKeys = () => {};
    run.music = { stop() {} };
    run.fx = { stop() {} };
    prepareSnapshot(game, {});
    return game;
  };
}

test('восстановление дополняет историю покупок текущими слотами и пулемётом до первого кадра', async () => {
  const create = await waveResultBattle(new Map());
  const { run } = create();
  const saved = JSON.parse(oldRun);
  saved.shop.machineGun = true;
  saved.specializations = [{ id: 'armorPiercing', rank: 1 }, { id: 'doubleShot', rank: 2 }];
  saved.stats = { hadIncendiary: true };
  run.snapshot.restore(saved);
  const stats = run.stats.capture();
  assert.equal(stats.hadIncendiary, true);
  assert.equal(stats.hadPierce, true);
  assert.equal(stats.hadDouble, true);
  assert.equal(stats.mgOwned, true);
});

test('после повторного входа только новая панель может открыть магазин очков', async t => {
  const create = await waveResultBattle(new Map());
  const game = create();
  const { prepareResult } = await load('./tests/gameFixture.mjs');
  const { run, profile } = game;
  const shops = t.mock.method(profile.progressShop, 'open', () => {});
  const views = [];
  run.report.show = view => views.push(view);
  run.report.applyLanguage = view => views.push(view);
  run.wallet.score = 12;
  const old = run.result;
  old.finish('forfeit');
  assert.equal(profile.progressShop.defeatReport().forfeit, true);
  assert.equal(views.length, 0);
  old.shutdown();
  prepareResult(game);
  old.openResult();
  old.toggleLiveStats();
  assert.equal(views.length, 0);
  game.continueRun(null);
  assert.equal(views.length, 1);
  old.pressReport();
  old.applyLanguage();
  assert.equal(profile.progressShop.isReportOpen(), true);
  assert.equal(shops.mock.callCount(), 0);
  run.wallet.score = 0;
  run.result.applyLanguage();
  assert.deepEqual(views, [views[0], views[0]]);
  run.result.pressReport();
  run.result.pressReport();
  assert.equal(profile.progressShop.isReportOpen(), false);
  assert.equal(shops.mock.callCount(), 1);
  assert.equal(profile.progressShop.progress.score, 12);
});

test('старый прогресс без отчёта сразу возвращает в магазин очков', async t => {
  const create = await waveResultBattle(new Map([[progressKey, oldProgress]]));
  const game = create();
  const shops = t.mock.method(game.profile.progressShop, 'open', () => {});
  game.run.report.show = () => assert.fail('Нет сохранённого отчёта');
  game.continueRun(null);
  assert.equal(shops.mock.callCount(), 1);
  assert.equal(game.run.snapshot.enabled, false);
  assert.equal(game.profile.progressShop.progress.score, 1200);
});

test('баннер дебага читает новую настройку, старая запись боя фиксирует её до сброса', async () => {
  const data = new Map();
  const start = await waveResultBattle(data, 'normal', true);
  const game = start();
  const { waves, campaign } = game.profile;
  const factory = waves.enemyWaves;
  waves.wave = 6;
  waves.beginNextWave();
  game.run.snapshot.write();
  const banner = campaign.combatSave.load();
  assert.equal(banner.waveLikeGame, undefined);
  factory.toggleGameWaves();
  const next = start();
  next.continueRun(next.profile.campaign.combatSave.load());
  assert.equal(next.profile.waves.remainingToSpawn, factory.count(7));
  factory.toggleGameWaves();
  assert.equal(factory.likeGameWaves(), false);

  campaign.combatSave.save({ ...banner, spawned: 1 });
  const legacy = start();
  legacy.continueRun(legacy.profile.campaign.combatSave.load());
  factory.toggleGameWaves();
  legacy.run.snapshot.write();
  assert.equal(campaign.combatSave.load().waveLikeGame, false);
  const restored = start();
  restored.continueRun(restored.profile.campaign.combatSave.load());
  assert.equal(factory.likeGameWaves(), false);
  restored.profile.waves.reset();
  assert.equal(factory.likeGameWaves(), true);
});

for (const [wave, likeGame] of [[7, false], [7, true], [20, true]]) {
  test(`дебаг после смены режима сохраняет очередь волны ${wave}, игровые волны — ${likeGame}`, async () => {
    const data = new Map();
    const start = await waveResultBattle(data, 'sandbox', true);
    const game = start();
    const { waves } = game.profile;
    const factory = waves.enemyWaves;
    if (likeGame) factory.toggleGameWaves();
    const timers = [];
    game.time.delayedCall = (_, fn) => timers.push(fn);
    const tail = [];
    waves.spawnEnemy = slot => tail.push([slot, factory.kindAt(wave, slot), factory.rewardAt(wave, slot)]);
    waves.wave = wave - 1;
    waves.beginNextWave();
    timers.shift()(); // Баннер
    timers.shift()(); // Первый враг уже вышел и погиб.
    tail.length = 0;
    factory.toggleGameWaves();
    game.run.snapshot.write();
    timers.forEach(fn => fn());

    const next = start();
    const resumed = next.profile.waves;
    const actual = [];
    const queued = [];
    next.time.delayedCall = (_, fn) => queued.push(fn);
    resumed.spawnEnemy = slot => actual.push([slot, factory.kindAt(resumed.wave, slot), factory.rewardAt(resumed.wave, slot)]);
    next.continueRun(next.profile.campaign.combatSave.load());
    assert.equal(resumed.wave, wave);
    assert.equal(resumed.capture().spawned, 1);
    queued.forEach(fn => fn());
    assert.deepEqual(actual, tail);
    assert.equal(factory.likeGameWaves(), likeGame);
    resumed.beginNextWave();
    assert.equal(factory.likeGameWaves(), !likeGame);
  });
}

for (const [wave, result] of [[4, 'магазин'], [10, 'выбор'], [50, 'победа']]) {
  test(`зачистка до и после таймера эффектов — ${result}`, async () => {
    const data = new Map();
    const slot = wave === 50 ? 'sandbox' : 'normal';
    const key = slotCombat(slot);
    const create = await waveResultBattle(data, slot);
    const game = create();
    const { waves } = game.profile;
    waves.wave = wave;
    waves.remainingToSpawn = 0;
    game.run.stats.restore({ clearedWaves: wave - 1 });
    const timers = [];
    game.time.delayedCall = (ms, fn) => timers.push({ ms, fn });
    waves.tick();
    waves.tick();
    game.run.snapshot.endFrame();
    const before = data.get(key);
    assert.equal(JSON.parse(before).phase, 'shop');
    assert.deepEqual(timers.map(timer => timer.ms), [4000]);
    assert.ok(!game.run.shop.shopOpen && !game.run.choice.isOpen() && !game.run.result.finished);
    timers[0].fn();

    function check(scene) {
      assert.equal(scene.run.stats.capture().clearedWaves, wave);
      assert.equal(Boolean(scene.run.shop.shopOpen), wave === 4);
      assert.equal(scene.run.choice.isOpen(), wave === 10);
      assert.equal(Boolean(scene.run.result.finished), wave === 50);
    }
    check(game);
    if (wave === 50) {
      // Победа заменяет снимок партии отчётом в прогрессе.
      assert.equal(data.has(key), false);
      assert.equal(create().profile.progressShop.defeatReport().clearedWaves, wave);
      data.delete(slotProgress(slot));
    }
    for (const raw of wave === 50 ? [before] : [before, data.get(key)]) {
      data.set(key, raw);
      const next = create();
      next.continueRun(next.profile.campaign.combatSave.load());
      check(next);
      if (wave === 50) {
        assert.equal(create().profile.progressShop.defeatReport().victory, true);
      } else {
        next.run.snapshot.write();
        const again = create();
        again.continueRun(again.profile.campaign.combatSave.load());
        check(again);
      }
    }
  });
}

test('загрузка старого магазина без статистики не добавляет зачистку', async () => {
  const data = new Map([[combatKey, JSON.stringify({ ...JSON.parse(oldRun), phase: 'shop' })]]);
  const create = await waveResultBattle(data);
  for (let i = 0; i < 2; i++) {
    const game = create();
    game.continueRun(game.profile.campaign.combatSave.load());
    assert.equal(game.run.shop.shopOpen, true);
    assert.equal(game.run.stats.capture().clearedWaves, 0);
    game.run.snapshot.write();
  }
});

test('ноль здоровья исключает цель из снимка и из старой записи v1 без spawned', async () => {
  const { game, units, data } = await battle(1);
  units[0].hp = 0;
  assert.deepEqual(game.profile.waves.capture().enemies, []);
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun), enemies: [{ kind: 'assault', x: 500, y: 300, hp: 0, pace: 1 }],
  }));
  const saved = game.profile.campaign.combatSave.load();
  assert.equal(saved.spawned, 1);
  assert.deepEqual(saved.enemies, []);
  assert.equal(saved.score, 100);
});

test('уход со страницы пишет награду сразу и снимает запрос кадра', async () => {
  const { game, units, writes } = await battle(1);
  game.run.combat.hurtEnemy(units[0], 1);
  game.run.snapshot.write();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].score, 10);
  assert.deepEqual(writes[0].enemies, []);
  game.update(0, 16);
  assert.equal(writes.length, 1);
});

test('гибель базы в том же кадре сохраняет очки и исключает запись боя', async () => {
  const { game, units, data, writes } = await battle(1);
  game.run.combat.hurtEnemy(units[0], 1);
  game.onBaseHit(100);
  game.update(0, 16);
  game.run.snapshot.write();
  assert.equal(data.has(combatKey), false);
  assert.equal(writes.length, 0);
  assert.equal(JSON.parse(data.get(progressKey)).score, 10);
});

test('пропуск в дебаге оплачивает живых и очередь один раз и сразу пишет следующую волну', async () => {
  const { game, units, writes } = await battle(2, true);
  game.run.combat.hurtEnemy(units[0], 1);
  game.profile.waves.skipToNext();
  game.update(0, 16);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].wave, 2);
  assert.equal(writes[0].phase, 'combat');
  assert.equal(writes[0].score, 30);
  assert.equal(writes[0].coins, 3);
  assert.deepEqual(writes[0].enemies, []);
});

test('ускорение старой партии сохраняется только в дебаге', async () => {
  for (const debug of [false, true]) {
    const key = debug ? 'tank-penetration-combat:debug:normal' : combatKey;
    const data = new Map([[key, JSON.stringify({ ...JSON.parse(oldRun), haste: 3 })]]);
    const { GameSceneFactory } = await loadGame(data, debug);
    const save = GameSceneFactory.scenes()[2].campaign.combatSave;
    const run = save.load();
    assert.equal(run.wave, 4);
    assert.equal(run.haste, debug ? 3 : 1);
    save.save(run);
    assert.equal(GameSceneFactory.scenes()[2].campaign.combatSave.load().haste, run.haste);
  }
});

test('сложность раздельно меняет здоровье, урон, цены и обе награды до бонусов', async () => {
  const { GameSceneFactory, difficultyHealth, difficultyDamage, difficultyPrice, difficultyReward, RunWallet } = await loadGame(new Map());
  const [, , { campaign }] = GameSceneFactory.scenes();
  for (const [id, hp, damage, price, reward] of [
    ['rookie', 75, 60, 80, 100], ['normal', 100, 100, 100, 100],
    ['veteran', 125, 130, 110, 125], ['nightmare', 150, 160, 125, 150],
    ['sandbox', 100, 100, 1, 100],
  ]) {
    campaign.startNewCampaign(id);
    assert.deepEqual([difficultyHealth(100), difficultyDamage(100), difficultyPrice(100)], [hp, damage, price]);
    assert.equal(difficultyDamage(0), 0);
    assert.equal(difficultyHealth(1), hp / 100);
    assert.equal(difficultyDamage(1), damage / 100);
    assert.equal(difficultyDamage(4), 4 * damage / 100);
    assert.equal(difficultyPrice(3), id === 'sandbox' ? 1 : 3 * price / 100);
    assert.equal(difficultyReward(1), reward / 100);
    const wallet = new RunWallet({ setCoins() {}, setBalance() {} }, { points: 3, coins: 5 }, () => {});
    wallet.reward(100, 200);
    assert.deepEqual([wallet.getCoins(), wallet.score], [reward + 5, reward * 2 + 3]);
    wallet.reward(1, 1);
    assert.deepEqual([wallet.getCoins(), wallet.score], [reward + 5 + reward / 100 + 5, reward * 2 + 3 + reward / 100 + 3]);
  }
});

test('дробное здоровье партии и врага переживает запись и повторное чтение', async () => {
  const data = new Map();
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    hp: 99.4,
    coins: 1.25,
    score: 2.5,
    enemies: [{ kind: 'assault', x: 640, y: 360, hp: 0.4, pace: 4 }],
  }));
  data.set(progressKey, JSON.stringify({ ...JSON.parse(oldProgress), score: 12.5 }));
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  const saved = campaign.combatSave.load();
  assert.equal(saved.hp, 99.4);
  assert.equal(saved.coins, 1.25);
  assert.equal(saved.score, 2.5);
  assert.equal(saved.enemies[0].hp, 0.4);
  assert.equal(campaign.progressSave.load().score, 12.5);
  campaign.combatSave.save(saved);
  campaign.progressSave.save(campaign.progressSave.load());
  const again = campaign.combatSave.load();
  assert.equal(again.hp, 99.4);
  assert.equal(again.coins, 1.25);
  assert.equal(again.score, 2.5);
  assert.equal(again.enemies[0].hp, 0.4);
  assert.equal(campaign.progressSave.load().score, 12.5);
});

test('кошелёк передаёт в HUD очки партии и сумму с запасом прогресса', async () => {
  const { RunWallet } = await loadGame(new Map());
  const painted = [];
  const wallet = new RunWallet(
    { setCoins() {}, setBalance(run, total) { painted.push([run, total]); } },
    { points: 0, coins: 0 },
    () => {},
    () => {},
    () => 80,
  );
  wallet.setBalance(0, 0);
  wallet.setBalance(25, 4);
  assert.deepEqual(painted, [[0, 80], [25, 105]]);
});

test('старая партия без специализаций, запись слотов и открытого выбора переживают повторное чтение', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const fixture = await loadGame(data);
  function resume() {
    const { game } = abilityBattle(fixture);
    game.continueRun(game.profile.campaign.combatSave.load());
    return game;
  }
  const first = resume();
  assert.deepEqual(first.run.specializations.capture(), {
    specializations: [null, null],
    specializationChoice: null,
    specializationPool: null,
    specializationAnsweredWave: null,
  });
  first.run.specializations.restore({
    specializations: [{ id: 'he', rank: 2 }, null],
    specializationChoice: { kind: 'pick', ids: ['crit'] },
  });
  first.run.snapshot.write();
  const saved = JSON.parse(data.get(combatKey));
  assert.deepEqual(saved.specializations, [{ id: 'he', rank: 2 }, null]);
  assert.deepEqual(saved.specializationChoice, { kind: 'pick', ids: ['crit'] });
  assert.deepEqual(saved.specializationPool, [
    'he', 'armorPiercing', 'incendiary', 'doubleShot', 'crit', 'cassette',
  ]);

  const next = resume();
  assert.deepEqual(next.run.specializations.owned(), [{ id: 'he', rank: 2 }]);
  assert.deepEqual(next.run.specializations.capture().specializationChoice, {
    kind: 'pick', ids: ['crit'],
  });
  next.run.snapshot.write();
  assert.deepEqual(JSON.parse(data.get(combatKey)).specializationChoice, saved.specializationChoice);

  next.run.specializations.restore({
    specializations: [{ id: 'he', rank: 2 }, { id: 'crit', rank: 1 }],
    specializationChoice: {
      kind: 'upgrade',
      cards: [
        { id: 'he', rank: 2, nextRank: 3 },
        { id: 'crit', rank: 1, nextRank: 2 },
      ],
    },
  });
  next.run.snapshot.write();
  const upgraded = resume();
  assert.deepEqual(upgraded.run.specializations.owned(), [
    { id: 'he', rank: 2 },
    { id: 'crit', rank: 1 },
  ]);
  assert.deepEqual(upgraded.run.specializations.capture().specializationChoice, {
    kind: 'upgrade',
    cards: [
      { id: 'he', rank: 2, nextRank: 3 },
      { id: 'crit', rank: 1, nextRank: 2 },
    ],
  });
});

test('устаревший открытый выбор не возвращает карточки вне текущего пула', async () => {
  const data = new Map([[combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    specializations: [null, null],
    specializationChoice: { kind: 'pick', ids: ['rapidFire', 'doubleShot', 'cassette'] },
  })]]);
  const fixture = await loadGame(data);
  const stale = fixture.GameSceneFactory.scenes()[3].profile.campaign.combatSave.load();
  assert.equal(stale.specializationChoice, null);

  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    specializations: [null, null],
    specializationChoice: { kind: 'pick', ids: ['he', 'armorPiercing', 'crit'] },
    specializationPool: ['he', 'armorPiercing'],
  }));
  const shifted = fixture.GameSceneFactory.scenes()[3].profile.campaign.combatSave.load();
  assert.equal(shifted.specializationChoice, null);

  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    specializations: [null, null],
    specializationChoice: { kind: 'pick', ids: ['he', 'armorPiercing', 'crit'] },
  }));
  const kept = fixture.GameSceneFactory.scenes()[3].profile.campaign.combatSave.load();
  assert.deepEqual(kept.specializationChoice, { kind: 'pick', ids: ['he', 'armorPiercing', 'crit'] });

  const { game } = abilityBattle(fixture);
  game.continueRun(kept);
  assert.deepEqual(game.run.specializations.pending(), {
    kind: 'pick', ids: ['he', 'armorPiercing', 'crit'],
  });
});

test('отказ от выбора переживает повторное чтение, старая запись без поля ещё не отвечала', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const fixture = await loadGame(data);
  const first = abilityBattle(fixture);
  first.game.continueRun(first.game.profile.campaign.combatSave.load());
  assert.equal(first.game.run.specializations.answeredWave(), null);
  first.game.run.specializations.markAnswered(10);
  first.game.run.snapshot.write();
  assert.equal(JSON.parse(data.get(combatKey)).specializationAnsweredWave, 10);

  const next = abilityBattle(fixture);
  next.game.continueRun(next.game.profile.campaign.combatSave.load());
  assert.equal(next.game.run.specializations.answeredWave(), 10);
  assert.equal(next.game.run.specializations.pending(), null);
  assert.deepEqual(next.game.run.specializations.owned(), []);
});

test('битая сборка не стирает партию, поражение уносит слоты, «В бой» начинает пустым', async () => {
  const data = new Map([[combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    specializations: [{ id: 'he', rank: 9 }, { id: 'armorPiercing', rank: 1 }],
    specializationChoice: { kind: 'pick', ids: ['cassette', 'missing'] },
  })]]);
  const fixture = await loadGame(data);
  const saved = fixture.GameSceneFactory.scenes()[3].profile.campaign.combatSave.load();
  assert.equal(saved.wave, 4);
  assert.deepEqual(saved.specializations, [null, { id: 'armorPiercing', rank: 1 }]);
  assert.equal(saved.specializationChoice, null);

  const run = await battle(1);
  run.game.run.specializations.restore({
    specializations: [{ id: 'crit', rank: 3 }, null],
    specializationChoice: { kind: 'pick', ids: ['he', 'armorPiercing'] },
  });
  run.game.run.snapshot.write();
  assert.deepEqual(JSON.parse(run.data.get(combatKey)).specializations, [{ id: 'crit', rank: 3 }, null]);
  run.game.run.combat.hurtEnemy(run.units[0], 1);
  run.game.onBaseHit(100);
  run.game.update(0, 16);
  run.game.run.snapshot.write();
  assert.equal(run.data.has(combatKey), false);

  const freshData = new Map();
  const fresh = abilityBattle(await loadGame(freshData));
  fresh.game.run.snapshot.write();
  assert.deepEqual(fresh.game.run.specializations.capture(), {
    specializations: [null, null],
    specializationChoice: null,
    specializationPool: null,
    specializationAnsweredWave: null,
  });
  assert.deepEqual(JSON.parse(freshData.get(combatKey)).specializations, [null, null]);
  assert.equal(JSON.parse(freshData.get(combatKey)).specializationChoice, null);
});

test('в дебаге сброс слотов очищает сборку и запись, обычную партию не трогает', async () => {
  const debugKey = 'tank-penetration-combat:debug:normal';
  const player = JSON.stringify({
    ...JSON.parse(oldRun),
    specializations: [{ id: 'he', rank: 1 }, null],
  });
  const data = new Map([
    [combatKey, player],
    [debugKey, JSON.stringify({
      ...JSON.parse(oldRun),
      specializations: [{ id: 'doubleShot', rank: 4 }, { id: 'crit', rank: 2 }],
      specializationChoice: {
        kind: 'upgrade',
        cards: [
          { id: 'doubleShot', rank: 4, nextRank: 5 },
          { id: 'crit', rank: 2, nextRank: 3 },
        ],
      },
    })],
  ]);
  const fixture = await loadGame(data, true);
  const first = abilityBattle(fixture);
  Object.assign(first.game.run.shop.purchases, { laser: {}, flame: {}, salvo: {} });
  first.game.continueRun(first.game.profile.campaign.combatSave.load());
  assert.deepEqual(first.game.run.specializations.owned(), [
    { id: 'doubleShot', rank: 4 },
    { id: 'crit', rank: 2 },
  ]);
  first.game.run.specializations.reset();
  first.game.run.snapshot.write();
  const next = abilityBattle(fixture);
  Object.assign(next.game.run.shop.purchases, { laser: {}, flame: {}, salvo: {} });
  next.game.continueRun(next.game.profile.campaign.combatSave.load());
  assert.deepEqual(next.game.run.specializations.capture(), {
    specializations: [null, null],
    specializationChoice: null,
    specializationPool: null,
    specializationAnsweredWave: null,
  });
  assert.equal(data.get(combatKey), player);
});

test('песочница сохраняется отдельно, на 50-й волне открывает победу вместо волны 51', async () => {
  const data = new Map([[slotCombat('hard'), oldRun], [difficultyKey, 'hard'], [slotProgress('hard'), oldProgress]]);
  const { GameSceneFactory, difficultyPrice, stubDefeatReport, prepareChoice, SpecializationBuild } = await loadGame(data);
  const [, , { campaign }, game] = GameSceneFactory.scenes();
  campaign.startNewCampaign('sandbox');
  const { waves, progressShop } = game.profile;
  assert.equal(progressShop.progress.score, 0);
  campaign.combatSave.save({ ...JSON.parse(oldRun), wave: 39 });
  assert.equal(campaign.combatSave.load().ground, undefined);
  assert.ok(campaign.canResumeCampaign('sandbox'));
  campaign.resume('hard');
  assert.equal(difficultyPrice(100), 200);
  assert.equal(progressShop.progress.score, 1200);
  assert.equal(campaign.combatSave.load().wave, 4);
  const [, , menu2] = GameSceneFactory.scenes();
  menu2.campaign.resume('sandbox');
  assert.equal(menu2.campaign.combatSave.load().wave, 39);
  assert.equal(difficultyPrice(100), 1);
  campaign.resume('sandbox');
  let shops = 0;
  game.run = {
    snapshot: { stop() {}, restore() {} }, wallet: { score: 250, getCoins: () => 0 },
    shop: { open: () => shops++, dismiss() {}, purchases: { ownedAbilities: () => [] } },
    hud: { hideKeys() {}, closeBuildCard() {} }, music: { stop() {} }, fx: { stop() {} },
    clock: { setMode() {} }, player: { isGameOver: false, health: 100 },
    stats: {
      buildReport(input) {
        return stubDefeatReport(input);
      },
    },
    report: { show() {}, hide() {} },
    specializations: new SpecializationBuild(),
  };
  waves.wave = 40;
  waves.isBossWave = () => true;
  waves.awaitingClear = true;
  prepareChoice(game);
  game.run.snapshot.write = () => {};
  game.showWaveResult();
  assert.equal(shops, 0);
  assert.equal(game.run.choice.isOpen(), true);
  assert.equal(campaign.isFinalWave(40), false);
  assert.equal(campaign.isFinalWave(50), true);
  waves.onWaveBegan = () => {};
  progressShop.panel = { show(view) { assert.equal(view.victory, true); } };
  game.continueRun({ phase: 'shop', wave: 50 });
  assert.equal(shops, 0);
  assert.equal(game.run.result.finished, true);
  assert.equal(game.profile.progressShop.isReportOpen(), true);
  assert.equal(game.run.choice.isOpen(), false);
  assert.equal(progressShop.progress.score, 250);
  assert.equal(campaign.combatSave.load(), null);
  assert.equal(data.get(slotCombat('hard')), oldRun);
  assert.equal(data.get(slotProgress('hard')), oldProgress);
  assert.equal(data.get(difficultyKey), 'hard');
  const [, , reloaded, next] = GameSceneFactory.scenes();
  assert.ok(reloaded.campaign.canResumeCampaign('sandbox'));
  reloaded.campaign.resume('sandbox');
  next.profile.progressShop.bank(250);
  assert.equal(next.profile.progressShop.progress.score, 250);
  assert.equal(next.profile.progressShop.progress.victory, true);
  reloaded.campaign.startNewCampaign('rookie');
  assert.equal(reloaded.campaign.isFinalWave(50), false);
  assert.ok(reloaded.campaign.canResumeCampaign('sandbox'));
});

test('старая запись ракетчика без фазы читается, новая хранит паузу и точку', async () => {
  const data = new Map();
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    wave: 21,
    enemies: [{ kind: 'rocket', x: 960, y: 360, hp: 2, pace: 1 }],
  }));
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  const old = campaign.combatSave.load()?.enemies[0];
  assert.equal(old?.kind, 'rocket');
  assert.equal(old?.shift, undefined);
  assert.equal(old?.wait, undefined);

  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    wave: 21,
    enemies: [{
      kind: 'rocket', x: 972, y: 300, hp: 2, pace: 1,
      shift: 'move', wait: 1400, postX: 980, postY: 240, shots: 2,
    }],
  }));
  const next = campaign.combatSave.load()?.enemies[0];
  assert.deepEqual(next, {
    kind: 'rocket', x: 972, y: 300, hp: 2, pace: 1,
    shift: 'move', wait: 1400, postX: 980, postY: 240, shots: 2,
  });
  campaign.combatSave.save({
    ...campaign.combatSave.load(),
    enemies: [next],
  });
  const again = campaign.combatSave.load()?.enemies[0];
  assert.equal(again?.shift, 'move');
  assert.equal(again?.wait, 1400);
  assert.equal(again?.postY, 240);
});

test('старая запись САУ без фазы читается, новая хранит паузу и отход', async () => {
  const data = new Map();
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    wave: 50,
    enemies: [{ kind: 'howitzer', x: 1100, y: 292, hp: 400, pace: 1 }],
  }));
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  const old = campaign.combatSave.load()?.enemies[0];
  assert.equal(old?.kind, 'howitzer');
  assert.equal(old?.shift, undefined);
  assert.equal(old?.pause, undefined);

  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    wave: 50,
    enemies: [{ kind: 'howitzer', x: 1180, y: 292, hp: 350, pace: 1, shift: 'out' }],
  }));
  const leaving = campaign.combatSave.load()?.enemies[0];
  assert.deepEqual(leaving, {
    kind: 'howitzer', x: 1180, y: 292, hp: 350, pace: 1, shift: 'out',
  });

  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    wave: 50,
    enemies: [{
      kind: 'howitzer', x: 1100, y: 292, hp: 350, pace: 1, shift: 'pause', pause: 400,
    }],
  }));
  const waiting = campaign.combatSave.load()?.enemies[0];
  assert.deepEqual(waiting, {
    kind: 'howitzer', x: 1100, y: 292, hp: 350, pace: 1, shift: 'pause', pause: 400,
  });
  campaign.combatSave.save({
    ...campaign.combatSave.load(),
    enemies: [waiting],
  });
  const again = campaign.combatSave.load()?.enemies[0];
  assert.equal(again?.shift, 'pause');
  assert.equal(again?.pause, 400);
});

test('старая запись штурмовика без точки читается, новая хранит шаг по высоте', async () => {
  const data = new Map();
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    wave: 4,
    enemies: [{ kind: 'assault', x: 640, y: 360, hp: 4, pace: 4 }],
  }));
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  const old = campaign.combatSave.load()?.enemies[0];
  assert.equal(old?.kind, 'assault');
  assert.equal(old?.postY, undefined);

  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun),
    wave: 4,
    enemies: [{ kind: 'assault', x: 640, y: 340, hp: 4, pace: 4, postY: 300 }],
  }));
  const next = campaign.combatSave.load()?.enemies[0];
  assert.deepEqual(next, {
    kind: 'assault', x: 640, y: 340, hp: 4, pace: 4, postY: 300,
  });
  campaign.combatSave.save({
    ...campaign.combatSave.load(),
    enemies: [next],
  });
  const again = campaign.combatSave.load()?.enemies[0];
  assert.equal(again?.postY, 300);
});

test('старые ключи без ступени переезжают в слот выбранной сложности', async () => {
  const data = new Map([
    [legacyCombatKey, oldRun],
    [legacyProgressKey, oldProgress],
    [difficultyKey, 'easy'],
  ]);
  const { GameSceneFactory } = await loadGame(data);
  const [, , { campaign }] = GameSceneFactory.scenes();
  assert.equal(campaign.combatSave.load()?.wave, 4);
  assert.equal(campaign.progressSave.load().damage, 3);
  assert.equal(data.has(legacyCombatKey), false);
  assert.equal(data.has(legacyProgressKey), false);
  assert.equal(JSON.parse(data.get(slotCombat('easy'))).wave, 4);
  assert.equal(JSON.parse(data.get(slotProgress('easy'))).damage, 3);
  campaign.combatSave.save(campaign.combatSave.load());
  campaign.progressSave.save(campaign.progressSave.load());
  const [, , reloaded] = GameSceneFactory.scenes();
  assert.equal(reloaded.campaign.combatSave.load()?.wave, 4);
  assert.equal(reloaded.campaign.progressSave.load().damage, 3);
});

test('в дебаге пустой слот не считается записью и не открывает старые сложности', async () => {
  const data = new Map();
  const { GameSceneFactory } = await loadGame(data, true);
  const [, , menu] = GameSceneFactory.scenes();
  assert.equal(menu.campaign.combatSave.load()?.shop.wire, true);
  assert.equal(menu.campaign.canResumeCampaign('normal'), false);
  assert.equal(menu.campaign.canResumeCampaign('easy'), false);
  assert.equal(menu.campaign.canResumeCampaign('hard'), false);
  assert.equal(menu.campaign.canResumeCampaign('rookie'), false);
  assert.equal(data.has('tank-penetration-combat:debug:easy'), false);
  assert.equal(data.has('tank-penetration-progress:debug:easy'), false);
  assert.equal(data.has('tank-penetration-progress:debug:hard'), false);
  data.set('tank-penetration-combat:debug:easy', oldRun);
  const [, , again] = GameSceneFactory.scenes();
  assert.equal(again.campaign.canResumeCampaign('easy'), true);
  assert.equal(again.campaign.canResumeCampaign('hard'), false);
});

test('две сложности держат разные сохранения, меню продолжает выбранную', async () => {
  const data = new Map([
    [slotCombat('normal'), oldRun],
    [slotProgress('veteran'), oldProgress],
    [difficultyKey, 'normal'],
  ]);
  const { GameSceneFactory: factory } = await loadGame(data);
  const [, , menu] = factory.scenes();
  assert.equal(menu.campaign.canResumeCampaign('normal'), true);
  assert.equal(menu.campaign.canResumeCampaign('veteran'), true);
  assert.equal(menu.campaign.canResumeCampaign('rookie'), false);
  const choice = difficultyChoice(menu);
  menu.scene = { start() {} };
  menu.askNewGame();
  choice.resume('veteran');
  assert.equal(menu.campaign.progressSave.load().damage, 3);
  assert.equal(menu.campaign.combatSave.load(), null);
  assert.equal(data.get(slotCombat('normal')), oldRun);
  menu.campaign.startNewCampaign('normal');
  assert.equal(data.has(slotCombat('normal')), false);
  assert.equal(menu.campaign.canResumeCampaign('veteran'), true);
});

test('перезагрузка из партии возвращает бой, выход в меню оставляет меню', async () => {
  const session = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => session.get(key) ?? null,
      setItem: (key, value) => session.set(key, String(value)),
      removeItem: (key) => session.delete(key),
    },
  });
  const data = new Map([
    [slotCombat('normal'), oldRun],
    [slotCombat('sandbox'), JSON.stringify({ ...JSON.parse(oldRun), wave: 12 })],
    [difficultyKey, 'normal'],
  ]);
  const { GameSceneFactory } = await loadGame(data);
  const started = [];
  const open = (preload) => {
    preload.scene = { start(key) { started.push(key); } };
    preload.create();
  };

  const [, preload, , game] = GameSceneFactory.scenes();
  open(preload);
  assert.deepEqual(started, ['menu']);

  game.profile.campaign.holdRun();
  const [, afterReload] = GameSceneFactory.scenes();
  open(afterReload);
  assert.deepEqual(started, ['menu', 'game']);
  assert.equal(afterReload.campaign.combatSave.load()?.wave, 4);

  game.profile.campaign.resume('sandbox');
  game.profile.campaign.holdRun();
  const [, sandboxReload] = GameSceneFactory.scenes();
  open(sandboxReload);
  assert.equal(started.at(-1), 'game');
  assert.equal(sandboxReload.campaign.combatSave.load()?.wave, 12);

  game.run = {
    snapshot: { write() {}, stop() {} },
    music: { stop() {} },
    fx: { stop() {} },
    hud: { setPaused() {} },
  };
  game.profile.pauses.yieldAll = () => {};
  game.scene = { start() {} };
  game.profile.campaign.holdRun();
  game.goToMainMenu();
  const [, afterMenu] = GameSceneFactory.scenes();
  open(afterMenu);
  assert.equal(started.at(-1), 'menu');
  assert.equal(afterMenu.campaign.canResumeCampaign('sandbox'), true);
});
