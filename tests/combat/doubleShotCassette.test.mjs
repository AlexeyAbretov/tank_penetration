// Двойной выстрел и кассета меняют сам выстрел: второй снаряд, штраф урона и распад.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };

const {
  ShellCombat,
  EnemyUnit,
  Phaser,
  Physics,
  SpecializationBuild,
  fireDelayFor,
} = await load('./tests/gameFixture.mjs');
const { shotReloadMs } = await load('./src/specializations/specializationShot.ts');

function grant(build, owned) {
  for (const slot of owned) {
    build.grant(slot.id);
    for (let rank = 1; rank < slot.rank; rank++) {
      build.raise(slot.id);
    }
  }
}

function sprite(x, y) {
  return {
    x, y, active: true, rotation: 0,
    setDepth() { return this; },
    setBlendMode() { return this; },
    setRotation(angle) { this.rotation = angle; return this; },
    setScale() { return this; },
    setTint() { return this; },
    setTintMode() { return this; },
    setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
    destroy() { this.active = false; },
  };
}

function makeCombat({ owned = [], random = () => 0.99, damage = 10 } = {}) {
  const shells = [];
  const shots = [];
  const hits = [];
  const casings = [];
  const grounds = [];
  const build = new SpecializationBuild();
  grant(build, owned);
  const soldiers = [];
  const scene = {
    physics: {
      add: {
        image(x, y, key) {
          const shell = Object.assign(new Physics.Arcade.Image(null, x, y), {
            key,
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
    },
    add: {
      image(x, y) { return sprite(x, y); },
    },
    textures: {
      exists: (key) => key === 'tank-shell' || key === 'tank-shell-cassette' || key === 'shell',
    },
    tweens: { add() {} },
  };
  const tank = {
    isDead: false,
    tryFire(_rate, _speed, delayMs) {
      shots.push(delayMs);
      return { x: 100, y: 360, angle: 0 };
    },
    currentMuzzle() { return { x: 100, y: 360, angle: 0 }; },
  };
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    scene,
    tank,
    shells: {
      add(shell) { return shell; },
      getChildren: () => shells.filter((shell) => shell.active),
      clear() { for (const shell of shells) shell.destroy(); },
    },
    shellFlights: new Map(),
    pendingSecondShotMs: 0,
    incendiaryPatches: { clear() {}, tick: () => [] },
    enemies: { getChildren: () => soldiers },
    enemyShots: { getChildren: () => [] },
    callbacks: {
      onTankShot() { casings.push(1); },
      markGround(kind, x, y) { grounds.push([kind, x, y]); },
    },
    effects: { tankShot: { play() {} }, impacts: { play() {} } },
    purchases: {
      blastLevel: 0, damageLevel: damage - 1, knockbackLevel: 0,
      fireRateLevel: 0, flightLevel: 0,
    },
    bonuses: { blast: 0, damage: 0, knockback: 0, speedLevel: 0, flightLevel: 0 },
    specializations: build,
    blast: {
      speed: null,
      setParticleTint() {},
      emitParticleAt() {},
    },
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
  combat.cassette = combat.createCassette();
  const previous = Math.random;
  Math.random = random;
  return {
    combat, shells, shots, hits, casings, grounds, soldiers, build,
    // CombatSystem.tick обрабатывает ввод до шага оружия в том же кадре.
    fireFrame(delta) {
      combat.shoot();
      combat.tick(delta);
    },
    addSoldier(x, name = 'цель') {
      soldiers.push(Object.assign(Object.create(EnemyUnit.prototype), {
        name, x, y: 402, displayHeight: 100, hitRadius: 46,
        active: true, outOfCombat: false,
        hit(amount) { hits.push([name, amount]); return false; },
      }));
    },
    addHull(left, right, name = 'корпус') {
      soldiers.push(Object.assign(Object.create(EnemyUnit.prototype), {
        name, x: (left + right) / 2, y: 402, displayHeight: 100,
        active: true, outOfCombat: false,
        hitRect: () => ({ left, top: 330, right, bottom: 400 }),
        hit(amount) { hits.push([name, amount]); return false; },
      }));
    },
    restore() { Math.random = previous; },
  };
}

function fly(shell, to) {
  const { x, y, body } = shell;
  body.prevFrame = { x: x - 27, y: y - 11 };
  body.position = { x: to - 27, y: y - 11 };
}

test('второй снаряд выходит на пятом шаге по 16 мс после выстрела', (t) => {
  const battle = makeCombat({ owned: [{ id: 'doubleShot', rank: 1 }], random: () => 0 });
  t.after(battle.restore);
  battle.fireFrame(16);
  assert.equal(battle.shells.length, 1);
  for (let step = 1; step <= 5; step++) {
    battle.combat.tick(16);
    assert.equal(battle.shells.length, step === 5 ? 2 : 1, `шаг ${step}`);
  }
});

test('очистка поля отменяет второй снаряд даже за 1 мс до выстрела', (t) => {
  const battle = makeCombat({ owned: [{ id: 'doubleShot', rank: 1 }], random: () => 0 });
  t.after(battle.restore);
  battle.fireFrame(16);
  battle.combat.tick(79);
  battle.combat.clear();
  battle.combat.tick(100);
  assert.equal(battle.shells.length, 1);
});

test('после длинного кадра дубль ждёт 79 + 1 мс боя и выходит из текущего дула', () => {
  const battle = makeCombat({
    owned: [{ id: 'doubleShot', rank: 1 }],
    random: () => 0,
  });
  try {
    battle.fireFrame(120);
    assert.equal(battle.shells.length, 1);
    assert.equal(battle.casings.length, 1);
    assert.deepEqual(battle.shots, [1800]);
    battle.combat.tick(79);
    battle.combat.tick(0);
    assert.equal(battle.shells.length, 1);
    battle.combat.tank.currentMuzzle = () => ({ x: 95, y: 380, angle: 0.4 });
    battle.combat.tick(1);
    assert.equal(battle.shells.length, 2);
    const second = battle.shells[1];
    assert.deepEqual([second.x, second.y], [95, 380]);
    assert.ok(Math.abs(second.rotation - 0.4) <= 4 * Math.PI / 180 + 1e-10);
    assert.equal(battle.casings.length, 1);
    assert.equal(battle.shots.length, 1);
  } finally {
    battle.restore();
  }
});

test('без шанса второго снаряда выстрел остаётся одиночным, штраф урона всё равно действует', () => {
  const battle = makeCombat({
    owned: [{ id: 'doubleShot', rank: 1 }],
    random: () => 0.99,
    damage: 10,
  });
  battle.addSoldier(200);
  try {
    battle.fireFrame(16);
    battle.combat.tick(80);
    assert.equal(battle.shells.filter((shell) => shell.active).length, 1);
    fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.deepEqual(battle.hits, [['цель', 7.5]]);
  } finally {
    battle.restore();
  }
});

test('шанс второго снаряда растёт с рангом, штраф перезарядки остаётся', () => {
  assert.equal(shotReloadMs(fireDelayFor(0, 0), [{ id: 'doubleShot', rank: 1 }]), 1800);
  assert.equal(shotReloadMs(fireDelayFor(0, 0), [{ id: 'doubleShot', rank: 5 }]), 1800);

  const rank1 = makeCombat({
    owned: [{ id: 'doubleShot', rank: 1 }],
    random: () => 0.5,
  });
  try {
    rank1.fireFrame(16);
    rank1.combat.tick(80);
    assert.equal(rank1.shells.filter((shell) => shell.active).length, 1);
  } finally {
    rank1.restore();
  }

  const rank5 = makeCombat({
    owned: [{ id: 'doubleShot', rank: 5 }],
    random: () => 0.5,
  });
  try {
    rank5.fireFrame(16);
    rank5.combat.tick(80);
    assert.equal(rank5.shells.filter((shell) => shell.active).length, 2);
  } finally {
    rank5.restore();
  }

  const rank5Miss = makeCombat({
    owned: [{ id: 'doubleShot', rank: 5 }],
    random: () => 0.70,
  });
  try {
    rank5Miss.fireFrame(16);
    rank5Miss.combat.tick(80);
    assert.equal(rank5Miss.shells.filter((shell) => shell.active).length, 1);
  } finally {
    rank5Miss.restore();
  }
});

test('кассета после разрыва выпускает осколки, осколок снова не распадается и землю не метит', () => {
  const battle = makeCombat({
    owned: [{ id: 'cassette', rank: 1 }],
    random: () => 0,
    damage: 10,
  });
  battle.addSoldier(200, 'передний');
  battle.addSoldier(310, 'дальний');
  try {
    battle.combat.shoot();
    assert.equal(battle.shells.length, 1);
    fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.grounds.length, 1);
    assert.equal(battle.combat.cassette.shards.length, 3);
    const before = battle.combat.cassette.shards.length;
    for (let i = 0; i < 40 && battle.combat.cassette.shards.length > 0; i++) {
      battle.combat.tick(16, false, false);
    }
    assert.equal(battle.combat.cassette.shards.length, 0);
    assert.equal(battle.grounds.length, 1);
    assert.ok(battle.hits.some(([name]) => name === 'передний'));
    assert.ok(before === 3);
  } finally {
    battle.restore();
  }
});

test('сужение поля сдвигает осколки за краем, очистка уничтожает весь веер', t => {
  const battle = makeCombat({ owned: [{ id: 'cassette', rank: 1 }], random: () => 0 });
  t.after(battle.restore);
  battle.addSoldier(200);
  const { combat } = battle;
  combat.shoot();
  fly(battle.shells[0], 240);
  combat.tick(16);
  const sprites = combat.cassette.shards.map(shard => shard.sprite);
  assert.equal(sprites.length, 3);
  const x = sprites[0].x;
  assert.ok(x > 154);
  combat.pullPast(0.5, 150);
  assert.equal(sprites[0].x, x / 2);
  combat.clear();
  assert.equal(combat.cassette.shards.length, 0);
  assert.ok(sprites.every(sprite => !sprite.active));
});

test('осколки кассеты выходят из длинного корпуса и бьют цель за ним', t => {
  const rolls = t.mock.fn(() => 0);
  const distances = t.mock.method(Phaser.Math, 'FloatBetween');
  const battle = makeCombat({
    owned: [{ id: 'cassette', rank: 1 }],
    random: rolls,
    damage: 10,
  });
  // Корпус 188 px, как у тяжёлого танка. Полёт осколка 90–130 px с ближней грани его не покидает.
  battle.addHull(180, 368, 'корпус');
  battle.addSoldier(430, 'сзади');
  const events = [];
  battle.combat.callbacks.stats = {
    noteTankShot() { events.push('shot'); },
    noteTankHit() { events.push('hit'); },
    noteCassetteSplit() { events.push('split'); },
  };
  battle.combat.callbacks.onKill = (coins, score) => events.push([coins, score]);
  Object.assign(battle.soldiers[1], {
    coinReward: 2, scoreReward: 5,
    hit(amount) { battle.hits.push([this.name, amount]); return true; },
    kill() { this.outOfCombat = true; },
  });
  try {
    battle.combat.shoot();
    fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.combat.cassette.shards.length, 3);
    for (let i = 0; i < 40 && battle.combat.cassette.shards.length > 0; i++) {
      battle.combat.tick(16, false, false);
    }
    assert.equal(battle.combat.cassette.shards.length, 0);
    assert.deepEqual(battle.hits, [['корпус', 8], ['сзади', 3]]);
    assert.deepEqual(events, ['shot', 'hit', 'split', [2, 5]]);
    assert.equal(rolls.mock.callCount(), 1);
    assert.equal(distances.mock.callCount(), 3);
  } finally {
    battle.restore();
  }
});

test('золотая картинка кассеты только у снаряда, который распадётся', () => {
  const hit = makeCombat({
    owned: [{ id: 'cassette', rank: 1 }],
    random: () => 0,
  });
  try {
    hit.combat.shoot();
    assert.equal(hit.shells[0].key, 'tank-shell-cassette');
  } finally {
    hit.restore();
  }

  const miss = makeCombat({
    owned: [{ id: 'cassette', rank: 1 }],
    random: () => 0.99,
  });
  try {
    miss.combat.shoot();
    assert.equal(miss.shells[0].key, 'tank-shell');
  } finally {
    miss.restore();
  }
});

test('без шанса распада кассета осколков не выпускает, штраф урона разрыва остаётся', () => {
  const battle = makeCombat({
    owned: [{ id: 'cassette', rank: 1 }],
    random: () => 0.99,
    damage: 10,
  });
  battle.addSoldier(200);
  try {
    battle.combat.shoot();
    fly(battle.shells[0], 240);
    battle.combat.tick(16, false, false);
    assert.equal(battle.combat.cassette.shards.length, 0);
    assert.deepEqual(battle.hits, [['цель', 8]]);
  } finally {
    battle.restore();
  }
});

test('шанс распада на первом ранге 10%, на пятом 60%', () => {
  const rank1 = makeCombat({
    owned: [{ id: 'cassette', rank: 1 }],
    random: () => 0.09,
  });
  rank1.addSoldier(200);
  try {
    rank1.combat.shoot();
    fly(rank1.shells[0], 240);
    rank1.combat.tick(16, false, false);
    assert.equal(rank1.combat.cassette.shards.length, 3);
  } finally {
    rank1.restore();
  }

  const rank1Miss = makeCombat({
    owned: [{ id: 'cassette', rank: 1 }],
    random: () => 0.10,
  });
  rank1Miss.addSoldier(200);
  try {
    rank1Miss.combat.shoot();
    fly(rank1Miss.shells[0], 240);
    rank1Miss.combat.tick(16, false, false);
    assert.equal(rank1Miss.combat.cassette.shards.length, 0);
  } finally {
    rank1Miss.restore();
  }

  const rank5 = makeCombat({
    owned: [{ id: 'cassette', rank: 5 }],
    random: () => 0.59,
  });
  rank5.addSoldier(200);
  try {
    rank5.combat.shoot();
    fly(rank5.shells[0], 240);
    rank5.combat.tick(16, false, false);
    assert.equal(rank5.combat.cassette.shards.length, 5);
  } finally {
    rank5.restore();
  }

  const rank5Miss = makeCombat({
    owned: [{ id: 'cassette', rank: 5 }],
    random: () => 0.60,
  });
  rank5Miss.addSoldier(200);
  try {
    rank5Miss.combat.shoot();
    fly(rank5Miss.shells[0], 240);
    rank5Miss.combat.tick(16, false, false);
    assert.equal(rank5Miss.combat.cassette.shards.length, 0);
  } finally {
    rank5Miss.restore();
  }
});
