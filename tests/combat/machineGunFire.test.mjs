// Пулемёт башни ждёт врага в кадре и не тратит очередь по пустому полю.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { GAME, MachineGunCombat, soldier } = await load('./tests/gameFixture.mjs');

function bullet() {
  return {
    setDepth() { return this; },
    setBlendMode() { return this; },
    setRotation() { return this; },
    setVelocity() { return this; },
    body: { setAllowGravity() {}, setCircle() {} },
  };
}

function gun(units, bullets = 1) {
  const shots = [];
  const combat = Object.assign(Object.create(MachineGunCombat.prototype), {
    cooldown: 0,
    burstLeft: 0,
    enemies: { getChildren: () => units },
    shots: { add() {} },
    purchases: {
      machineGun: {
        muzzle: () => ({ x: 120, y: 300, angle: 0 }),
        dropCasing() {},
      },
      mgFireRateLevel: 0,
      mgFlightLevel: 0,
    },
    bonuses: { mgBullets: bullets, mgSpeedLevel: 0, mgFlightLevel: 0 },
    live: () => true,
    effects: { tankMgShot: { play() { shots.push('очередь'); } } },
    scene: { physics: { add: { image: () => bullet() } } },
    fired: shots,
  });
  return combat;
}

test('пулемёт молчит, пока враг ещё не вошёл в кадр, и стреляет после входа', () => {
  const waiting = soldier(0);
  waiting.x = GAME.width + 40;
  const combat = gun([waiting]);

  combat.tick(16);
  assert.deepEqual(combat.fired, []);
  assert.equal(combat.burstLeft, 0);

  waiting.x = 500;
  combat.tick(16);
  assert.deepEqual(combat.fired, ['очередь']);
});

test('начатая очередь ждёт врага и не тратит оставшиеся пули по пустому полю', () => {
  const unit = soldier(0);
  const combat = gun([unit], 3);

  combat.tick(16);
  assert.equal(combat.burstLeft, 2);
  assert.equal(combat.fired.length, 1);

  unit.x = GAME.width + 40;
  combat.tick(100);
  assert.equal(combat.burstLeft, 2);
  assert.equal(combat.fired.length, 1);

  unit.x = 500;
  combat.tick(16);
  assert.equal(combat.burstLeft, 1);
  assert.equal(combat.fired.length, 2);
});

test('перезарядка пулемёта идёт и пока на поле никого нет', () => {
  const combat = gun([]);
  combat.cooldown = 40;
  combat.tick(16);
  assert.equal(combat.cooldown, 24);
  assert.deepEqual(combat.fired, []);
});
