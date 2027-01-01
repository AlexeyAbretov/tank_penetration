// Активное время полёта, наведение и выбор цели лазером без запуска игры.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

const { GAME, LaserCombat, RicochetHits, EnemyShot, Rocket, GuidedRocket, StrikeDrone, EnemyUnit, Helicopter, DroneCarrier,
  HeavyShell, HowitzerShell, ProjectileSystem, Tank } =
  await load('./tests/gameFixture.mjs');

// Заглушка Between выбирает левый верхний угол зоны полёта.
function airborne(Unit, y) {
  const unit = Object.assign(Object.create(Unit.prototype), {
    active: true, x: 1200, y, paceWave: 5,
    scene: { registry: new Map() },
    body: {
      enable: true,
      setVelocity(x, y) { this.velocity = { x, y }; },
      stop() { this.setVelocity(0, 0); },
    },
    arm: 'rocket', rocketCount: 3, droneCount: 3,
  });
  unit.march();
  return unit;
}

for (const [Unit, top, speed] of [[Helicopter, 140, 200], [DroneCarrier, 155, 180]]) {
  test(`${Unit.name} сразу меняет скорость в пути и останавливается перед длинным шагом`, t => {
    const unit = airborne(Unit, top);
    const fire = t.mock.method(unit, Unit === Helicopter ? 'fireOne' : 'fireDrone', () => {});
    assert.equal(unit.body.velocity.x, -speed);
    unit.scene.registry.set('enemyHaste', 2);
    unit.syncPace();
    assert.equal(unit.body.velocity.x, -2 * speed);

    // До цели 240 пикселей. За полсекунды не долетит, за 700 мс уже пролетит мимо.
    unit.act(500);
    assert.equal(unit.body.velocity.x, -2 * speed);
    unit.act(700);
    unit.scene.registry.set('enemyHaste', 1);
    unit.syncPace();
    assert.deepEqual(unit.body.velocity, { x: 0, y: 0 });
    assert.equal(unit.x, 1200);
    assert.equal(fire.mock.callCount(), 0);
    unit.act(16);
    assert.equal(fire.mock.callCount(), 1);
  });

  test(`${Unit.name} при сужении поля переносит цель за краем и меняет курс`, t => {
    const width = GAME.width;
    t.after(() => { GAME.width = width; });
    GAME.width = 1920;
    const unit = airborne(Unit, top + 180);
    assert.ok(unit.body.velocity.x > 0);
    GAME.width = 1280;
    unit.followWidth(1920);
    unit.act(16);
    // Цель сдвинулась с 1440 на 960, корпус остался на 1200.
    assert.equal(unit.x, 1200);
    assert.ok(Math.abs(unit.body.velocity.x + 0.8 * speed) < 1e-8);
    assert.ok(Math.abs(unit.body.velocity.y + 0.6 * speed) < 1e-8);
  });
}

function flight(Type, damage = 1) {
  const scene = {
    time: { now: 5000, paused: false },
    registry: new Map([['combat', true]]),
    physics: { world: { isPaused: false }, add: { existing() {} } },
    events: new EventEmitter(),
    textures: { exists: () => true, get: () => ({ setFilter() {} }) },
    add: { existing() {}, particles: () => ({ setDepth() {}, setEmitterAngle() {}, emitParticleAt() {} }) },
  };
  const shot = Type === EnemyShot
    ? new EnemyShot(scene, 800, 300, damage)
    : new Type(scene, 800, 300, damage, { x: 100, y: 300 }, 0);
  const enemyShots = { getChildren: () => [shot] };
  const laser = Object.assign(Object.create(LaserCombat.prototype), { enemyShots });
  const ricochet = Object.assign(Object.create(RicochetHits.prototype), {
    scene, enemyShots, struck: new Map(),
  });
  function step(delta) {
    // Phaser обновляет метку кадра даже при остановленных часах.
    scene.time.now += delta;
    shot.preUpdate(scene.time.now, delta);
  }
  return { shot, scene, step, laser, ricochet };
}

for (const Type of [EnemyShot, Rocket, GuidedRocket, StrikeDrone, HeavyShell, HowitzerShell]) {
  test(`${Type.name} отскакивает от грани входа независимо от поворота картинки`, t => {
    // Середина случайного диапазона даёт внешнюю нормаль грани.
    t.mock.method(Math, 'random', () => 0.5);
    const box = Tank.hullBox();
    const tank = {
      x: 150, y: 300, shake: { x: 0, y: 0 },
      containsPoint(x, y) { return Tank.inBox(x - this.x, y - this.y, box); },
    };
    const arc = Type === HowitzerShell;
    const x = tank.x + box.x + (arc ? box.w / 2 : box.w - 1);
    const y = tank.y + box.y + (arc ? 1 : box.h / 2);
    for (const turn of [0, Math.PI]) {
      const { scene, shot, step } = flight(Type, 7);
      if (arc) {
        shot.launchArc({ x: x + 340, y }, { x, y });
        assert.ok(shot.body.velocity.y < 0);
        step(1000);
        assert.ok(shot.body.velocity.y > 0);
      } else {
        shot.launch(Math.PI, 300);
      }
      shot.setPosition(x, y);
      const incoming = shot.body.velocity;
      scene.registry.set('enemyHaste', 2);
      shot.syncPace();
      assert.ok(Math.abs(shot.body.velocity.x - 2 * incoming.x) < 1e-8);
      assert.ok(Math.abs(shot.body.velocity.y - 2 * incoming.y) < 1e-8);
      shot.setRotation(shot.rotation + turn);
      Object.assign(shot.body, { position: { x, y }, prevFrame: { x: x + 1, y } });
      const absorbed = [];
      const system = new ProjectileSystem(scene, tank, { getChildren: () => [shot] }, 100,
        () => assert.fail('Урон по базе'), { bulletHit: { play() {} } }, () => null, () => {},
        { noteAbsorb: damage => absorbed.push(damage), noteRicochet() {} });
      system.tick();
      const speed = 2 * Math.hypot(incoming.x, incoming.y);
      assert.ok(Math.abs(shot.body.velocity.x - (arc ? 0 : speed)) < 1e-8);
      assert.ok(Math.abs(shot.body.velocity.y - (arc ? -speed : 0)) < 1e-8);
      assert.equal(tank.containsPoint(shot.x, shot.y), false);
      assert.deepEqual(shot.body.prevFrame, shot.body.position);
      shot.setPosition(x, y);
      system.tick();
      assert.deepEqual(absorbed, [7]);
      assert.equal(shot.damage, 7);
    }
  });

  test(`${Type.name} после рикошета наносит свой урон солдату, вертолёту и дрономатке по одному разу`, t => {
    t.mock.method(Rocket, 'burstAt', () => {});
    const { ricochet, shot } = flight(Type, 7);
    const units = [EnemyUnit, Helicopter, DroneCarrier].map((Unit, i) => Object.assign(Object.create(Unit.prototype), {
      active: true, outOfCombat: false, x: 850 + i * 100, y: 300, displayHeight: 0, hitRadius: 20,
      originX: Unit.placed?.originX ?? 0.5, originY: Unit.placed?.originY ?? 0.62,
      scaleX: Unit.placed?.scale ?? 1, scaleY: Unit.placed?.scale ?? 1,
      hits: [],
      hit(damage) { this.hits.push(damage); return false; },
    }));
    Object.assign(ricochet, {
      enemies: { getChildren: () => units },
      effects: { impacts: { play() {} }, rocketSounds: { playHit() {} } },
      hurt(unit, damage) {
        if (unit.outOfCombat || !unit.takes('ricochet')) {
          return;
        }
        unit.hit(damage, false, false);
      },
    });
    shot.bounce(0);
    // Первый шаг заканчивается внутри вертолёта. Второй снова задевает его и долетает до дрономатки.
    for (const x of [950, 1100]) {
      shot.body.prevFrame = { x: shot.x, y: shot.y };
      shot.body.position = { x, y: shot.y };
      ricochet.resolve();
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
    const { scene, shot, step, laser } = flight(Type);
    step(1000);
    assert.equal(shot.flownMs(), 0);
    shot.launch(Math.PI, 300);
    step(50);
    const angle = shot.rotation;
    scene.time.paused = true;
    step(1000);
    assert.equal(shot.flownMs(), 50);
    assert.equal(laser.randomAirTarget(), null);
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
    assert.equal(laser.randomAirTarget(), null);
    step(1);
    assert.equal(laser.randomAirTarget(), shot);
    shot.active = false;
    assert.equal(laser.randomAirTarget(), null);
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
