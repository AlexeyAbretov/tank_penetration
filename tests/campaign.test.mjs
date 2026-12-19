// Проверка общих сохранений меню и боя без запуска Phaser и доступа к данным игрока.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const progressKey = 'tank-penetration-progress:v1';
const combatKey = 'tank-penetration-combat:v1';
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

// Перехватываем только колбэки выбора сложности. Phaser и окна не создаём.
function difficultyChoice(scene) {
  const choice = {};
  scene.difficulty = {
    isOpen: () => false,
    open: (pick, cancel) => Object.assign(choice, { pick, cancel }),
    hide() {},
  };
  return choice;
}

test('сброс из меню сразу виден магазину боя и сохраняется после загрузки', async () => {
  const data = new Map([[progressKey, oldProgress], [difficultyKey, 'easy']]);
  const { GameSceneFactory: factory } = await loadGame(data);
  const [, , menu, game] = factory.scenes();
  const { campaign } = menu;
  const progress = campaign.progressSave.load();
  assert.equal(campaign, game.campaign);
  assert.equal(campaign.canResumeCampaign(), true);
  assert.equal(game.progressShop.isAwaitingShop(), true);
  assert.equal(game.progressShop.damageBonus(), 3);
  const choice = difficultyChoice(menu);
  menu.askNewGame();
  choice.cancel();
  assert.equal(data.get(progressKey), oldProgress);
  assert.equal(data.get(difficultyKey), 'easy');

  menu.scene = { start() {} };
  menu.askNewGame();
  choice.pick('hard');
  assert.equal(campaign.progressSave.load(), progress);
  assert.equal(game.progressShop.damageBonus(), 0);
  assert.equal(game.progressShop.isAwaitingShop(), false);
  assert.equal(progress.score, 0);
  assert.equal(campaign.canResumeCampaign(), false);
  assert.equal(data.get(difficultyKey), 'hard');
  assert.deepEqual(JSON.parse(data.get(progressKey)), progress);
  const [, , reloaded] = factory.scenes();
  assert.deepEqual(reloaded.campaign.progressSave.load(), progress);
});

test('отмена сохраняет волну, подтверждение отключает автозапись до очистки', async () => {
  const data = new Map([[combatKey, oldRun]]);
  const { GameSceneFactory: factory } = await loadGame(data);
  const [, , menu, game] = factory.scenes();
  const choice = difficultyChoice(game);
  game.persistEnabled = true;
  game.requestSave();
  game.askDifficulty();
  choice.cancel();
  assert.equal(menu.campaign.canResumeCampaign(), true);
  assert.equal(data.get(combatKey), oldRun);
  assert.equal(game.persistEnabled, true);
  const { combatSave } = game.campaign;
  const clear = combatSave.clear.bind(combatSave);
  combatSave.clear = () => {
    assert.equal(game.persistEnabled, false);
    clear();
  };
  game.scene = { restart() {} };
  game.askDifficulty();
  choice.pick('normal');
  game.player = { isGameOver: false };
  game.settingsOpen = true;
  game.update(0, 16);
  game.onPageHide();
  assert.equal(data.has(combatKey), false);
  assert.equal(menu.campaign.canResumeCampaign(), false);
});

test('открытый магазин не начисляет награду дважды, «В бой» сохраняет улучшения', async () => {
  const data = new Map([[progressKey, oldProgress], [difficultyKey, 'hard']]);
  const { GameSceneFactory: factory } = await loadGame(data);
  const [, , menu, game] = factory.scenes();
  game.progressShop.bank(100);
  assert.equal(menu.campaign.progressSave.load().score, 1200);
  game.progressShop.panel = { hide() {} };
  game.progressShop.closeAndRestart();
  const saved = JSON.parse(data.get(progressKey));
  assert.equal(saved.awaitingShop, false);
  assert.equal(saved.score, 1200);
  assert.equal(saved.damage, 3);
  assert.equal(data.get(difficultyKey), 'hard');
  assert.equal(menu.campaign.canResumeCampaign(), false);
});

test('в новом дебаге все три режима включены, после загрузки выключатели сохраняют выбор', async () => {
  const data = new Map();
  const { GameSceneFactory: factory } = await loadGame(data, true);
  const [, , , game] = factory.scenes();
  const shop = game.progressShop;
  assert.equal(shop.autoFireEnabled(), true);
  assert.equal(shop.autoAimEnabled(), true);
  assert.equal(shop.autoShopEnabled(), true);
  shop.toggleAutoAim();
  shop.toggleAutoShop();
  const [, , , reloaded] = factory.scenes();
  assert.equal(reloaded.progressShop.autoFireEnabled(), true);
  assert.equal(reloaded.progressShop.autoAimOwned(), true);
  assert.equal(reloaded.progressShop.autoAimEnabled(), false);
  assert.equal(reloaded.progressShop.autoShopOwned(), true);
  assert.equal(reloaded.progressShop.autoShopEnabled(), false);
  assert.equal(data.has(progressKey), false);
});

test('сброс в дебаге сохраняет запас здоровья и не меняет обычный профиль', async () => {
  const player = new Map([
    [progressKey, oldProgress],
    [combatKey, oldRun],
    [difficultyKey, 'easy'],
    ['tank-penetration-tank-hp', '140'],
  ]);
  const data = new Map(player);
  data.set('tank-penetration-progress:debug', JSON.stringify({
    ...JSON.parse(oldProgress), autoFire: true, autoFireOn: false,
  }));
  data.set('tank-penetration-combat:debug', oldRun);
  data.set('tank-penetration-tank-hp:debug', '765');
  const { GameSceneFactory: factory } = await loadGame(data, true);
  const [, , menu, game] = factory.scenes();
  assert.equal(game.progressShop.damageBonus(), 3);
  assert.equal(game.progressShop.autoFireEnabled(), false);
  assert.equal(game.progressShop.autoAimEnabled(), true);
  assert.equal(game.progressShop.autoShopEnabled(), true);
  assert.equal(menu.campaign.progressSave.load().score, 1200);
  game.progressShop.toggleAutoAim();
  game.progressShop.toggleAutoShop();
  menu.campaign.startNewCampaign('hard');
  assert.equal(game.progressShop.isAwaitingShop(), false);
  assert.equal(game.progressShop.damageBonus(), 0);
  assert.equal(game.progressShop.autoFireEnabled(), true);
  assert.equal(game.progressShop.autoAimEnabled(), true);
  assert.equal(game.progressShop.autoShopEnabled(), true);
  assert.deepEqual(JSON.parse(data.get('tank-penetration-progress:debug')), menu.campaign.progressSave.load());
  assert.equal(data.get('tank-penetration-difficulty:debug'), 'hard');
  assert.equal(data.has('tank-penetration-combat:debug'), false);
  assert.equal(game.campaign.combatSave.load().hp, 765);
  for (const [key, value] of player) {
    assert.equal(data.get(key), value);
  }
});

async function battle(count, debug = false) {
  const key = debug ? 'tank-penetration-combat:debug' : combatKey;
  const data = new Map([[key, oldRun]]);
  const { prepareCombat, soldier } = await loadGame(data, debug);
  const units = Array.from({ length: count }, (_, i) => soldier(i));
  const game = prepareCombat(units, JSON.parse(oldRun).shop);
  // Собираем все снимки, иначе следующая автозапись может скрыть ошибку в первом.
  const writes = [];
  const setItem = localStorage.setItem;
  localStorage.setItem = (name, value) => {
    if (name === key) writes.push(JSON.parse(value));
    setItem(name, value);
  };
  return { game, units, data, writes };
}

test('массовый урон до update даёт один снимок с наградами, живыми и очередью', async () => {
  const { game, units, writes } = await battle(3);
  const [first, second, survivor] = units;
  Object.assign(game.campaign.progressSave.load(), { points: 2, coins: 1 });
  const blast = { x: 510, y: 320 };
  const order = [];
  const reward = game.combat.callbacks.onKill;
  game.combat.callbacks.onKill = (...args) => {
    order.push(units.filter(unit => unit.reachedWall).length);
    reward(...args);
  };
  game.combat.hurtInfantry(first, 1, false, blast);
  game.combat.hurtIon(second, 0.5);
  game.combat.hurtInfantry(first, 1);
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

  const saved = game.campaign.combatSave.load();
  const queued = [];
  game.time.delayedCall = (_delay, fn) => queued.push(fn);
  units.length = 0;
  game.waves.resumeCombat(saved.wave, saved.spawned, saved.enemies);
  assert.deepEqual(game.waves.capture().enemies, snapshot.enemies);
  const slots = [];
  game.waves.spawnInfantry = slot => slots.push(slot);
  queued.forEach(fn => fn());
  assert.deepEqual(slots, [3, 4]);
});

test('атомный удар, урон базе, зачистка и автозапись дают один снимок магазина', async () => {
  const { game, units, writes } = await battle(5);
  const reward = game.combat.callbacks.onKill;
  let killed = 0;
  game.combat.callbacks.onKill = (...args) => {
    assert.equal(units[killed++].reachedWall, true);
    reward(...args);
  };
  game.autosaveMs = 400;
  game.updateFrame = () => {
    game.combat.detonateNuclear();
    game.onBaseHit(5);
    game.waves.tick();
    assert.equal(writes.length, 0);
  };
  game.update(0, 16);
  assert.ok(units.every(unit => unit.reachedWall));
  assert.equal(writes.length, 1);
  const [snapshot] = writes;
  assert.equal(snapshot.phase, 'shop');
  assert.equal(snapshot.hp, 95);
  assert.equal(snapshot.score, 50);
  assert.equal(snapshot.coins, 5);
  assert.deepEqual(snapshot.enemies, []);
});

test('ноль здоровья исключает цель из снимка и из старой записи v1 без spawned', async () => {
  const { game, units, data } = await battle(1);
  units[0].hp = 0;
  assert.deepEqual(game.waves.capture().enemies, []);
  data.set(combatKey, JSON.stringify({
    ...JSON.parse(oldRun), enemies: [{ kind: 'assault', x: 500, y: 300, hp: 0, pace: 1 }],
  }));
  const saved = game.campaign.combatSave.load();
  assert.equal(saved.spawned, 1);
  assert.deepEqual(saved.enemies, []);
  assert.equal(saved.score, 100);
});

test('уход со страницы пишет награду сразу и снимает запрос кадра', async () => {
  const { game, units, writes } = await battle(1);
  game.combat.hurtInfantry(units[0], 1);
  game.onPageHide();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].score, 10);
  assert.deepEqual(writes[0].enemies, []);
  game.update(0, 16);
  assert.equal(writes.length, 1);
});

test('гибель базы в том же кадре сохраняет очки и исключает запись боя', async () => {
  const { game, units, data, writes } = await battle(1);
  game.combat.hurtInfantry(units[0], 1);
  game.onBaseHit(100);
  game.update(0, 16);
  game.onPageHide();
  assert.equal(data.has(combatKey), false);
  assert.equal(writes.length, 0);
  assert.equal(JSON.parse(data.get(progressKey)).score, 10);
});

test('пропуск в дебаге оплачивает живых и очередь один раз и сразу пишет следующую волну', async () => {
  const { game, units, writes } = await battle(2, true);
  game.combat.hurtInfantry(units[0], 1);
  game.waves.skipToNext();
  game.update(0, 16);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].wave, 2);
  assert.equal(writes[0].phase, 'combat');
  assert.equal(writes[0].score, 30);
  assert.equal(writes[0].coins, 3);
  assert.deepEqual(writes[0].enemies, []);
});
