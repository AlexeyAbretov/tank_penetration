// Покупки через настоящие карточки обоих магазинов с заглушками поля и хранилища.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';
import { cooldownCases, cooldownLevels } from '../cooldownCases.mjs';

globalThis.window = { location: { search: '' } };
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null, setItem() {}, removeItem() {} },
});
const fixture = await load('./tests/gameFixture.mjs');
const { RunStats } = await load('./src/scenes/RunStats.ts');
const { waveUpgrade, waveLevelStep } = await load('./src/shops/wave/waveOffers.ts');
const { progressUpgrade, progressLevelStep, defeatLevels } = await load('./src/shops/progress/progressOffers.ts');
const { titleMinutes, titleSeconds } = await load('./src/ui/shops/levelLabel.ts');

test('для каждой способности заданы проверки отката в обоих магазинах', () => {
  assert.deepEqual(cooldownCases.map(config => config.id).sort(), [...fixture.ABILITY_IDS].sort());
});

for (const config of cooldownCases) {
  const { id, base, step, progressMax } = config;
  test(`${id}: откат, следующий шаг и предел на обеих витринах`, () => {
    const waveKey = id + 'CooldownLevel';
    const progressKey = id + 'Cooldown';
    const purchases = new fixture.WavePurchases();
    purchases[id + 'Owned'] = true;
    for (const { progress, wave, limit, current } of cooldownLevels(config)) {
      purchases[waveKey] = wave;
      const saved = { score: 1e9, [progressKey]: progress };
      const coins = waveUpgrade(waveKey, purchases, fixture.combatBonuses(saved), 1e9);
      const points = progressUpgrade(progressKey, saved, defeatLevels(purchases));
      const preview = id === 'artillery' || id === 'emp' || id === 'napalm' ? base - Math.min(progress, progressMax) * step : current;
      const capped = progress >= progressMax || ((id === 'nuclear' || id === 'push') && wave >= limit);
      const label = `волна ${wave}, прогресс ${progress}`;
      assert.deepEqual([coins.current, coins.next, coins.maxed, coins.canBuy],
        [current, wave >= limit ? current : current - step, wave >= limit, wave < limit], label);
      assert.deepEqual([points.current, points.next, points.maxed, points.canBuy],
        [preview, capped ? preview : preview - step, capped, !capped], label);
    }
  });
}

class Panel {
  show(view) { this.view = view; }
  refresh(view) { this.view = view; }
  hide() {}
  setPaused() {}
  card(tab, index = 0) { return this.view.tabs.find(t => t.id === tab).cards[index]; }
  byTitle(id, ...titles) {
    const tab = this.view.tabs.find(item => item.id === id);
    assert.ok(tab, id);
    const matches = tab.cards.filter(card => titles.includes(card.title));
    assert.equal(matches.length, 1, id + ' — ' + titles.join(' / '));
    return matches[0];
  }
}

function shops({ difficulty = 'normal', coins = 1000000, levels = {}, module = fixture, stats } = {}) {
  const [, , , game] = module.GameSceneFactory.scenes();
  const { campaign, progressShop: points } = game.profile;
  campaign.startNewCampaign(difficulty);
  const progress = Object.assign(campaign.progressSave.load(), { score: 1000000 }, levels);
  const saves = [];
  campaign.progressSave.save = data => saves.push({ ...data });
  const wallet = {
    coins, refuse: false,
    getCoins() { return this.coins; },
    spendCoins(price) {
      if (this.refuse || this.coins < price) return false;
      this.coins -= price;
      return true;
    },
  };
  const changes = [];
  const mounts = [];
  const scene = {
    add: { existing: item => mounts.push(item), image: () => ({ setOrigin() {} }) },
    input: {},
    events: { on() {}, once() {} },
  };
  const tank = {
    attachToTurret: item => mounts.push(item), add: item => mounts.push(item),
    sendToBack() {}, bringToTop() {}, keepBarrelInFront() {},
  };
  const hud = { setCoins() {}, setTankStats() {} };
  const wave = new game.profile.Shop(scene, hud, tank, wallet, module.combatBonuses(progress),
    () => {}, () => changes.push({ coins: wallet.coins, ...wave.capture() }), () => {}, Panel,
    undefined, undefined, () => stats?.noteMachineGun());
  wave.open();
  points.panel = new Panel();
  points.open(wave.purchases);
  return { wave, wallet, changes, mounts, points, progress, saves, campaign };
}

for (const id of fixture.ABILITY_IDS) {
  test(`${id}: покупка способности, обоих улучшений отката и автоприменения`, () => {
    const { wave, wallet, points, progress } = shops();
    const { card, auto } = fixture.t();
    const bonus = fixture.combatBonuses(progress);
    const waveReload = waveLevelStep(id + 'CooldownLevel', bonus);
    const pointReload = progressLevelStep(id + 'Cooldown', progress, defeatLevels(wave.purchases));
    const waveTitle = id === 'bomber' ? card.reloadMin(titleMinutes(waveReload)) : card.reload(titleSeconds(waveReload));
    const pointTitle = id === 'bomber' ? card.reloadMin(titleMinutes(pointReload)) : card.reload(titleSeconds(pointReload));
    assert.equal(wave.panel.byTitle(id, waveTitle).open, false);
    wave.panel.byTitle(id, card.buy).buy();
    assert.equal(wave.capture()[id], true);
    const coins = wallet.coins;
    const upgrade = wave.panel.byTitle(id, waveTitle);
    assert.equal(upgrade.canBuy, true);
    upgrade.buy();
    assert.ok(wallet.coins < coins);
    assert.equal(wave.capture()[id + 'Cooldown'], 1);

    const score = progress.score;
    points.panel.byTitle(id, pointTitle).buy();
    assert.ok(progress.score < score);
    assert.equal(progress[id + 'Cooldown'], 1);
    assert.equal(points.autoApplyOwned(id), false);
    const remaining = progress.score;
    points.panel.byTitle(id, auto.use).buy();
    assert.ok(progress.score < remaining);
    assert.equal(points.autoApplyOwned(id), true);
    assert.equal(points.autoApplyEnabled(id), true);
  });
}

test('слот клавиши занимает порядок покупки способностей', () => {
  const { wave } = shops();
  const { card } = fixture.t();
  wave.panel.card('napalm').buy();
  wave.panel.byTitle('artillery', card.buy).buy();
  wave.panel.card('emp').buy();
  assert.deepEqual(wave.capture().abilityOrder, ['napalm', 'artillery', 'emp']);
  const loaded = shops();
  loaded.wave.restore(wave.capture());
  assert.deepEqual(loaded.wave.capture().abilityOrder, ['napalm', 'artillery', 'emp']);
});

test('ширина напалма покупается за очки до семи клеток на стандартном поле', () => {
  const { points, progress } = shops();
  const width = () => points.panel.card('napalm', 3);
  assert.match(width().info, /1→2$/);
  for (let level = 1; level <= 6; level++) {
    const before = progress.score;
    width().buy();
    assert.equal(progress.score, before - 500 * level);
    assert.equal(progress.napalmWidth, level);
  }
  assert.match(width().info, / 7$/);
  assert.equal(width().canBuy, false);
  width().buy();
  assert.equal(progress.score, 989500);
});

test('напалм открывает улучшения за 500 монет, длительность ограничена отдельно в каждом магазине', () => {
  const { wave, wallet, points, progress } = shops();
  const duration = wave.panel.card('napalm', 2);
  assert.equal(duration.open, false);
  wave.panel.card('napalm').buy();
  assert.equal(wallet.coins, 999500);
  for (let i = 0; i < 9; i++) duration.buy();
  assert.equal(wave.capture().napalmDuration, 8);
  for (let i = 0; i < 7; i++) points.panel.card('napalm', 1).buy();
  assert.equal(progress.napalmDuration, 6);
  assert.equal(progress.score, 989500);
  assert.equal(waveUpgrade('napalmDurationLevel', wave.purchases, fixture.combatBonuses(progress), 1e9).current, 10000);
});

test('импульс открывает улучшение за монеты после покупки и имеет свой уровень за очки', () => {
  const { wave, wallet, points, progress } = shops({ coins: 2650 });
  const reload = wave.panel.card('push', 1);
  assert.equal(reload.open, false);
  reload.buy();
  wave.panel.card('push').buy();
  reload.buy();
  reload.buy();
  assert.equal(wallet.coins, 0);
  assert.equal(wave.capture().pushCooldown, 2);
  points.panel.card('push').buy();
  assert.equal(progress.score, 999500);
  assert.equal(progress.pushCooldown, 1);
  assert.equal(progress.nuclearCooldown, 0);
});

test('старая карточка учитывает установку, отказ списания и новую цену, загрузка не списывает монеты', () => {
  const { wave, wallet, changes, mounts } = shops({ coins: 500 });
  const install = wave.panel.card('gun');
  const damage = wave.panel.card('gun', 1);
  assert.equal(damage.open, false);
  damage.buy();
  wallet.refuse = true;
  install.buy();
  assert.deepEqual([wallet.coins, mounts.length, changes.length, wave.purchases.machineGunOwned], [500, 0, 0, false]);
  wallet.refuse = false;
  install.buy();
  install.buy();
  assert.deepEqual(mounts, [wave.purchases.machineGun]);
  assert.equal(changes[0].machineGun, true);
  damage.buy();
  damage.buy();
  damage.buy();
  assert.deepEqual(changes.map(c => [c.coins, c.mgDamage]), [[400, 0], [397, 1], [394, 2], [390, 3]]);
  const loaded = shops();
  loaded.wave.restore(wave.capture());
  assert.deepEqual(loaded.mounts, [loaded.wave.purchases.machineGun]);
  assert.equal(loaded.changes.length, 0);
  assert.equal(loaded.wallet.coins, 1000000);
});

test('поражение сразу после установки пулемёта учитывает покупку без боевого кадра', () => {
  const stats = new RunStats();
  const { wave, wallet } = shops({ stats });
  const game = fixture.prepareCombat([], {});
  Object.assign(game.run, { shop: wave, stats });
  wallet.refuse = true;
  wave.panel.card('gun').buy();
  assert.equal(stats.capture().mgOwned, false);
  wallet.refuse = false;
  wave.panel.card('gun').buy();
  game.run.result.finish('defeat');
  assert.equal(game.profile.progressShop.defeatReport().mgOwned, true);
});

test('автопокупка чередует три улучшения танка с одним для пулемёта и сохраняет остаток один раз', () => {
  const { wave, wallet, changes } = shops({ coins: 115 });
  wave.panel.card('gun').buy();
  changes.length = 0;
  wave.setPaused(true);
  wave.spendTankThenGun();
  assert.equal(changes.length, 0);
  wave.setPaused(false);
  wave.spendTankThenGun();
  assert.equal(changes.length, 1);
  const { damage, mgDamage, fireRate, aimSpeed } = changes[0];
  assert.deepEqual([damage, aimSpeed, mgDamage, fireRate, wallet.coins], [2, 2, 1, 0, 0]);

  // До следующей покупки танка не хватает монет, пулемёт может получить их сразу.
  wallet.coins = 3;
  Object.assign(wave.purchases, {
    fireRateLevel: 3,
    aimSpeedLevel: fixture.maxShopAimSpeedLevel(0),
    blastLevel: 3,
  });
  wave.spendTankThenGun();
  assert.equal(changes[1].mgDamage, 2);
  assert.equal(wallet.coins, 0);
});

test('автопокупка из урона, перезарядки и поворота берёт самое дешёвое, при равенстве сначала урон', () => {
  const equal = shops({ coins: 3 });
  equal.wave.spendTankThenGun();
  assert.deepEqual(
    [equal.wave.purchases.damageLevel, equal.wave.purchases.aimSpeedLevel, equal.wave.purchases.fireRateLevel],
    [1, 0, 0],
  );

  const afterDamage = shops({ coins: 3 });
  afterDamage.wave.purchases.damageLevel = 2;
  afterDamage.wave.spendTankThenGun();
  assert.deepEqual(
    [afterDamage.wave.purchases.damageLevel, afterDamage.wave.purchases.aimSpeedLevel, afterDamage.wave.purchases.fireRateLevel],
    [2, 1, 0],
  );

  const cheaperFire = shops({ coins: 3 });
  cheaperFire.wave.purchases.damageLevel = 10;
  cheaperFire.wave.purchases.aimSpeedLevel = 4;
  cheaperFire.wave.spendTankThenGun();
  assert.deepEqual(
    [cheaperFire.wave.purchases.damageLevel, cheaperFire.wave.purchases.aimSpeedLevel, cheaperFire.wave.purchases.fireRateLevel],
    [10, 4, 1],
  );
});

test('автопокупка берёт поворот раньше взрыва, если тройка уже недоступна', () => {
  const { wave, wallet, changes } = shops({ coins: 3 });
  wave.purchases.damageLevel = 10;
  wave.purchases.fireRateLevel = fixture.maxFireRateLevel(0);
  wave.spendTankThenGun();
  assert.equal(changes.length, 1);
  assert.equal(changes[0].aimSpeed, 1);
  assert.equal(changes[0].blast, 0);
  assert.equal(wallet.coins, 0);
});

test('автопокупка переходит ко взрыву, когда урон, перезарядка и поворот уже нельзя купить', () => {
  const { wave, wallet } = shops({ coins: 3 });
  wave.purchases.damageLevel = 10;
  wave.purchases.fireRateLevel = fixture.maxFireRateLevel(0);
  wave.purchases.aimSpeedLevel = fixture.maxShopAimSpeedLevel(0);
  wave.spendTankThenGun();
  assert.equal(wave.purchases.blastLevel, 1);
  assert.equal(wallet.coins, 0);
});

test('общий предел и отдельные цены лазера, повторный клик по купленному авторежиму', () => {
  const { wave, points, progress, saves, wallet } = shops({ difficulty: 'nightmare', levels: { knockback: 10 } });
  const knock = wave.panel.card('tank', 5);
  wave.purchases.knockbackLevel = 30;
  knock.buy();
  assert.equal(wallet.coins, 1000000);
  const laser = points.panel.card('laser', 1);
  assert.equal(laser.cost, '¤ 6250');
  laser.buy();
  assert.equal(points.panel.card('laser', 1).cost, '¤ 62500');
  laser.buy();
  laser.buy();
  assert.equal(progress.laserCooldown, 2);
  const auto = points.panel.card('tank', 8);
  let paints = 0;
  points.onAutoFire = () => { paints += 1; };
  auto.buy();
  points.toggleAutoFire();
  auto.buy();
  assert.deepEqual([progress.autoFire, progress.autoFireOn, paints], [true, false, 1]);
  assert.deepEqual(saves.map(s => s.score), [993750, 931250, 925000, 925000]);
});

test('в режиме gift все карточки стоят единицу даже на сложном уровне, у каждого магазина своя валюта', async () => {
  const module = await load('./tests/gameFixture.mjs', 'gift');
  const { wave, points, progress, wallet, mounts, saves, changes } = shops({ module, difficulty: 'nightmare' });
  for (const shop of [wave, points]) {
    for (const tab of shop.panel.view.tabs) {
      for (const [index, oldCard] of tab.cards.entries()) {
        const card = shop.panel.card(tab.id, index);
        assert.equal(card.cost, '¤ 1');
        assert.equal(card.canBuy, true);
        oldCard.buy();
      }
    }
  }
  assert.deepEqual([changes.length, mounts.length, saves.length], [44, 5, 54]);
  const restored = shops({ module });
  const snapshot = wave.capture();
  restored.wave.restore(snapshot);
  restored.wave.restore(snapshot);
  assert.equal(restored.mounts.length, 5);
  assert.deepEqual(restored.wave.capture(), snapshot);
  restored.wave.reset();
  for (const key of ['wire', 'machineGun', 'laser', 'flame', 'salvo']) {
    assert.equal(restored.wave.capture()[key], false);
    assert.equal(restored.wave.purchases[key], undefined);
  }
  assert.deepEqual([wallet.coins, progress.score], [1000000 - changes.length, 1000000 - saves.length]);
  for (const [key, value] of Object.entries(wave.capture())) {
    if (key === 'abilityOrder') {
      assert.equal(value.length, fixture.ABILITY_IDS.length);
      continue;
    }
    assert.equal(value, typeof value === 'boolean' ? true : 1, key);
  }
  for (const [key, value] of Object.entries(progress)) {
    if (!['score', 'version', 'awaitingShop', 'victory', 'defeatReport', 'reportOpen', 'recordWave', 'bestScore', 'previousRun'].includes(key)) {
      assert.equal(value, typeof value === 'boolean' ? true : 1, key);
    }
  }
});

test('покупка здоровья применяется сразу, сброс и старт сохраняют отдельное поле дебага', async () => {
  const normal = shops();
  normal.points.panel.card('tank', 7).buy();
  assert.equal(normal.campaign.baseHp.currentOf(), 110);
  normal.campaign.startNewCampaign('normal');
  assert.equal(normal.campaign.baseHp.currentOf(), 100);

  const module = await load('./tests/gameFixture.mjs', 'debug');
  const debug = shops({ module });
  debug.points.panel.card('tank', 7).buy();
  assert.equal(debug.campaign.baseHp.currentOf(), 110);
  debug.campaign.baseHp.set(765);
  debug.campaign.startNewCampaign('normal');
  debug.campaign.syncHp();
  assert.equal(debug.campaign.baseHp.currentOf(), 765);
});

test('оба магазина больше не продают процент пробивания', () => {
  const { wave, points, progress } = shops();
  const { card } = fixture.t();
  const bonus = fixture.combatBonuses(progress);
  const waveStep = key => waveLevelStep(key, bonus);
  const pointStep = key => progressLevelStep(key, progress, defeatLevels(wave.purchases));
  const waveTitles = wave.panel.view.tabs.find(tab => tab.id === 'tank').cards.map(item => item.title);
  const pointTitles = points.panel.view.tabs.find(tab => tab.id === 'tank').cards.map(item => item.title);
  assert.deepEqual(waveTitles, [
    card.damage(waveStep('damageLevel')),
    card.blastArea(waveStep('blastLevel')),
    card.reload(titleSeconds(waveStep('fireRateLevel'))),
    card.aim(waveStep('aimSpeedLevel')),
    card.flight(titleSeconds(waveStep('flightLevel'))),
    card.knock(waveStep('knockbackLevel')),
  ]);
  assert.equal(pointTitles.includes(card.aim(pointStep('aimSpeed'))), true);
  assert.equal(pointTitles.includes(card.knock(pointStep('knockback'))), true);
  assert.equal(pointTitles.includes(card.absorb(pointStep('absorb'))), true);
  assert.equal(pointTitles.some(title => title.includes('%') && title !== card.absorb(pointStep('absorb'))), false);
  assert.equal('pierce' in wave.capture(), false);
});
