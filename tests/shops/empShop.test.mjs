// Покупки оглушения через карточки обоих магазинов без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null, setItem() {}, removeItem() {} },
});
const { GameSceneFactory, combatBonuses, t } = await load('./tests/gameFixture.mjs');
const { empRules } = await load('./src/abilities/emp/empRules.ts');
const { titleSeconds } = await load('./src/ui/shops/levelLabel.ts');

class Panel {
  show(view) { this.view = view; }
  refresh(view) { this.view = view; }
  setPaused() {}
  get stun() { return this.view.tabs.find(tab => tab.id === 'emp').cards.find(card => card.title === t().card.stun(titleSeconds(empRules.stunStepMs))); }
}

function shops({ difficulty = 'normal', owned = true, waveLevel = 0, progressLevel = 0 } = {}) {
  const [, , , game] = GameSceneFactory.scenes();
  const { campaign, progressShop } = game.profile;
  campaign.startNewCampaign(difficulty);
  const progress = campaign.progressSave.load();
  Object.assign(progress, { score: 10000, empStun: progressLevel });
  const saved = [];
  campaign.progressSave.save = data => saved.push([data.score, data.empStun]);
  progressShop.panel = new Panel();

  const wallet = { coins: 10000, refuse: false };
  const economy = {
    getCoins: () => wallet.coins,
    spendCoins(amount) {
      if (wallet.refuse || wallet.coins < amount) return false;
      wallet.coins -= amount;
      return true;
    },
  };
  const hud = { setCoins() {}, setTankStats() {} };
  const changed = [];
  const wave = new game.profile.Shop(game, hud, {}, economy, combatBonuses(progress),
    () => {}, () => changed.push([wallet.coins, wave.capture().empStun]), () => {}, Panel);
  Object.assign(wave.purchases, { empOwned: owned, empStunLevel: waveLevel });
  progressShop.open(wave.purchases);
  wave.open();
  return { wave, wallet, changed, progressShop, progress, saved };
}

test('без ЭМИ закрыта только покупка за монеты', () => {
  const { wave, wallet, changed, progressShop } = shops({ owned: false });
  const card = wave.panel.stun;
  assert.equal(card.info, 'после покупки');
  assert.equal(card.open, false);
  assert.equal(card.canBuy, false);
  card.buy();
  assert.deepEqual([wallet.coins, wave.purchases.empStunLevel, changed], [10000, 0, []]);
  assert.equal(progressShop.panel.stun.canBuy, true);
});

test('клик повторно проверяет баланс, паузу и результат списания', () => {
  const { wave, wallet, changed, progressShop, progress, saved } = shops();
  const coins = wave.panel.stun;
  const points = progressShop.panel.stun;
  assert.ok(coins.canBuy && points.canBuy);
  wallet.coins = 999;
  progress.score = 499;
  coins.buy();
  points.buy();
  assert.deepEqual([wallet.coins, progress.score], [999, 499]);
  wallet.coins = 1000;
  progress.score = 500;
  wave.setPaused(true);
  progressShop.setPaused(true);
  coins.buy();
  points.buy();
  wave.setPaused(false);
  progressShop.setPaused(false);
  wallet.refuse = true;
  coins.buy();
  assert.deepEqual([wallet.coins, wave.purchases.empStunLevel, changed], [1000, 0, []]);
  assert.deepEqual([progress.score, progress.empStun, saved], [500, 0, []]);
  wallet.refuse = false;
  coins.buy();
  points.buy();
  assert.deepEqual(changed, [[0, 1]]);
  assert.deepEqual(saved, [[0, 1]]);
  assert.equal(wave.panel.stun.canBuy, false);
  assert.equal(progressShop.panel.stun.canBuy, false);
});

test('повторный клик по старой карточке оплачивает новый уровень по текущей цене', () => {
  const { wave, changed, progressShop, saved } = shops({ difficulty: 'veteran' });
  const coins = wave.panel.stun;
  const points = progressShop.panel.stun;
  assert.equal(coins.cost, '¤ 1100');
  assert.equal(points.cost, '¤ 550');
  coins.buy();
  points.buy();
  assert.equal(wave.panel.stun.cost, '¤ 1265');
  assert.equal(progressShop.panel.stun.cost, '¤ 1100');
  coins.buy();
  points.buy();
  assert.deepEqual(changed, [[8900, 1], [7635, 2]]);
  assert.deepEqual(saved, [[9450, 1], [8350, 2]]);
});

test('пределы независимы, после последнего шага повторного списания нет', () => {
  const { wave, changed, progressShop, saved } = shops({ difficulty: 'sandbox', waveLevel: 4, progressLevel: 4 });
  const points = progressShop.panel.stun;
  assert.equal(points.info, 'ур. 4 · 2.4 с→2.5 с');
  points.buy();
  points.buy();
  assert.deepEqual(saved, [[9999, 5]]);
  assert.equal(progressShop.panel.stun.open, false);
  assert.equal(progressShop.panel.stun.cost, 'макс.');
  assert.equal(wave.panel.stun.info, 'ур. 4 · 2.8 с→2.9 с');
  assert.deepEqual(changed, []);

  const next = shops({ difficulty: 'sandbox', waveLevel: 4, progressLevel: 5 });
  const coins = next.wave.panel.stun;
  assert.equal(coins.info, 'ур. 4 · 2.9 с→3.0 с');
  coins.buy();
  coins.buy();
  assert.deepEqual(next.changed, [[9999, 5]]);
  assert.equal(next.wave.panel.stun.info, 'ур. 5 · 3.0 с');
  assert.equal(next.wave.panel.stun.open, false);
  assert.equal(next.wave.panel.stun.cost, 'максимум');
});
