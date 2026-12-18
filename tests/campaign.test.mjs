// Проверка общих сохранений меню и боя без запуска Phaser и доступа к данным игрока.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { runnerImport } from 'vite';

const progressKey = 'tank-penetration-progress:v1';
const combatKey = 'tank-penetration-combat:v1';
const difficultyKey = 'tank-penetration-difficulty:v1';
const oldProgress = JSON.stringify({ version: 1, score: 1200, damage: 3, awaitingShop: true });
const oldRun = JSON.stringify({
  version: 1, score: 100, coins: 10, hp: 100, wave: 4, phase: 'combat',
  shop: { blast: 0, damage: 0, fireRate: 0, wire: false, machineGun: false, artillery: false },
});

async function loadFactory(data, debug = false) {
  globalThis.window = { location: { search: debug ? '?debug' : '' } };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    },
  });
  const { module } = await runnerImport('./src/scenes/GameSceneFactory.ts', {
    configFile: false,
    resolve: { alias: { phaser: resolve('tests/phaserStub.mjs') } },
  });
  return module.GameSceneFactory;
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
  const factory = await loadFactory(data);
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
  const factory = await loadFactory(data);
  const [, , menu, game] = factory.scenes();
  const choice = difficultyChoice(game);
  game.persistEnabled = true;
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
  assert.equal(data.has(combatKey), false);
  assert.equal(menu.campaign.canResumeCampaign(), false);
});

test('открытый магазин не начисляет награду дважды, «В бой» сохраняет улучшения', async () => {
  const data = new Map([[progressKey, oldProgress], [difficultyKey, 'hard']]);
  const factory = await loadFactory(data);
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
  const factory = await loadFactory(data, true);
  const [, , menu, game] = factory.scenes();
  assert.equal(game.progressShop.damageBonus(), 3);
  assert.equal(game.progressShop.autoFireEnabled(), false);
  menu.campaign.startNewCampaign('hard');
  assert.equal(game.progressShop.isAwaitingShop(), false);
  assert.equal(game.progressShop.damageBonus(), 0);
  assert.equal(game.progressShop.autoFireEnabled(), true);
  assert.deepEqual(JSON.parse(data.get('tank-penetration-progress:debug')), menu.campaign.progressSave.load());
  assert.equal(data.get('tank-penetration-difficulty:debug'), 'hard');
  assert.equal(data.has('tank-penetration-combat:debug'), false);
  assert.equal(game.campaign.combatSave.load().hp, 765);
  for (const [key, value] of player) {
    assert.equal(data.get(key), value);
  }
});
