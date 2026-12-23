// Зажигательный с шансом оставляет огонь после наземного разрыва. Попадание по воздуху поджигает цель без пятна.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };

const { ShellCombat, DroneCarrier, EnemyUnit, Helicopter, Physics, StrikeDrone, SpecializationBuild } = await load('./tests/gameFixture.mjs');
const { IncendiaryPatches, firePoints } = await load('./src/systems/combat/IncendiaryPatches.ts');
const { incendiaryPatchRadius } = await load('./src/specializations/specializationRules.ts');

function sceneWithFire() {
  const effects = new Set();
  function addEffect() {
    const effect = {
      setOrigin() { return this; },
      setDepth() { return this; },
      play() {},
      setPosition(x, y) { this.x = x; this.y = y; return this; },
      setRotation() {},
      setScale(scale) { this.scale = scale; return this; },
      setFlipX() { return this; },
      destroy() { effects.delete(this); },
    };
    effects.add(effect);
    return effect;
  }
  return {
    events: new EventEmitter(),
    textures: { exists: () => true, get: () => ({ setFilter() {} }) },
    anims: { exists: () => true, create() {} },
    add: { sprite: addEffect, particles: addEffect },
    effects,
  };
}

function grant(build, owned) {
  for (const slot of owned) {
    build.grant(slot.id);
    for (let rank = 1; rank < slot.rank; rank++) {
      build.raise(slot.id);
    }
  }
}

function soldier(x, name = 'пехота', y = 360) {
  return Object.assign(Object.create(EnemyUnit.prototype), {
    name, x, y, displayHeight: 100, hitRadius: 46,
    active: true, outOfCombat: false,
    hit(amount) {
      this.hits = this.hits ?? [];
      this.hits.push(amount);
      return false;
    },
    takes: () => true,
  });
}

function makeCombat({ owned = [{ id: 'incendiary', rank: 1 }], damage = 10, random = () => 0 } = {}) {
  const scene = sceneWithFire();
  const shells = [];
  const soldiers = [];
  const drones = [];
  const build = new SpecializationBuild();
  grant(build, owned);
  scene.physics = {
    add: {
      image(x, y) {
        const shell = Object.assign(new Physics.Arcade.Image(null, x, y), {
          rotation: 0,
          destroy() { this.active = false; },
          setBlendMode() { return this; },
        });
        shell.body.prevFrame = { x: x - 27, y: y - 11 };
        shell.body.position = { x: x - 27, y: y - 11 };
        shells.push(shell);
        return shell;
      },
    },
  };
  scene.add.image = (x, y) => ({
    x, y, active: true, rotation: 0,
    setDepth() { return this; },
    setBlendMode() { return this; },
    setRotation(angle) { this.rotation = angle; return this; },
    setScale() { return this; },
    setTint() { return this; },
    setTintMode() { return this; },
    setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
    destroy() { this.active = false; },
  });
  scene.tweens = { add() {} };
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    scene,
    tank: {
      isDead: false,
      tryFire(_rate, _speed, delayMs) {
        return { x: 100, y: 360, angle: 0, delayMs };
      },
      currentMuzzle() { return { x: 100, y: 360, angle: 0 }; },
    },
    shells: {
      add(shell) { return shell; },
      getChildren: () => shells.filter((shell) => shell.active),
      clear() { for (const shell of shells) shell.destroy(); },
    },
    shellFlights: new Map(),
    pendingSecondShotMs: 0,
    cassetteShards: [],
    enemies: { getChildren: () => soldiers },
    enemyShots: { getChildren: () => drones },
    callbacks: { onFieldImpact() {}, markGround() {} },
    effects: { tankShot: { play() {} }, impacts: { play() {} } },
    purchases: {
      blastLevel: 0, damageLevel: damage - 1, knockbackLevel: 0,
      fireRateLevel: 0, flightLevel: 0,
    },
    bonuses: { blast: 0, damage: 0, knockback: 0, speedLevel: 0, flightLevel: 0 },
    specializations: build,
    shellRemainder: 0,
    directRemainder: 0,
    blast: { speed: null, setParticleTint() {}, emitParticleAt() {} },
    incendiaryPatches: new IncendiaryPatches(scene),
    shellKnockback: () => 0,
    hurt(unit, damage, wire, blastAt, strike = 'other', crit = false) {
      if (unit.outOfCombat || !unit.takes(strike)) {
        return;
      }
      if (unit.hit(damage, wire, crit)) {
        unit.kill?.(blastAt);
        this.callbacks.onKill?.(unit.coinReward, unit.scoreReward);
      }
    },
  });
  const previous = Math.random;
  Math.random = random;
  return {
    combat, shells, soldiers, drones, scene, build,
    add(unit) { soldiers.push(unit); return unit; },
    fly(shell, to) {
      const { x, y, body } = shell;
      body.prevFrame = { x: x - 27, y: y - 11 };
      body.position = { x: to - 27, y: y - 11 };
    },
    restore() { Math.random = previous; },
  };
}

test('языки пятна стоят как у напалма и не выходят за рассчитанный радиус', () => {
  const small = firePoints(100, 360, 7);
  assert.equal(small.length, 1);
  const wide = firePoints(100, 360, 64);
  assert.ok(wide.length > small.length);
  assert.ok(wide.length < 20);
  for (const point of wide) {
    assert.ok(Math.hypot(point.x - 100, point.y - 360) <= 64);
  }
  for (let i = 0; i < wide.length; i += 1) {
    for (let j = i + 1; j < wide.length; j += 1) {
      const gap = Math.hypot(wide[i].x - wide[j].x, wide[i].y - wide[j].y);
      assert.ok(gap >= 20);
    }
  }

  const scene = sceneWithFire();
  const patches = new IncendiaryPatches(scene);
  patches.leave(100, 360, 7, 2000, 2);
  assert.equal(patches.snapshot()[0].fires, 1);
  patches.leave(100, 360, 64, 2000, 2);
  assert.ok(patches.snapshot()[0].fires > 1);
  scene.events.emit('shutdown');
});

test('повторный разрыв обновляет пятно, пересечение берёт больший тик', () => {
  const scene = sceneWithFire();
  const patches = new IncendiaryPatches(scene);
  const unit = soldier(100);
  patches.leave(100, 360, 7, 2000, 2);
  patches.leave(102, 360, 7, 2000, 2);
  assert.equal(patches.snapshot().length, 1);
  assert.equal(patches.snapshot()[0].leftMs, 2000);
  patches.tick(1500, [unit], () => true, () => true);
  assert.equal(patches.snapshot()[0].leftMs, 500);
  patches.leave(100, 360, 11, 2000, 3);
  assert.equal(patches.snapshot().length, 1);
  assert.equal(patches.snapshot()[0].leftMs, 2000);
  assert.equal(patches.snapshot()[0].radius, 11);
  assert.equal(patches.snapshot()[0].tick, 3);

  patches.leave(140, 360, 7, 2000, 2);
  const hits = patches.tick(1000, [unit], (target, patch) => Math.abs(target.x - patch.x) <= 50, () => true);
  assert.deepEqual(hits, [{ unit, damage: 3 }]);
  scene.events.emit('shutdown');
  assert.equal(patches.snapshot().length, 0);
});

test('короткий контакт поджигает, после выхода цель догорает срок пятна', () => {
  const scene = sceneWithFire();
  const patches = new IncendiaryPatches(scene);
  const unit = soldier(100);
  patches.leave(100, 360, 40, 2000, 2);
  let inside = true;
  const covers = () => inside;
  assert.deepEqual(patches.tick(16, [unit], covers, () => true), []);
  inside = false;
  assert.deepEqual(patches.tick(984, [unit], covers, () => true), [{ unit, damage: 2 }]);
  assert.equal(patches.snapshot().length, 1);
  assert.deepEqual(patches.tick(1000, [unit], covers, () => true), [{ unit, damage: 2 }]);
  assert.deepEqual(patches.tick(16, [unit], covers, () => true), []);
  scene.events.emit('shutdown');
});

test('наземный разрыв жжёт пехоту раз в секунду', () => {
  const battle = makeCombat();
  const unit = battle.add(soldier(200));
  try {
    battle.combat.shoot();
    battle.fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.combat.incendiaryPatches.snapshot().length, 1);
    assert.equal(battle.combat.incendiaryPatches.snapshot()[0].radius, incendiaryPatchRadius(10, 1));
    assert.deepEqual(unit.hits, [10]);
    battle.combat.tick(983, false, false);
    assert.deepEqual(unit.hits, [10]);
    battle.combat.tick(1, false, false);
    assert.deepEqual(unit.hits, [10, 2]);
    battle.combat.tick(1000, false, false);
    assert.deepEqual(unit.hits, [10, 2, 2]);
  } finally {
    battle.restore();
  }
});

test('попадание по вертолёту поджигает его и не оставляет пятно, пятно само вертолёт не берёт', () => {
  const air = makeCombat();
  const heli = air.add(Object.assign(Object.create(Helicopter.prototype), soldier(200, 'вертолёт'), {
    hitRect: () => ({ left: 170, top: 300, right: 230, bottom: 360 }),
    hitRects: () => [{ left: 170, top: 300, right: 230, bottom: 360 }],
    takes: Helicopter.prototype.takes,
  }));
  try {
    air.combat.shoot();
    air.fly(air.shells[0], 240);
    air.combat.tick(16, false, false);
    assert.equal(air.combat.incendiaryPatches.snapshot().length, 0);
    assert.deepEqual(heli.hits, [10]);
    air.combat.tick(984, false, false);
    assert.deepEqual(heli.hits, [10, 2]);
  } finally {
    air.restore();
  }

  const standing = makeCombat();
  const untouched = standing.add(Object.assign(Object.create(Helicopter.prototype), soldier(200, 'вертолёт'), {
    hitRect: () => ({ left: 170, top: 300, right: 230, bottom: 360 }),
    hitRects: () => [{ left: 170, top: 300, right: 230, bottom: 360 }],
    takes: Helicopter.prototype.takes,
  }));

  const carrierBattle = makeCombat();
  const carrier = carrierBattle.add(Object.assign(Object.create(DroneCarrier.prototype), soldier(200, 'дрономатка'), {
    hitRect: () => ({ left: 150, top: 280, right: 250, bottom: 360 }),
    takes: DroneCarrier.prototype.takes,
  }));
  try {
    carrierBattle.combat.shoot();
    carrierBattle.fly(carrierBattle.shells[0], 240);
    carrierBattle.combat.tick(16, false, false);
    assert.equal(carrierBattle.combat.incendiaryPatches.snapshot().length, 0);
    assert.deepEqual(carrier.hits, [10]);
    carrierBattle.combat.tick(984, false, false);
    assert.deepEqual(carrier.hits, [10, 2]);
  } finally {
    carrierBattle.restore();
  }
  try {
    standing.combat.incendiaryPatches.leave(200, 360, 40, 2000, 2);
    standing.combat.tick(1000, false, false);
    assert.equal(untouched.hits, undefined);
  } finally {
    standing.restore();
  }

  const droneBattle = makeCombat();
  const burst = StrikeDrone.burstAt;
  StrikeDrone.burstAt = () => {};
  const drone = Object.assign(Object.create(StrikeDrone.prototype), {
    x: 200, y: 360, active: true,
    destroy() { this.active = false; },
  });
  droneBattle.drones.push(drone);
  try {
    droneBattle.combat.shoot();
    droneBattle.fly(droneBattle.shells[0], 240);
    droneBattle.combat.tick(16, false, false);
    assert.equal(drone.active, false);
    assert.equal(droneBattle.combat.incendiaryPatches.snapshot().length, 0);
  } finally {
    StrikeDrone.burstAt = burst;
    droneBattle.restore();
  }
});

test('повторный разрыв в том же месте обновляет горение без второго пятна', () => {
  const battle = makeCombat();
  const unit = battle.add(soldier(200));
  try {
    battle.combat.shoot();
    battle.fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    battle.combat.tick(1500, false, false);
    assert.equal(battle.combat.incendiaryPatches.snapshot()[0].leftMs, 484);
    battle.combat.shoot();
    battle.fly(battle.shells.at(-1), 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.combat.incendiaryPatches.snapshot().length, 1);
    assert.equal(battle.combat.incendiaryPatches.snapshot()[0].leftMs, 1984);
    battle.combat.tick(1000, false, false);
    assert.deepEqual(unit.hits, [10, 2, 10, 2]);
  } finally {
    battle.restore();
  }
});

test('фугас расширяет пятно уже увеличенным радиусом взрыва', () => {
  const battle = makeCombat({
    owned: [{ id: 'he', rank: 1 }, { id: 'incendiary', rank: 1 }],
  });
  const near = battle.add(soldier(200, 'в пятне'));
  const far = battle.add(soldier(200, 'вне пятна', 520));
  try {
    battle.combat.shoot();
    battle.fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.combat.incendiaryPatches.snapshot()[0].radius, incendiaryPatchRadius(11, 1));
    battle.combat.tick(1000, false, false);
    assert.ok(near.hits.includes(2));
    assert.equal(far.hits?.includes(2) ?? false, false);
  } finally {
    battle.restore();
  }
});

test('без шанса огня пятно не появляется и воздух не горит, штраф перезарядки остаётся', () => {
  const battle = makeCombat({ random: () => 0.99 });
  const unit = battle.add(soldier(200));
  try {
    battle.combat.shoot();
    battle.fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.combat.incendiaryPatches.snapshot().length, 0);
    assert.deepEqual(unit.hits, [10]);
    battle.combat.tick(1000, false, false);
    assert.deepEqual(unit.hits, [10]);
  } finally {
    battle.restore();
  }

  const air = makeCombat({ random: () => 0.99 });
  const heli = air.add(Object.assign(Object.create(Helicopter.prototype), soldier(200, 'вертолёт'), {
    hitRect: () => ({ left: 170, top: 300, right: 230, bottom: 360 }),
    hitRects: () => [{ left: 170, top: 300, right: 230, bottom: 360 }],
    takes: Helicopter.prototype.takes,
  }));
  try {
    air.combat.shoot();
    air.fly(air.shells[0], 240);
    air.combat.tick(16, false, false);
    assert.equal(air.combat.incendiaryPatches.snapshot().length, 0);
    assert.deepEqual(heli.hits, [10]);
    air.combat.tick(1000, false, false);
    assert.deepEqual(heli.hits, [10]);
  } finally {
    air.restore();
  }
});

test('шанс огня растёт с рангом: на первом 10% проходит, на пятом 40% ещё может не сработать', () => {
  const rank1 = makeCombat({
    owned: [{ id: 'incendiary', rank: 1 }],
    random: () => 0.09,
  });
  rank1.add(soldier(200));
  try {
    rank1.combat.shoot();
    rank1.fly(rank1.shells[0], 240);
    rank1.combat.tick(16, false, false);
    assert.equal(rank1.combat.incendiaryPatches.snapshot().length, 1);
  } finally {
    rank1.restore();
  }

  const rank1Miss = makeCombat({
    owned: [{ id: 'incendiary', rank: 1 }],
    random: () => 0.10,
  });
  rank1Miss.add(soldier(200));
  try {
    rank1Miss.combat.shoot();
    rank1Miss.fly(rank1Miss.shells[0], 240);
    rank1Miss.combat.tick(16, false, false);
    assert.equal(rank1Miss.combat.incendiaryPatches.snapshot().length, 0);
  } finally {
    rank1Miss.restore();
  }

  const rank5 = makeCombat({
    owned: [{ id: 'incendiary', rank: 5 }],
    random: () => 0.39,
  });
  rank5.add(soldier(200));
  try {
    rank5.combat.shoot();
    rank5.fly(rank5.shells[0], 240);
    rank5.combat.tick(16, false, false);
    assert.equal(rank5.combat.incendiaryPatches.snapshot().length, 1);
  } finally {
    rank5.restore();
  }

  const rank5Miss = makeCombat({
    owned: [{ id: 'incendiary', rank: 5 }],
    random: () => 0.40,
  });
  rank5Miss.add(soldier(200));
  try {
    rank5Miss.combat.shoot();
    rank5Miss.fly(rank5Miss.shells[0], 240);
    rank5Miss.combat.tick(16, false, false);
    assert.equal(rank5Miss.combat.incendiaryPatches.snapshot().length, 0);
  } finally {
    rank5Miss.restore();
  }
});

test('осколок кассеты землю не поджигает', () => {
  const battle = makeCombat({
    owned: [{ id: 'incendiary', rank: 1 }, { id: 'cassette', rank: 1 }],
    random: () => 0,
  });
  battle.add(soldier(200));
  try {
    battle.combat.shoot();
    battle.fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.combat.incendiaryPatches.snapshot().length, 1);
    for (let i = 0; i < 40 && battle.combat.cassetteShards.length > 0; i++) {
      battle.combat.tick(16, false, false);
    }
    assert.equal(battle.combat.cassetteShards.length, 0);
    assert.equal(battle.combat.incendiaryPatches.snapshot().length, 1);
  } finally {
    battle.restore();
  }
});
