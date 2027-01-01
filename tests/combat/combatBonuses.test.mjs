// Границы постоянного прогресса и покупок двух партий без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null, setItem() {}, removeItem() {} },
});
const {
  GameSceneFactory,
  aimSpeedFor,
  knockbackPxFor,
  abilityCombat,
  combatBonuses,
} = await load('./tests/gameFixture.mjs');
const { waveUpgrade } = await load('./src/shops/wave/waveOffers.ts');
const { progressUpgrade, defeatLevels } = await load('./src/shops/progress/progressOffers.ts');

class Panel {
  show(view) { this.view = view; }
  hide() {}
  refresh(view) { this.view = view; }
  get nuclear() { return this.view.tabs.find(tab => tab.id === 'nuclear').cards[0]; }
}

function battle(levels) {
  const [, , , game] = GameSceneFactory.scenes();
  const progress = Object.assign(game.profile.campaign.progressSave.load(), levels);
  const bonuses = combatBonuses(progress);
  const hud = { setCoins() {}, setTankStats() {} };
  const economy = { getCoins: () => 10000, spendCoins: () => true };
  const shop = new game.profile.Shop(game, hud, {}, economy, bonuses, () => {}, () => {}, () => {}, Panel);
  const { combat } = abilityCombat(game.profile, shop.purchases, bonuses);
  return { profile: game.profile, progress, combat, shop, bonuses };
}

test('покупка волны сразу меняет бой, сброс прогресса влияет только на новый снимок', () => {
  const { profile, combat, shop, progress, bonuses } = battle({
    artilleryDamage: 7, minesDamage: 3, minesCooldown: 4, bomberCooldown: 2,
    bullets: 2, laserShots: 1, salvoRockets: 4, artilleryShells: 1, minesCount: 2,
  });
  const { mgBullets, laserShots, salvoRockets, artilleryShells, mineCount } = bonuses;
  assert.deepEqual([mgBullets, laserShots, salvoRockets, artilleryShells, mineCount], [3, 2, 7, 4, 5]);
  shop.open();
  const mines = shop.panel.view.tabs.find(tab => tab.id === 'mines');
  mines.cards[0].buy();
  mines.cards[2].buy();
  assert.equal(combat.abilities.status('mines').durationMs, 55000);
  assert.equal(combat.artilleryDamage(), 27);
  assert.equal(combat.minesDamage(), 13);

  profile.campaign.progressSave.reset();
  const next = battle(progress);
  assert.equal(next.combat.abilities.status('mines').durationMs, 60000);
  assert.equal(next.combat.abilities.status('bomber').durationMs, 180000);
  assert.equal(combat.abilities.status('bomber').durationMs, 168000);
  assert.equal(combat.minesDamage(), 13);
  shop.reset();
  assert.equal(combat.abilities.status('mines').owned, false);
  assert.equal(combat.abilities.status('mines').durationMs, 56000);
});

test('магазин очков показывает старт партии, магазин волны и HUD учитывают оба уровня танка', () => {
  const { shop, combat, progress, bonuses } = battle({
    damage: 4, blast: 5, speed: 49, flight: 13, aimSpeed: 19, knockback: 50, absorb: 30,
  });
  const purchases = shop.purchases;
  Object.assign(purchases, {
    damageLevel: 2, blastLevel: 3, fireRateLevel: 14, flightLevel: 2, aimSpeedLevel: 4, knockbackLevel: 16,
  });
  let info;
  shop.hud.setCombatInfo = value => { info = value; };
  shop.syncTankStats();
  const levels = defeatLevels(purchases);
  for (const [key, waveKey, stat, start, current, next] of [
    ['damage', 'damageLevel', 'damage', 5, 7, 8],
    ['blast', 'blastLevel', 'blastRadius', 20, 26, 28],
    ['speed', 'fireRateLevel', 'fireDelayMs', 510, 230, 200],
    ['flight', 'flightLevel', 'flightMs', 700, 500, 400],
    ['aimSpeed', 'aimSpeedLevel', 'aimSpeed', 24, 28, 29],
    ['knockback', 'knockbackLevel', 'knockback', 50, 98, 100],
  ]) {
    assert.equal(progressUpgrade(key, progress, levels).current, start, key);
    const offer = waveUpgrade(waveKey, purchases, bonuses, 1e9);
    assert.deepEqual([offer.current, offer.next, info[stat]], [current, next, current], key);
    assert.equal(offer.maxed, key === 'knockback', key);
  }
  assert.equal(progressUpgrade('absorb', progress, levels).maxed, true);
  assert.equal(info.absorb, 30);
  assert.equal(shop.aimSpeed(), info.aimSpeed);
  assert.equal(combat.shell.shellDamage(), info.damage);
  assert.equal(combat.shell.blastRadius(), info.blastRadius);
  assert.equal(combat.shell.shellKnockback(), info.knockback);
  const delays = [];
  combat.shell.tank.tryFire = (_, __, delay) => { delays.push(delay); };
  combat.shell.shoot();
  purchases.fireRateLevel++;
  combat.shell.shoot();
  assert.deepEqual(delays, [230, 200]);
});

test('загрузка ограничивает покупки остатком до общего потолка с учётом прогресса', () => {
  const { shop, combat, bonuses } = battle({
    speed: 50, flight: 14, mgSpeed: 250, mgFlight: 14, knockback: 10, nuclearCooldown: 20,
  });
  shop.restore({
    ...shop.capture(), fireRate: 40, flight: 16, mgFireRate: 140, mgFlight: 16,
    knockback: 33, aimSpeed: 70, nuclear: true, nuclearCooldown: 60,
  });
  const { fireRate, flight, mgFireRate, mgFlight, knockback, aimSpeed, nuclearCooldown } = shop.capture();
  assert.deepEqual([fireRate, flight, mgFireRate, mgFlight, knockback, aimSpeed, nuclearCooldown], [15, 2, 15, 2, 30, 55, 40]);
  assert.equal(knockbackPxFor(knockback, bonuses.knockback), 100);
  assert.equal(combat.abilities.status('nuclear').durationMs, 120000);
});

test('загрузка срезает уровни взрыва до остатка после прогресса', () => {
  const { shop } = battle({ blast: 16 });
  shop.restore({ ...shop.capture(), blast: 27 });
  assert.equal(shop.capture().blast, 11);
  shop.open();
  const card = shop.panel.view.tabs.find(tab => tab.id === 'tank').cards[1];
  assert.equal(card.canBuy, false);
});

test('магазин очков учитывает предел атомного взрыва именно завершённой партии', () => {
  const { profile, shop, progress, bonuses } = battle({ score: 10000 });
  shop.restore({ ...shop.capture(), nuclear: true, nuclearCooldown: 60 });
  const points = profile.progressShop;
  points.panel = new Panel();
  points.open(shop.purchases);
  shop.reset();
  assert.equal(points.panel.nuclear.canBuy, false);
  points.panel.nuclear.buy();
  assert.equal(progress.nuclearCooldown, 0);
  points.open(shop.purchases);
  assert.equal(points.panel.nuclear.canBuy, true);
  points.panel.nuclear.buy();
  assert.equal(progress.nuclearCooldown, 1);
  assert.equal(bonuses.nuclearCooldownLevel, 0);
  assert.equal(combatBonuses(progress).nuclearCooldownLevel, 1);
});

test('снимок без уровня поворота оставляет башне базовую скорость', () => {
  const { shop, progress } = battle({});
  delete progress.aimSpeed;
  const bonuses = combatBonuses(progress);
  assert.equal(bonuses.aimSpeedLevel, 0);
  shop.restore({ ...shop.capture(), aimSpeed: undefined });
  assert.equal(shop.aimSpeed(), aimSpeedFor(0, 0));
});
