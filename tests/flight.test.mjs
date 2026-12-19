// Активное время полёта, наведение и выбор цели лазером без запуска игры.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from './load.mjs';

const { CombatSystem, EnemyShot, Rocket, GuidedRocket, StrikeDrone, EnemyUnit, Helicopter, DroneCarrier } =
  await load('./tests/gameFixture.mjs');

function flight(Type, damage = 1) {
  const scene = {
    time: { now: 5000, paused: false },
    registry: new Map([['combat', true]]),
    physics: { world: { isPaused: false }, add: { existing() {} } },
    events: new EventEmitter(),
    textures: { exists: () => true },
    add: { existing() {}, particles: () => ({ setDepth() {} }) },
  };
  const shot = Type === EnemyShot
    ? new EnemyShot(scene, 800, 300, damage)
    : new Type(scene, 800, 300, damage, { x: 100, y: 300 }, 0);
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
    scene, enemyShots: { getChildren: () => [shot] },
  });
  function step(delta) {
    // Phaser обновляет метку кадра даже при остановленных часах.
    scene.time.now += delta;
    shot.preUpdate(scene.time.now, delta);
  }
  return { shot, scene, step, combat };
}

for (const Type of [EnemyShot, Rocket]) {
  test(`${Type.name} после рикошета наносит свой урон солдату, вертолёту и дрономатке по одному разу`, t => {
    t.mock.method(Rocket, 'burstAt', () => {});
    const { combat, shot } = flight(Type, 7);
    const units = [EnemyUnit, Helicopter, DroneCarrier].map((Unit, i) => Object.assign(Object.create(Unit.prototype), {
      active: true, outOfCombat: false, x: 850 + i * 100, y: 300, displayHeight: 0, hitRadius: 20,
      hits: [],
      hit(damage) { this.hits.push(damage); return false; },
    }));
    Object.assign(combat, {
      enemies: { getChildren: () => units },
      ricochetStruck: new Map(),
      effects: { impacts: { play() {} }, rocketSounds: { playHit() {} } },
    });
    shot.bounce(0);
    // Первый шаг заканчивается внутри вертолёта. Второй снова задевает его и долетает до дрономатки.
    for (const x of [950, 1100]) {
      shot.body.prevFrame = { x: shot.x, y: shot.y };
      shot.body.position = { x, y: shot.y };
      combat.resolveRicochetHits();
      assert.equal(shot.active, true);
      shot.x = x;
    }
    assert.deepEqual(units.map(unit => unit.hits), [[7], [7], [7]]);
  });
}

test('у воздушных целей сохраняются ограничения для остальных источников урона', () => {
  for (const Unit of [Helicopter, DroneCarrier]) {
    const unit = Object.create(Unit.prototype);
    assert.equal(unit.takes('other'), false);
    assert.equal(unit.takes('ion'), Unit === Helicopter);
  }
});

for (const Type of [Rocket, GuidedRocket, StrikeDrone]) {
  test(`${Type.name} доступен лазеру ровно с 200 мс полёта независимо от пауз и темпа`, () => {
    const { scene, shot, step, combat } = flight(Type);
    step(1000);
    assert.equal(shot.flownMs(), 0);
    shot.launch(Math.PI, 300);
    step(50);
    const angle = shot.rotation;
    scene.time.paused = true;
    step(1000);
    assert.equal(shot.flownMs(), 50);
    assert.equal(combat.randomAirTarget(), null);
    scene.time.paused = false;
    scene.physics.world.isPaused = true;
    step(1000);
    scene.physics.world.isPaused = false;
    scene.registry.set('combat', false);
    step(1000);
    assert.equal(shot.flownMs(), 50);
    assert.equal(shot.rotation, angle);

    scene.registry.set('combat', true);
    scene.registry.set('enemyHaste', 3);
    step(149);
    assert.equal(shot.flownMs(), 199);
    assert.equal(combat.randomAirTarget(), null);
    step(1);
    assert.equal(combat.randomAirTarget(), shot);
    shot.active = false;
    assert.equal(combat.randomAirTarget(), null);
  });
}

test('после паузы ракета продолжает подъём, а темп ускоряет её поворот', () => {
  const { scene, shot, step } = flight(GuidedRocket);
  shot.launch(Math.PI, 300);
  step(50);
  scene.time.paused = true;
  step(1000);
  scene.time.paused = false;
  scene.registry.set('enemyHaste', 2);
  step(50);
  const angle = Math.PI + GuidedRocket.turnRate * 0.15;
  assert.ok(Math.abs(shot.body.velocity.y - Math.sin(angle) * 600) < 1e-8);
  step(200);
  const lift = GuidedRocket.climb * (1 - 300 / GuidedRocket.climbMs);
  assert.ok(Math.abs(Math.tan(shot.rotation) - lift) < 1e-8);
});

test('темп ускоряет винты дрона, после рикошета он сохраняет новый курс', () => {
  const { scene, shot, step } = flight(StrikeDrone);
  scene.registry.set('enemyHaste', 2);
  shot.flyOut(true, 60);
  step(50);
  assert.equal(shot.frame.name, '1');
  assert.equal(shot.body.velocity.y, -2 * StrikeDrone.speed);
  shot.y -= 60;
  step(10);
  shot.bounce(0);
  step(50);
  assert.equal(shot.body.velocity.x, 2 * StrikeDrone.speed);
  assert.equal(shot.frame.name, '2');
  assert.equal(shot.flownMs(), 110);
});
