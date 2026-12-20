// Порядок команд, автоприменение и время жизни эффектов без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';
import { cooldownCases, cooldownLevels } from './cooldownCases.mjs';

globalThis.window = { location: { search: '' } };
const {
  ABILITY_IDS, AUTO_APPLY_IDS, abilityList, GameSceneFactory, WavePurchases, abilityCombat, combatBonuses,
  ArtilleryAbility, BarbedWire, BomberStrike, EnemyShot, EnergyWall, IonCannon, Mines, NuclearStrike,
  GuidedRocket, ProjectileSystem,
} = await load('./tests/gameFixture.mjs');

function battle(ids, search = '', levels = {}) {
  window.location.search = search;
  const [, , , game] = GameSceneFactory.scenes();
  const purchases = new WavePurchases();
  for (const id of ids) purchases[id + 'Owned'] = true;
  const bonuses = combatBonuses({ ...game.profile.campaign.progressSave.load(), ...levels });
  const fixture = abilityCombat(game.profile, purchases, bonuses);
  fixture.units.length = 0;
  fixture.scene.add.graphics = () => ({
    setDepth() { return this; }, setVisible() {}, setAlpha() {}, clear() {}, fillStyle() {}, fillRect() {},
  });
  return { ...fixture, purchases, abilities: fixture.combat.abilities };
}

test('разные шаги магазинов сохраняются при округлении уровней и расчёте пределов', async () => {
  const { cooldownFor, maxShopCooldownLevel, maxProgressCooldownLevel } =
    await load('./src/abilities/cooldown.ts');
  const config = {
    cooldownMs: 10_000, minCooldownMs: 9_200,
    cooldownStepMs: 100, progressStepMs: 200, shopCutMsMax: 500, progressCutMsMax: 400,
  };
  assert.equal(maxShopCooldownLevel(config), 5);
  assert.equal(maxProgressCooldownLevel(config), 2);
  assert.equal(cooldownFor(1.5, 1.4, config), 9_600);
  assert.equal(cooldownFor(-1, 3, config), 9_600);
  assert.equal(cooldownFor(6, 3, config), 9_200);
});

for (const config of cooldownCases) {
  const { id } = config;
  test(`${id}: длительность отката в бою учитывает пределы обоих магазинов`, () => {
    for (const { progress, wave, limit, current } of cooldownLevels(config)) {
      const { purchases, abilities } = battle([id], '', { [id + 'Cooldown']: progress });
      purchases[id + 'CooldownLevel'] = wave;
      assert.equal(abilities.status(id).durationMs, current, `волна ${wave}, прогресс ${progress}`);
      if (id === 'nuclear') assert.equal(NuclearStrike.maxShopCooldownLevel(progress), limit);
    }
  });
}

test('один кадр и ряд иконок сохраняют порядок независимо от порядка команд', t => {
  const order = ['artillery', 'mines', 'nuclear', 'ion', 'wall', 'bomber', 'emp'];
  assert.deepEqual(ABILITY_IDS, order);
  assert.deepEqual(abilityList.map(icon => icon.id), order);
  const { abilities, keys, combat } = battle(order, '?debug');
  const accepted = [];
  t.mock.method(combat, 'acceptAbilityRequest', id => {
    accepted.push(id);
    return false;
  });
  for (const id of order.toReversed()) abilities.request(id);
  keys.get(49).justDown = keys.get(97).justDown = true;
  abilities.tick(16, true);
  abilities.tick(16, true);
  assert.deepEqual(accepted, order);
});

test('в дебаге двойное нажатие обнуляет только свой откат и не запускает эффект', () => {
  const { abilities } = battle(ABILITY_IDS, '?debug');
  for (const id of ABILITY_IDS) {
    abilities.setCooldown(id, 500);
    abilities.request(id);
  }
  abilities.tick(10, true);
  for (const id of ABILITY_IDS) {
    abilities.request(id);
    abilities.tick(0, true);
    assert.equal(abilities.status(id).remainingMs, 0, id);
  }
});

test('артиллерия ждёт секунду, повторная синхронизация флага сохраняет ожидание, очистка отменяет залпы', t => {
  const { abilities, purchases, scene, combat, keys } = battle(['artillery']);
  const timers = [];
  scene.time.delayedCall = (_, fire) => {
    const timer = { fire, remove() { this.removed = true; } };
    timers.push(timer);
    return timer;
  };
  const marks = [];
  const fx = ArtilleryAbility.effects;
  t.mock.method(fx, 'mark', () => {
    const mark = { clear() { this.cleared = true; } };
    marks.push(mark);
    return mark;
  });
  const cancel = t.mock.fn();
  t.mock.method(fx, 'drop', () => ({ cancel }));
  abilities.setAuto('artillery', true);
  abilities.tick(800, true);
  abilities.setAuto('artillery', false);
  abilities.setAuto('artillery', true);
  abilities.tick(999, true);
  assert.equal(marks.length, 0);
  abilities.setAuto('artillery', true);
  abilities.tick(180000, false);
  assert.equal(marks.length, 0);
  abilities.tick(0, true);
  assert.equal(marks.length, 0);
  abilities.tick(1, true);
  assert.equal(marks.length, 3);
  assert.equal(abilities.status('artillery').remainingMs, 60000);
  purchases.artilleryCooldownLevel++;
  abilities.tick(10, false);
  assert.equal(abilities.status('artillery').remainingMs, 59000);
  timers.shift().fire();
  timers.shift().fire();
  abilities.setCooldown('artillery', 0);
  keys.get(49).justDown = true;
  abilities.request('artillery');
  abilities.tick(1000, true);
  assert.equal(marks.length, 6);
  assert.ok(marks.every(mark => !mark.cleared));
  combat.clearProjectiles();
  assert.ok(timers.every(timer => timer.removed));
  assert.ok(marks.every(mark => mark.cleared));
  assert.equal(cancel.mock.callCount(), 1);
});

test('мины ждут места без отката, сохраняются и сдвигаются при сужении поля', t => {
  const { abilities, combat } = battle(['mines']);
  const mine = (_, x, y) => ({ x, y, moveTo(x) { this.x = x; }, destroy() {} });
  t.mock.method(Mines, 'plant', mine);
  t.mock.method(Mines, 'restore', mine);
  let spots = [];
  t.mock.method(Mines, 'spots', () => spots);
  abilities.setAuto('mines', true);
  abilities.tick(1000, true);
  assert.equal(abilities.status('mines').remainingMs, 0);
  spots = [{ x: 700, y: 320 }];
  abilities.tick(1, true);
  assert.equal(abilities.status('mines').remainingMs, 60000);
  assert.deepEqual(combat.captureMines(), spots);
  const edge = Mines.field.maxX;
  combat.restoreMines([{ x: edge, y: 300 }, { x: edge + 100, y: 300 }]);
  combat.pullMines();
  const [first, second] = combat.captureMines();
  assert.deepEqual(first, { x: edge, y: 300 });
  assert.ok(second.x < first.x);
  assert.equal(second.y, first.y);
  combat.clearProjectiles();
  assert.deepEqual(combat.captureMines(), []);
});

const face = EnergyWall.outerFace(BarbedWire.bounds.face + EnergyWall.ahead);
function shot(dx, vx, vy = 0) {
  const add = { existing() {} };
  const scene = { add, physics: { add }, textures: { exists: () => true } };
  const bullet = new EnemyShot(scene, face + dx, 300, 1);
  bullet.setVelocity(vx, vy);
  return bullet;
}

test('автостена ждёт касания в пределах поля даже с улучшенной длительностью', () => {
  const { abilities, shots, combat, purchases, sounds } = battle(['wall']);
  abilities.setAuto('wall', true);
  abilities.tick(1000, true);
  const bounced = shot(0, -100);
  bounced.bounce(0);
  const incoming = shot(1, -100);
  shots.push(bounced, { ...shot(0, -10) }, Object.assign(shot(0, -100), { active: false }),
    Object.assign(shot(0, -100), { y: -1 }), Object.assign(shot(0, -100), { y: 700 }),
    shot(-face - 1, -100), incoming);
  purchases.wallDurationLevel = 1;
  abilities.tick(1000, true);
  assert.equal(combat.shieldFace(), null);
  assert.equal(abilities.status('wall').remainingMs, 0);
  incoming.x = face - 1;
  abilities.tick(1, false);
  assert.equal(combat.shieldFace(), null);
  abilities.tick(0, true);
  assert.equal(combat.shieldFace(), face);
  assert.equal(abilities.status('wall').remainingMs, 180000);
  abilities.tick(1099, false);
  assert.equal(combat.shieldFace(), face);
  abilities.tick(1, false);
  assert.equal(combat.shieldFace(), null);
  assert.deepEqual(sounds, ['wall']);
});

test('автостена перехватывает ракету багги в кадре пересечения края до проверки брони', () => {
  const { abilities, combat, scene, shots } = battle(['wall']);
  scene.textures.exists = () => true;
  scene.add.existing = scene.physics.add.existing = () => {};
  const rocket = new GuidedRocket(scene, face + 300, 300, 2, { x: 100, y: 300 }, 0.42);
  rocket.launch(Math.PI, 300);
  rocket.destroy = () => { rocket.active = false; };
  shots.push(rocket);
  const hits = [];
  const projectiles = new ProjectileSystem(scene, { containsPoint: () => assert.fail('Проверка брони') },
    { getChildren: () => shots }, 0, () => assert.fail('Урон по танку'), {},
    () => combat.shieldFace(), y => hits.push(y));

  abilities.setAuto('wall', true);
  abilities.tick(1000, true);
  assert.equal(combat.shieldFace(), null);
  // По начальной скорости ракета уже долетела бы, но на дуге она ещё правее завесы.
  rocket.x = face + 2;
  abilities.tick(1000, true);
  assert.equal(abilities.status('wall').remainingMs, 0);
  rocket.x = face - 3;
  abilities.tick(16, true);
  projectiles.tick();
  assert.equal(rocket.active, false);
  assert.deepEqual(hits, [rocket.y]);
  assert.equal(abilities.status('wall').remainingMs, EnergyWall.shop.cooldownMs);
});

test('ручная стена не ждёт выстрела, автостена принимает выстрел уже на линии', () => {
  const { abilities, combat, shots, sounds } = battle(['wall']);
  abilities.setAuto('wall', true);
  abilities.request('wall');
  abilities.tick(0, true);
  assert.equal(combat.shieldFace(), face);
  abilities.setCooldown('wall', 0);
  abilities.request('wall');
  abilities.tick(999, true);
  assert.equal(abilities.status('wall').remainingMs, 0);
  shots.push(shot(0, 0));
  abilities.tick(1, true);
  assert.deepEqual(sounds, ['wall', 'wall']);
  combat.clearProjectiles();
  assert.equal(combat.shieldFace(), null);
});

test('атомный удар требует команды, магазин ждёт облако и последний разрыв бомбы', t => {
  const { abilities, combat, scene } = battle(['bomber', 'nuclear']);
  let drop, bomb;
  t.mock.method(NuclearStrike, 'drop', (_, onImpact) => {
    drop = onImpact;
    return { cancel() {} };
  });
  t.mock.method(NuclearStrike, 'boom', () => {});
  t.mock.method(BomberStrike, 'pass', (_, points, onImpact) => {
    bomb = () => onImpact(points[0].x, points[0].y);
    return { cancel() {} };
  });
  t.mock.method(BomberStrike, 'boom', () => {});
  abilities.setAuto('bomber', true);
  abilities.tick(1000, true);
  assert.equal(drop, undefined);
  abilities.request('nuclear');
  abilities.tick(0, true);
  assert.equal(combat.nuclearCloudLeft(), 0);
  drop();
  bomb();
  assert.equal(combat.nuclearCloudLeft(), NuclearStrike.cloudMs);
  const blast = combat.bomberBlastLeft();
  assert.ok(blast > 0);
  scene.time.now += 100;
  bomb();
  assert.equal(combat.bomberBlastLeft(), blast);
  assert.equal(combat.nuclearCloudLeft(), NuclearStrike.cloudMs - 100);
});

test('луч идёт в магазине с длительностью на момент пуска', t => {
  assert.deepEqual(AUTO_APPLY_IDS, ['artillery', 'mines', 'ion', 'wall', 'bomber']);
  const { scene, purchases, abilities } = battle(['ion']);
  const beam = {
    setDepth() { return this; }, setPosition(x) { this.x = x; }, setOrigin() {}, setScale() {},
    play() {}, once() {}, destroy() { this.destroyed = true; },
  };
  scene.add.sprite = () => beam;
  scene.add.container = () => ({ setDepth() { return this; }, getData() {} });
  scene.cameras = { main: { shake() {} } };
  scene.time.delayedCall = () => {};
  t.mock.method(IonCannon, 'course', () => ({ from: { x: 300, y: 200 }, to: { x: 900, y: 200 } }));
  abilities.setAuto('ion', true);
  abilities.tick(1000, true);
  purchases.ionSweepLevel++;
  abilities.tick(IonCannon.shop.sweepMs / 2, false);
  assert.equal(beam.x, 600);
  abilities.tick(IonCannon.shop.sweepMs / 2, false);
  assert.equal(beam.x, 900);
  assert.equal(beam.destroyed, true);
});
