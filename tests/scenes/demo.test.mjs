// Демо-профиль: новичок, предел 50-й волны, без выбора специализации и без отчёта.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const campaignCombat = 'tank-penetration-combat:v1:rookie';
const demoDifficulty = 'tank-penetration-difficulty:demo';
const demoRun = JSON.stringify({
  version: 1, score: 100, coins: 10, hp: 100, wave: 4, phase: 'combat',
  shop: { blast: 0, damage: 0, fireRate: 0, wire: false, machineGun: false, artillery: false },
  specializations: [{ id: 'he', rank: 2 }, { id: 'crit', rank: 1 }],
  specializationChoice: { kind: 'pick', ids: ['incendiary'] },
  specializationAnsweredWave: 10,
});

async function loadDemo(data = new Map(), session = new Map()) {
  globalThis.window = { location: { search: '' } };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    },
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => session.get(key) ?? null,
      setItem: (key, value) => session.set(key, String(value)),
      removeItem: (key) => session.delete(key),
    },
  });
  return load('./tests/gameFixture.mjs', 'demo');
}

test('демо держит новичка, настоящие цены и предел 50-й волны', async () => {
  const data = new Map();
  const fixture = await loadDemo(data);
  const [, , { campaign }, game] = fixture.GameSceneFactory.scenes();
  assert.equal(campaign.combatSave.constructor.name, 'DemoCombatSave');
  assert.equal(game.profile.Hud.name, 'DemoGameHud');
  assert.equal(game.profile.rules.lockSlot, 'rookie');
  assert.equal(game.profile.rules.specializations, false);
  assert.equal(game.profile.rules.fieldStages, false);
  assert.equal(game.profile.rules.liveStats, false);
  assert.equal(game.profile.rules.endScreen, 'demo');
  assert.equal(campaign.isFinalWave(49), false);
  assert.equal(campaign.isFinalWave(50), true);
  assert.equal(fixture.difficultyPrice(10), 8);
  campaign.progressSave.save(campaign.progressSave.load());
  assert.equal(data.has('tank-penetration-progress:demo:rookie'), true);
  assert.equal(data.has('tank-penetration-progress:v1:rookie'), false);
  assert.equal(data.has(campaignCombat), false);
  assert.equal(data.has(demoDifficulty), false);
});

test('демо не принимает чужую сложность, чужой слот и специализации из записи', async () => {
  const data = new Map([
    [demoDifficulty, 'nightmare'],
    ['tank-penetration-combat:demo:nightmare', demoRun],
    ['tank-penetration-progress:demo:nightmare', JSON.stringify({ version: 1, score: 9 })],
    ['tank-penetration-combat:demo:rookie', demoRun],
  ]);
  const session = new Map([['tank-penetration-run:demo', 'nightmare']]);
  const fixture = await loadDemo(data, session);
  const [, , { campaign }] = fixture.GameSceneFactory.scenes();
  fixture.setDifficulty('nightmare');
  fixture.selectSandbox(true);
  campaign.resume('nightmare');
  assert.equal(fixture.activeDifficulty(), 'rookie');
  assert.equal(fixture.isSandbox(), false);
  assert.equal(fixture.difficultyPrice(10), 8);
  assert.equal(campaign.combatSave.constructor.name, 'DemoCombatSave');
  assert.equal(data.has(demoDifficulty), false);
  assert.equal(data.has('tank-penetration-combat:demo:nightmare'), false);
  assert.equal(data.has('tank-penetration-progress:demo:nightmare'), false);
  assert.equal(session.has('tank-penetration-run:demo'), false);
  assert.equal(campaign.resumeHeldRun(), false);
  const saved = campaign.combatSave.load();
  assert.deepEqual(saved.specializations, [null, null]);
  assert.equal(saved.specializationChoice, null);
  campaign.combatSave.save({
    ...saved,
    specializations: [{ id: 'he', rank: 2 }, null],
  });
  assert.deepEqual(JSON.parse(data.get('tank-penetration-combat:demo:rookie')).specializations, [null, null]);
});

test('после босса демо сразу открывает магазин волны', async () => {
  const fixture = await loadDemo();
  const [, , , game] = fixture.GameSceneFactory.scenes();
  let shops = 0;
  game.profile.waves.wave = 10;
  game.profile.waves.awaitingClear = true;
  game.profile.waves.isBossWave = () => true;
  game.run = {
    player: { isGameOver: false, health: 100, tank: { setLook() {} } },
    snapshot: { write() {}, stop() {} },
    shop: {
      shopOpen: false,
      open() { this.shopOpen = true; shops += 1; },
      dismiss() {},
      syncTankStats() {},
    },
    specializations: new fixture.SpecializationBuild(),
    choice: { isOpen: () => false, hide() {}, open() { throw new Error('выбор специализации в демо не открывается'); } },
    hud: { hideKeys() {} },
    stats: { noteWaveCleared() {} },
  };
  game.showWaveResult();
  assert.equal(shops, 1);
  assert.equal(game.run.specializations.pending(), null);
});

test('после гибели демо открывает свой экран, затем магазин очков', async () => {
  const fixture = await loadDemo();
  const [, , { campaign }, game] = fixture.GameSceneFactory.scenes();
  const shown = [];
  game.run = {
    player: { isGameOver: true, health: 0 },
    snapshot: { write() {}, stop() {} },
    wallet: { score: 40, getCoins: () => 0 },
    shop: { dismiss() {}, purchases: { machineGun: undefined, laser: undefined, ownedAbilities: () => [] } },
    specializations: new fixture.SpecializationBuild(),
    choice: { hide() {}, isOpen: () => false },
    hud: {
      hideKeys() {},
      closeBuildCard() {},
      closeCombatInfo() {},
      closeDifficultyDiff() {},
    },
    music: { stop() {} },
    fx: { stop() {} },
    clock: { setMode() {} },
    stats: {
      markOwned() {},
      buildReport() { throw new Error('отчёт в демо не собирается'); },
    },
    report: {
      show(victory) { shown.push(victory); },
      hide() {},
      isOpen: () => shown.length > 0,
    },
    settings: { setOpen() {} },
    difficulty: { isOpen: () => false },
  };
  let shopOpened = false;
  game.profile.progressShop.open = () => { shopOpened = true; };
  game.finishRun();
  assert.equal(campaign.progressSave.load().awaitingShop, true);
  assert.equal(campaign.progressSave.load().reportOpen, true);
  assert.equal(campaign.progressSave.load().defeatReport, null);
  game.openAfterDefeat();
  assert.deepEqual(shown, [false]);
  game.closeReportToShop();
  assert.equal(campaign.progressSave.load().reportOpen, false);
  assert.equal(game.defeatShop, true);
  assert.equal(shopOpened, true);
});
