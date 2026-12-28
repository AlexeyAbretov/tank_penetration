// Порядок команд, автоприменение и время жизни эффектов без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';
import { cooldownCases, cooldownLevels } from '../cooldownCases.mjs';

globalThis.window = { location: { search: '' } };
const {
  ABILITY_IDS, AUTO_APPLY_IDS, abilityList, GAME, GameSceneFactory, WavePurchases, abilityCombat, combatBonuses,
  ArtilleryAbility, BarbedWire, BomberStrike, EnemyShot, EnergyWall, IonCannon, Mines, NuclearStrike,
  Btr, HeavyTank, GunnerInfantry, GuidedRocket, ProjectileSystem, soldier, StrikeDrone, PickupTruck,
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
    setDepth() { return this; }, setVisible() {}, setAlpha() {}, clear() {}, fillStyle() { return this; },
    fillRect() {}, fillCircle() {}, destroy() {},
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
  const order = ['artillery', 'mines', 'nuclear', 'ion', 'wall', 'bomber', 'emp', 'push', 'napalm'];
  assert.deepEqual(AUTO_APPLY_IDS, order);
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

test('клавиши слотов вызывают способности в порядке покупки, а не по AbilityId', t => {
  const { purchases, abilities, keys, combat } = battle(['napalm', 'artillery']);
  purchases.abilityOrder = ['napalm', 'artillery'];
  const accepted = [];
  t.mock.method(combat, 'acceptAbilityRequest', id => {
    accepted.push(id);
    return false;
  });
  keys.get(49).justDown = true;
  abilities.tick(16, true);
  keys.get(50).justDown = true;
  abilities.tick(16, true);
  keys.get(57).justDown = keys.get(105).justDown = true;
  abilities.tick(16, true);
  keys.get(48).justDown = keys.get(96).justDown = true;
  abilities.tick(16, true);
  assert.deepEqual(accepted, ['napalm', 'artillery']);
  assert.deepEqual(abilities.ownedOrder(), ['napalm', 'artillery']);
});

test('ширина напалма определяет границы автопуска и урона', () => {
  for (const [napalmWidth, half] of [[0, 19], [3, 73.5], [6, 128]]) {
    const { abilities, units, combat } = battle(['napalm'], '', { napalmWidth });
    const impacts = [];
    combat.callbacks.onFieldImpact = hit => impacts.push(hit);
    // Корпус солдата шириной 30. Якорь ещё может стоять у края, поэтому снаружи держим весь хитбокс.
    const hullHalf = 15;
    const outside = { ...soldier(1), hp: 100, x: 640 + half + hullHalf + 1 };
    units.push(outside);
    abilities.setAuto('napalm', true);
    abilities.tick(1000, true);
    assert.equal(abilities.status('napalm').remainingMs, 0);
    units.push({ ...soldier(2), hp: 100, x: 640 - half });
    abilities.tick(0, true);
    abilities.tick(500, true);
    assert.equal(units[1].hp, 95);
    assert.equal(outside.hp, 100);
    assert.deepEqual(impacts, [{ kind: 'napalm', center: 640, width: half * 2 }]);
  }
});

test('напалм поджигает машину, когда полосу задевает нос корпуса', () => {
  const { abilities, units } = battle(['napalm']);
  const nose = 90;
  const hull = 180;
  const vehicle = {
    ...soldier(1), hp: 100, displayWidth: hull, originX: 0.5, displayOriginX: nose,
    body: { offset: { x: 0, y: 0 }, sourceWidth: hull },
    // Якорь правее полосы, нос уже внутри: 640 + 19 + 40 = 699, левый край 609.
    x: 699,
  };
  const clear = {
    ...soldier(2), hp: 100, displayWidth: hull, originX: 0.5, displayOriginX: nose,
    body: { offset: { x: 0, y: 0 }, sourceWidth: hull },
    x: 640 + 19 + nose + 1,
  };
  units.push(clear);
  abilities.setAuto('napalm', true);
  abilities.tick(1000, true);
  assert.equal(abilities.status('napalm').remainingMs, 0);
  assert.equal(clear.hp, 100);
  units.push(vehicle);
  abilities.tick(0, true);
  assert.equal(abilities.status('napalm').remainingMs, 90000);
  abilities.tick(500, true);
  assert.equal(vehicle.hp, 95);
  assert.equal(clear.hp, 100);
});

test('напалм ждёт наземную цель, бьёт раз в полсекунды и догорает после ухода', () => {
  const { abilities, units } = battle(['napalm'], '', { napalmWidth: 6 });
  const hullHalf = 15;
  const ground = { ...soldier(1), hp: 100, x: 512 - hullHalf - 1 };
  const air = { ...soldier(2), hp: 100, x: 640, takes: strike => strike !== 'other' };
  units.push(ground, air);
  abilities.setAuto('napalm', true);
  abilities.tick(1000, true);
  assert.equal(abilities.status('napalm').remainingMs, 0);
  ground.x = 512;
  abilities.tick(0, true);
  assert.equal(abilities.status('napalm').remainingMs, 90000);
  abilities.tick(499, true);
  assert.equal(ground.hp, 100);
  abilities.tick(1, true);
  assert.equal(ground.hp, 95);
  ground.x = 768 + hullHalf + 1;
  abilities.tick(1000, true);
  assert.equal(ground.hp, 90);
  ground.x = 768;
  abilities.tick(500, true);
  ground.x = 800;
  abilities.tick(4000, true);
  assert.equal(ground.hp, 70);
  assert.equal(air.hp, 100);
});

test('напалм учитывает оба магазина, длинный кадр и общий запрос клавиш и иконки', () => {
  for (const max of [false, true]) {
    const { purchases, abilities, keys, units } = battle(['napalm'], '', {
      napalmDuration: max ? 6 : 0, napalmDamage: max ? 2 : 0,
    });
    purchases.napalmDurationLevel = max ? 8 : 0;
    purchases.napalmDamageLevel = max ? 1 : 0;
    units.push({ ...soldier(1), x: 640, hp: 300 });
    keys.get(49).justDown = keys.get(97).justDown = true;
    abilities.request('napalm');
    abilities.setAuto('napalm', true);
    abilities.tick(1000, true);
    assert.equal(keys.get(49).justDown, false);
    assert.equal(keys.get(97).justDown, false);
    abilities.tick(14000, true);
    assert.equal(units[0].hp, max ? 151 : 255);
  }
});

test('ручной напалм можно поставить заранее, магазин замораживает откат, очистка снимает огонь', () => {
  const { abilities, units } = battle(['napalm']);
  abilities.request('napalm');
  abilities.tick(0, true);
  abilities.tick(2500, false);
  assert.equal(abilities.status('napalm').remainingMs, 90000);
  units.push({ ...soldier(1), x: 640, hp: 100 });
  abilities.tick(1500, true);
  assert.equal(units[0].hp, 90);
  abilities.clear();
  abilities.tick(3000, true);
  assert.equal(units[0].hp, 90);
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

test('импульс проходит от ближних к дальним и выносит только видимых врагов целиком', () => {
  const { abilities, keys, scene, units, shots, sounds } = battle(['push']);
  const makeUnit = (x, leftReach) => ({
    x, y: 340, displayWidth: leftReach * 2, displayHeight: 50, originX: 0.5, originY: 0.5,
    active: true, outOfCombat: false, hp: 150, pushed: false, wavePushFraction: 1,
    getBounds() { return { left: this.x - leftReach }; },
    beginWavePush() { this.pushed = true; return true; },
    pushWithWave(position) { this.x = position; },
    endWavePush() { this.pushed = false; },
  });
  const near = makeUnit(150, 14);
  const far = makeUnit(GAME.width - 90, 120);
  const waiting = makeUnit(GAME.width + 70, 14);
  const corpse = Object.assign(makeUnit(200, 14), { outOfCombat: true });
  const rocket = { active: true };
  shots.push(rocket);
  units.splice(0, units.length, near, far, waiting, corpse);
  let destroyed = 0;
  const g = { setDepth: () => g, clear() {}, fillStyle: () => g, fillRect() {}, destroy: () => ++destroyed };
  scene.add.graphics = () => g;

  keys.get(97).justDown = true; // NumPad 1: импульс куплен первым
  abilities.tick(0, true);
  abilities.tick(100, true);
  assert.ok(near.x > 150);
  assert.equal(far.x, GAME.width - 90);
  assert.equal(near.pushed, true);
  abilities.tick(600, true);
  assert.ok(near.getBounds().left > GAME.width);
  assert.ok(far.getBounds().left > GAME.width);
  assert.equal(near.pushed, false);
  assert.equal(far.pushed, false);
  assert.equal(far.hp, 150);
  assert.equal(waiting.x, GAME.width + 70);
  assert.equal(corpse.x, 200);
  assert.deepEqual(shots, [rocket]);
  assert.deepEqual(sounds, ['spread']);
  assert.equal(destroyed, 1);
  assert.equal(abilities.status('push').remainingMs, 179_300);
});

test('автоимпульс ждёт секунду в бою и пятерых в левой половине либо атаку босса', () => {
  for (const boss of [false, true]) {
    const { abilities, units, sounds } = battle(['push']);
    abilities.setAuto('push', true);
    for (let i = 0; i < (boss ? 1 : 4); i++) units.push(soldier(i));
    units.push({ ...soldier(5), x: GAME.width + 100 });
    if (boss) units[0].bossAttacking = true;
    abilities.tick(999, true);
    abilities.tick(50, false);
    assert.deepEqual(sounds, []);
    abilities.tick(1, true);
    if (!boss) {
      assert.equal(abilities.status('push').remainingMs, 0);
      units.push(soldier(6));
      abilities.tick(0, true);
    }
    assert.deepEqual(sounds, ['spread']);
    assert.equal(abilities.status('push').remainingMs, 180_000);
  }
});

test('автоимпульс считает границы четверти и половины поля, дальние цели не расходуют откат', () => {
  for (const [count, edge] of [[3, GAME.width / 4], [5, GAME.width / 2]]) {
    const { abilities, units } = battle(['push']);
    abilities.setAuto('push', true);
    for (let i = 0; i < 10; i++) units.push({ ...soldier(i), x: GAME.width - 1 });
    abilities.tick(1000, true);
    assert.equal(abilities.status('push').remainingMs, 0);
    for (const unit of units.slice(0, count)) unit.x = edge - 1;
    units[0].x = edge + 1;
    abilities.tick(1, true);
    assert.equal(abilities.status('push').remainingMs, 0);
    units[0].x = edge;
    abilities.tick(1, true);
    assert.equal(abilities.status('push').remainingMs, 180_000);
  }
});

// У настоящих классов врагов заменяем тело Arcade и отрисовку.
function pushUnit(Type, scene, x = 500) {
  return Object.assign(Object.create(Type.prototype), {
    scene, x, y: 300, active: true, outOfCombat: false, hp: 100, holdLeft: 0,
    displayHeight: 50, displayWidth: 40, originX: 0.5, originY: 1,
    scaleX: 1, scaleY: 1,
    getBounds() { return { left: this.x - 20 }; },
    syncBar() {}, anims: { isPlaying: false, stop() {} }, texture: {},
    body: {
      enable: true, x, prevFrame: { x }, velocity: { x: 0, y: 0 }, updateCenter() {},
      setVelocity(x, y) { this.velocity = { x, y }; },
      setVelocityX(x) { this.velocity.x = x; },
      stop() { this.setVelocity(0, 0); },
    },
  });
}

test('авто-ЭМИ опережает импульс до конца оглушения, затем угрозы считаются заново', () => {
  const { abilities, scene, units } = battle(['emp', 'push']);
  for (let i = 0; i < 10; i++) units.push(pushUnit(GunnerInfantry, scene));
  abilities.setAuto('push', true);
  abilities.setAuto('emp', true);
  abilities.tick(1000, true);
  assert.ok(abilities.status('emp').remainingMs > 0);
  assert.equal(abilities.status('push').remainingMs, 0);
  abilities.tick(2000, true);
  assert.ok(units.every(unit => unit.held()));
  assert.equal(abilities.status('push').remainingMs, 0);
  for (const unit of units) unit.tickHold(60000);
  units.length = 4;
  abilities.tick(1, true);
  assert.equal(abilities.status('push').remainingMs, 0);
  units.push(pushUnit(GunnerInfantry, scene));
  abilities.tick(1, true);
  assert.equal(abilities.status('push').remainingMs, 180_000);
});

test('тяжёлый танк и БТР проходят 40% и 60% пути до края и возвращаются к рубежу', () => {
  const { abilities, scene, units } = battle(['push']);
  const tank = Object.assign(pushUnit(HeavyTank, scene, 640), {
    planted: true, holdX: 640, baseSpeed: 32, bossPhase: 'attack',
  });
  const btr = Object.assign(pushUnit(Btr, scene, 640), { released: 11, bossPhase: 'attack' });
  units.push(tank, btr);
  abilities.setAuto('push', true);
  abilities.tick(1000, true);
  abilities.tick(700, true);
  assert.equal(tank.x, 896);
  assert.equal(btr.x, 1024);
  for (const unit of units) {
    assert.equal(unit.body.prevFrame.x, unit.x);
    assert.equal(unit.body.x, unit.x);
    assert.ok(unit.body.velocity.x < 0);
    assert.equal(unit.bossAttacking, false);
  }
});

test('во время фронта авто-ЭМИ ждёт, вручную обе способности можно совместить в любом порядке', () => {
  for (const first of ['push', 'emp']) {
    const { abilities, scene, units } = battle(['push', 'emp']);
    const second = first === 'push' ? 'emp' : 'push';
    for (let i = 0; i < 10; i++) units.push(pushUnit(GunnerInfantry, scene));
    abilities.setAuto(second, true);
    abilities.tick(900, true);
    abilities.request(first);
    abilities.tick(0, true);
    abilities.tick(100, true);
    assert.equal(abilities.status(second).remainingMs, 0);
    abilities.request(second);
    abilities.tick(0, true);
    assert.ok(abilities.status(second).remainingMs > 0);
  }
});

test('стрелок возвращается и стреляет после обоих порядков окончания ЭМИ и толчка', () => {
  for (const stunFirst of [true, false]) {
    const { abilities, scene, units } = battle(['push']);
    let shots = 0;
    const gunner = Object.assign(pushUnit(GunnerInfantry, scene, 640), {
      shooting: true, baseSpeed: 50, holdX: 640, fireCooldown: 100, fire() { shots++; },
    });
    units.push(gunner);
    if (stunFirst) gunner.hold(100);
    abilities.request('push');
    abilities.tick(0, true);
    abilities.tick(250, true);
    if (stunFirst) gunner.tickHold(100);
    else gunner.hold(1000);
    assert.equal(gunner.body.velocity.x, 0);
    abilities.tick(450, true);
    assert.ok(gunner.x > GAME.width);
    if (!stunFirst) {
      assert.equal(gunner.body.velocity.x, 0);
      gunner.tickHold(1000);
    }
    assert.equal(gunner.body.velocity.x, -50);
    gunner.act(200);
    assert.equal(shots, 0);
    gunner.x = 640;
    gunner.act(100);
    assert.equal(shots, 1);
  }
});

test('БТР пропускает обратное пересечение двери и высаживает следующего солдата один раз', () => {
  const { abilities, scene, units } = battle(['push']);
  const drops = [];
  const btr = Object.assign(pushUnit(Btr, scene), { released: 4, deploy: kind => drops.push(kind) });
  const door = btr.goal();
  btr.prevX = btr.x = door.x - 10;
  btr.prevY = btr.y = door.y;
  units.push(btr);
  abilities.request('push');
  abilities.tick(0, true);
  abilities.tick(700, true);
  assert.ok(btr.x > door.x);
  btr.act(16);
  assert.deepEqual(drops, []);
  btr.x = door.x;
  btr.act(16);
  btr.act(16);
  assert.deepEqual(drops, ['rocket']);
  assert.equal(btr.released, 5);
});

test('погибшая цель выбывает из фронта, clear освобождает живую на текущей позиции', () => {
  const { abilities, scene, units } = battle(['push']);
  const live = pushUnit(GunnerInfantry, scene);
  const dead = pushUnit(GunnerInfantry, scene);
  live.baseSpeed = dead.baseSpeed = 50;
  units.push(live, dead);
  abilities.request('push');
  abilities.tick(0, true);
  abilities.tick(200, true);
  dead.outOfCombat = true;
  const deathX = dead.x;
  abilities.tick(10, true);
  assert.ok(live.x > deathX);
  const stoppedAt = live.x;
  abilities.clear();
  abilities.tick(700, true);
  assert.equal(live.x, stoppedAt);
  assert.equal(live.body.velocity.x, -50);
  assert.equal(dead.x, deathX);
  assert.equal(dead.body.velocity.x, 0);
});

test('артиллерия ждёт секунду, повторная синхронизация флага сохраняет ожидание, очистка отменяет залпы', t => {
  const { abilities, purchases, scene, combat, keys, units } = battle(['artillery']);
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
  assert.equal(marks.length, 0);
  assert.equal(abilities.status('artillery').remainingMs, 0);
  units.push(soldier(0), soldier(1), soldier(2));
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

test('автоартиллерия ждёт троих в полосе удара, босса или низкое здоровье базы', t => {
  const fx = ArtilleryAbility.effects;
  t.mock.method(fx, 'mark', () => ({ clear() {} }));
  t.mock.method(fx, 'drop', () => ({ cancel() {} }));
  for (const mode of ['crowd', 'boss', 'critical']) {
    const { abilities, units, combat, scene } = battle(['artillery']);
    scene.time.delayedCall = () => ({ remove() {} });
    abilities.setAuto('artillery', true);
    units.push(soldier(0), soldier(1));
    if (mode === 'boss') units[0].bossPhase = 'approach';
    if (mode === 'critical') combat.callbacks.baseHealthRatio = () => 0.299;
    abilities.tick(1000, true);
    if (mode === 'crowd') {
      assert.equal(abilities.status('artillery').remainingMs, 0);
      units.push({ ...soldier(2), y: 80 });
      abilities.tick(1, true);
      assert.equal(abilities.status('artillery').remainingMs, 0);
      units[2].y = 300;
      abilities.tick(1, true);
    }
    assert.ok(abilities.status('artillery').remainingMs > 0, mode);
  }
});

test('автоартиллерия не тратит залп на вертолёт и дрономатку', t => {
  t.mock.method(ArtilleryAbility.effects, 'mark', () => ({ clear() {} }));
  t.mock.method(ArtilleryAbility.effects, 'drop', () => ({ cancel() {} }));
  const { abilities, units, combat, scene } = battle(['artillery']);
  scene.time.delayedCall = () => ({ remove() {} });
  const air = (slot) => ({ ...soldier(slot), takes: strike => strike !== 'other' });
  units.push(air(0), air(1), { ...air(2), bossPhase: 'attack' });
  abilities.setAuto('artillery', true);
  combat.callbacks.baseHealthRatio = () => 0.2;
  abilities.tick(1000, true);
  assert.equal(abilities.status('artillery').remainingMs, 0);
  units.push(soldier(3));
  abilities.tick(1, true);
  assert.ok(abilities.status('artillery').remainingMs > 0);
});

test('ручная артиллерия бьёт пустое поле, автозалп ждёт конца падения атомной бомбы', t => {
  const { abilities, units, scene } = battle(['artillery', 'nuclear']);
  scene.time.delayedCall = () => ({ remove() {} });
  t.mock.method(ArtilleryAbility.effects, 'mark', () => ({ clear() {} }));
  t.mock.method(ArtilleryAbility.effects, 'drop', () => ({ cancel() {} }));
  t.mock.method(NuclearStrike, 'drop', () => ({ cancel() {} }));
  abilities.request('artillery');
  abilities.tick(0, true);
  assert.ok(abilities.status('artillery').remainingMs > 0);
  abilities.setCooldown('artillery', 0);
  for (let i = 0; i < 3; i++) units.push(soldier(i));
  abilities.setAuto('artillery', true);
  abilities.request('nuclear');
  abilities.tick(0, true);
  abilities.tick(1000, true);
  assert.equal(abilities.status('artillery').remainingMs, 0);
  abilities.clear();
  abilities.setAuto('artillery', true);
  abilities.tick(1000, true);
  assert.ok(abilities.status('artillery').remainingMs > 0);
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

function airShot(Type) {
  return Object.assign(Object.create(Type.prototype), { active: true });
}

test('авто-ЭМИ ждёт секунду после отката и считает ракеты и дроны вместе', () => {
  const { abilities, shots, sounds } = battle(['emp']);
  abilities.setAuto('emp', true);
  abilities.setCooldown('emp', 500);
  shots.push(airShot(GuidedRocket), airShot(StrikeDrone), airShot(GuidedRocket));
  abilities.tick(1499, true);
  abilities.tick(5000, false);
  assert.deepEqual(sounds, []);
  shots[2].active = false;
  shots.push(airShot(EnemyShot));
  abilities.tick(1, true);
  assert.equal(abilities.status('emp').remainingMs, 0);
  shots[2].active = true;
  abilities.tick(1, true);
  assert.deepEqual(sounds, ['descent']);
});

test('авто-ЭМИ ждёт десятого живого врага в кадре или начала атаки босса', () => {
  for (const boss of [false, true]) {
    const { abilities, units, sounds } = battle(['emp']);
    abilities.setAuto('emp', true);
    for (let i = 0; i < 9; i++) units.push(soldier(i));
    units.push({ ...soldier(9), x: 9000 }, { ...soldier(10), outOfCombat: true }, { ...soldier(11), hp: 0 });
    if (boss) units[0].bossPhase = 'approach';
    abilities.tick(1000, true);
    assert.deepEqual(sounds, []);
    if (boss) units[0].bossPhase = 'attack';
    else units[9].x = 500;
    abilities.tick(1, true);
    assert.deepEqual(sounds, ['descent']);
  }
});

test('при здоровье ниже 30% для бомбы хватает пяти врагов или одного босса', t => {
  const drop = t.mock.method(NuclearStrike, 'drop', () => ({ cancel() {} }));
  for (const boss of [false, true]) {
    const { abilities, units, combat } = battle(['nuclear']);
    abilities.setAuto('nuclear', true);
    for (let i = 0; i < (boss ? 1 : 5); i++) units.push(soldier(i));
    if (boss) units[0].bossPhase = 'approach';
    combat.callbacks.baseHealthRatio = () => 0.3;
    abilities.tick(1000, true);
    assert.equal(abilities.status('nuclear').remainingMs, 0);
    combat.callbacks.baseHealthRatio = () => 0.299;
    units[0].active = false;
    abilities.tick(1, true);
    assert.equal(abilities.status('nuclear').remainingMs, 0);
    units[0].active = true;
    abilities.tick(1, true);
    assert.ok(abilities.status('nuclear').remainingMs > 0);
  }
  assert.equal(drop.mock.callCount(), 2);
});

test('при 20 врагах бомба опережает авто-ЭМИ и импульс, после удара решают оставшиеся ракеты', t => {
  let impact;
  t.mock.method(NuclearStrike, 'drop', (_, hit) => {
    impact = hit;
    return { cancel() {} };
  });
  t.mock.method(NuclearStrike, 'boom', () => {});
  for (const rockets of [0, 3]) {
    const { abilities, shots, units, sounds } = battle(['emp', 'nuclear', 'push']);
    abilities.setAuto('nuclear', true);
    for (let i = 0; i < 19; i++) units.push(soldier(i));
    abilities.tick(1000, true);
    assert.equal(abilities.status('nuclear').remainingMs, 0);
    abilities.setAuto('emp', true);
    abilities.setAuto('push', true);
    units.push(soldier(19));
    abilities.tick(1000, true);
    assert.ok(abilities.status('nuclear').remainingMs > 0);
    for (let i = 0; i < rockets; i++) shots.push(airShot(GuidedRocket));
    abilities.tick(200, true);
    assert.deepEqual(sounds, []);
    impact();
    abilities.tick(1, true);
    assert.deepEqual(sounds, rockets ? ['descent'] : []);
  }
});

test('очистка отменяет падение бомбы и сбрасывает ожидание ЭМИ', t => {
  const { abilities, units, sounds } = battle(['emp', 'nuclear']);
  const cancel = t.mock.fn();
  t.mock.method(NuclearStrike, 'drop', () => ({ cancel }));
  abilities.setAuto('emp', true);
  abilities.request('nuclear');
  abilities.tick(1000, true);
  abilities.clear();
  assert.equal(cancel.mock.callCount(), 1);
  units.push({ ...soldier(0), bossPhase: 'attack' });
  abilities.tick(999, true);
  assert.deepEqual(sounds, []);
  abilities.tick(1, true);
  assert.deepEqual(sounds, ['descent']);
});

test('ручной ЭМИ доступен во время падения бомбы даже без целей', t => {
  const { abilities, sounds } = battle(['emp', 'nuclear']);
  t.mock.method(NuclearStrike, 'drop', () => ({ cancel() {} }));
  for (const id of ['emp', 'nuclear']) {
    abilities.setAuto(id, true);
    abilities.request(id);
  }
  abilities.tick(1000, true);
  assert.deepEqual(sounds, ['descent']);
  assert.ok(abilities.status('nuclear').remainingMs > 0);
});

test('атомный удар без авторежима требует команды, магазин ждёт облако и последний разрыв бомбы', t => {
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
  abilities.request('bomber');
  abilities.tick(0, true);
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

function ionScene(scene) {
  const beam = {
    setDepth() { return this; }, setPosition(x) { this.x = x; }, setOrigin() {}, setScale() {},
    play() {}, once() {}, destroy() { this.destroyed = true; },
  };
  scene.add.sprite = () => beam;
  scene.add.container = () => ({ setDepth() { return this; }, getData() {} });
  scene.cameras = { main: { shake() {} } };
  scene.time.delayedCall = () => {};
  return beam;
}

test('луч идёт в магазине с длительностью на момент пуска', t => {
  const { scene, purchases, abilities, units } = battle(['ion']);
  const beam = ionScene(scene);
  t.mock.method(IonCannon, 'course', () => ({ from: { x: 300, y: 200 }, to: { x: 900, y: 200 } }));
  units.push(soldier(0), soldier(1));
  abilities.setAuto('ion', true);
  abilities.tick(1000, true);
  purchases.ionSweepLevel++;
  abilities.tick(IonCannon.shop.sweepMs / 2, false);
  assert.equal(beam.x, 600);
  abilities.tick(IonCannon.shop.sweepMs / 2, false);
  assert.equal(beam.x, 900);
  assert.equal(beam.destroyed, true);
});

test('автолуч ждёт двоих, босса, тяжёлую машину или низкое здоровье базы', t => {
  for (const mode of ['crowd', 'boss', 'heavy', 'critical']) {
    const { abilities, units, combat, scene } = battle(['ion']);
    ionScene(scene);
    t.mock.method(IonCannon, 'course', () => ({ from: { x: 300, y: 200 }, to: { x: 900, y: 200 } }));
    abilities.setAuto('ion', true);
    units.push(soldier(0));
    if (mode === 'boss') units[0].bossPhase = 'approach';
    if (mode === 'heavy') {
      const pickup = soldier(0);
      delete pickup.paceRank;
      units[0] = Object.assign(Object.create(PickupTruck.prototype), pickup);
    }
    if (mode === 'critical') combat.callbacks.baseHealthRatio = () => 0.299;
    abilities.tick(1000, true);
    if (mode === 'crowd') {
      assert.equal(abilities.status('ion').remainingMs, 0);
      units.push(soldier(1));
      abilities.tick(1, true);
    }
    assert.ok(abilities.status('ion').remainingMs > 0, mode);
  }
});

test('ручной луч бьёт пустое поле, автолуч не обрывает текущий столб', t => {
  const { abilities, units, scene } = battle(['ion']);
  ionScene(scene);
  t.mock.method(IonCannon, 'course', () => ({ from: { x: 300, y: 200 }, to: { x: 900, y: 200 } }));
  abilities.request('ion');
  abilities.tick(0, true);
  assert.ok(abilities.status('ion').remainingMs > 0);
  units.push(soldier(0), soldier(1));
  abilities.setAuto('ion', true);
  abilities.setCooldown('ion', 0);
  abilities.tick(1000, true);
  assert.equal(abilities.status('ion').remainingMs, 0);
  abilities.tick(IonCannon.shop.sweepMs, true);
  abilities.tick(1, true);
  assert.ok(abilities.status('ion').remainingMs > 0);
});

test('автобомбардировщик ждёт плотную линию, босса, тесное поле или низкое здоровье базы', t => {
  t.mock.method(BomberStrike, 'boom', () => {});
  for (const mode of ['line', 'boss', 'crowd', 'critical']) {
    const { abilities, units, combat } = battle(['bomber']);
    let height;
    t.mock.method(BomberStrike, 'pass', (_, points) => {
      height = points[0].y;
      return { cancel() {} };
    });
    abilities.setAuto('bomber', true);
    if (mode === 'line') {
      units.push(
        { ...soldier(0), y: 220 }, { ...soldier(1), y: 220 }, { ...soldier(2), y: 220 }, { ...soldier(3), y: 400 },
      );
    } else if (mode === 'crowd') {
      for (let i = 0; i < 7; i++) units.push({ ...soldier(i), y: 200 + i * 50 });
    } else {
      units.push(soldier(0));
      if (mode === 'boss') units[0].bossPhase = 'approach';
      if (mode === 'critical') combat.callbacks.baseHealthRatio = () => 0.299;
    }
    abilities.tick(1000, true);
    if (mode === 'crowd') {
      assert.equal(abilities.status('bomber').remainingMs, 0);
      units.push({ ...soldier(7), y: 200 + 7 * 50 });
      abilities.tick(1, true);
    }
    assert.ok(abilities.status('bomber').remainingMs > 0, mode);
    if (mode === 'line') assert.equal(height, 220);
  }
});

test('автобомбардировщик не тратит пролёт на вертолёт и дрономатку', t => {
  t.mock.method(BomberStrike, 'boom', () => {});
  const { abilities, units, combat } = battle(['bomber']);
  let height;
  t.mock.method(BomberStrike, 'pass', (_, points) => {
    height = points[0].y;
    return { cancel() {} };
  });
  const air = (slot, y) => ({ ...soldier(slot), y, takes: strike => strike !== 'other' });
  for (let i = 0; i < 8; i++) units.push(air(i, 180 + i * 40));
  units[0].bossPhase = 'attack';
  combat.callbacks.baseHealthRatio = () => 0.2;
  abilities.setAuto('bomber', true);
  abilities.tick(1000, true);
  assert.equal(abilities.status('bomber').remainingMs, 0);
  units.push({ ...soldier(8), y: 220 }, { ...soldier(9), y: 220 }, { ...soldier(10), y: 220 });
  abilities.tick(1, true);
  assert.ok(abilities.status('bomber').remainingMs > 0);
  assert.equal(height, 220);
});

test('ручной бомбардировщик летит по пустому полю, автопролёт ждёт конца текущего захода', t => {
  const { abilities, units } = battle(['bomber']);
  let done;
  t.mock.method(BomberStrike, 'pass', (_, __, ___, onDone) => {
    done = onDone;
    return { cancel() {} };
  });
  abilities.request('bomber');
  abilities.tick(0, true);
  assert.ok(abilities.status('bomber').remainingMs > 0);
  for (let i = 0; i < 3; i++) units.push({ ...soldier(i), y: 220 });
  abilities.setAuto('bomber', true);
  abilities.setCooldown('bomber', 0);
  abilities.tick(1000, true);
  assert.equal(abilities.status('bomber').remainingMs, 0);
  done();
  abilities.tick(1, true);
  assert.ok(abilities.status('bomber').remainingMs > 0);
});
