// Команды ЭМИ, откат и момент импульса без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from './load.mjs';

globalThis.window = { location: { search: '' } };
const { GameSceneFactory, abilityCombat, EmpFlash, combatBonuses, WavePurchases } = await load('./tests/gameFixture.mjs');

function battle(search = '') {
  window.location.search = search;
  const [, , , game] = GameSceneFactory.scenes();
  const purchases = new WavePurchases();
  Object.assign(purchases, { empOwned: true, empCooldownLevel: 1 });
  const bonuses = combatBonuses({ ...game.profile.campaign.progressSave.load(), empCooldown: 2, empStun: 1 });
  const fixture = abilityCombat(game.profile, purchases, bonuses);
  return { ...fixture, shop: purchases, abilities: fixture.combat.abilities };
}

for (const input of ['иконка', 'клавиша 7', 'цифровой блок']) {
  test(`ЭМИ, ${input} — один импульс по целям на момент окончания вспышки`, () => {
    const { abilities, keys, holds, sounds, units, shop } = battle();
    if (input === 'иконка') abilities.request('emp');
    else keys.get(input === 'клавиша 7' ? 55 : 103).justDown = true;
    abilities.tick(16, true);
    assert.deepEqual(abilities.status('emp'), { owned: true, remainingMs: 177000, durationMs: 177000 });
    abilities.tick(EmpFlash.playMs - 1, false);
    assert.deepEqual(sounds, ['descent', 'spread']);
    assert.deepEqual(holds, []);
    units[0].reachedWall = true;
    units.push({ active: false }, { active: true, hold: ms => holds.push(ms) });
    shop.empStunLevel = 2;
    abilities.tick(1, false);
    abilities.tick(100, true);
    assert.deepEqual(holds, [2300]);
    assert.deepEqual(sounds, ['descent', 'spread']);
  });
}

test('покупка сокращает текущий откат, запрещённые запросы не переносятся', () => {
  const { abilities, shop, sounds } = battle();
  shop.empOwned = false;
  abilities.request('emp');
  abilities.tick(1, true);
  shop.empOwned = true;
  abilities.tick(1, true);
  abilities.request('emp');
  abilities.tick(1, false);
  abilities.tick(1, true);
  assert.deepEqual(sounds, []);
  abilities.setCooldown('emp', 177000);
  shop.empCooldownLevel++;
  abilities.request('emp');
  abilities.tick(10, true);
  assert.deepEqual(abilities.status('emp'), { owned: true, remainingMs: 176000, durationMs: 176000 });
  abilities.tick(176000, true);
  assert.equal(abilities.status('emp').remainingMs, 0);
  assert.deepEqual(sounds, []);
});

test('в дебаге одновременные вводы дают одну команду, повтор сбрасывает только откат', () => {
  const { abilities, keys, holds, sounds } = battle('?debug');
  abilities.request('emp');
  keys.get(55).justDown = keys.get(103).justDown = true;
  abilities.tick(0, true);
  abilities.tick(10, true);
  assert.equal(abilities.status('emp').remainingMs, 176990);
  abilities.request('emp');
  abilities.tick(10, true);
  assert.equal(abilities.status('emp').remainingMs, 0);
  abilities.request('emp');
  abilities.tick(10, true);
  abilities.tick(EmpFlash.playMs, true);
  assert.deepEqual(sounds, ['descent', 'spread']);
  assert.deepEqual(holds, [2100]);
});

test('с листом кадров импульс ждёт конца ролика, очистка отменяет вспышку и запрос', () => {
  const { abilities, scene, combat, sounds, holds } = battle();
  const sprites = [];
  scene.textures = { exists: () => true, get: () => ({ setFilter() {} }) };
  scene.anims = { exists: () => true, get: () => ({ frames: Array(40) }) };
  scene.add.sprite = () => {
    const sprite = Object.assign(new EventEmitter(), {
      anims: { currentFrame: { index: EmpFlash.spreadFrame } },
      setOrigin() { return this; }, setDepth() { return this; },
      setPosition() {}, setScale() {}, play() {}, destroy() { this.destroyed = true; },
    });
    sprites.push(sprite);
    return sprite;
  };
  abilities.request('emp');
  abilities.tick(0, true);
  abilities.tick(EmpFlash.playMs, true);
  assert.deepEqual(holds, []);
  sprites[0].emit('animationcomplete');
  sprites[0].emit('animationcomplete');
  assert.equal(sprites[0].destroyed, true);
  assert.deepEqual(holds, [2100]);
  abilities.setCooldown('emp', 0);
  abilities.request('emp');
  abilities.tick(0, true);
  abilities.request('emp');
  combat.clearProjectiles();
  assert.equal(sprites[1].destroyed, true);
  sprites[1].emit('animationcomplete');
  abilities.tick(180000, true);
  assert.deepEqual(holds, [2100]);
  assert.deepEqual(sounds, ['descent', 'spread', 'descent']);
});
