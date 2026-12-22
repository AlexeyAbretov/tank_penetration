// Пуля пулемёта бьёт ближайшую фигуру на своём отрезке. Дрон ближе солдата забирает пулю.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { MachineGunCombat, EnemyUnit, Physics, StrikeDrone } = await load('./tests/gameFixture.mjs');

function soldier(name, x) {
  return Object.assign(Object.create(EnemyUnit.prototype), {
    name, x, y: 42, displayHeight: 100, hitRadius: 20,
    active: true, outOfCombat: false,
    hits: [],
    hit(damage) { this.hits.push(damage); return false; },
  });
}

function bullet(from, to) {
  const shot = Object.assign(new Physics.Arcade.Image(null, from, 0), {
    destroy() { this.active = false; },
  });
  shot.body.prevFrame = { x: from, y: 0 };
  shot.body.position = { x: to, y: 0 };
  return shot;
}

function gun(shots, units, drones = []) {
  const hits = [];
  return Object.assign(Object.create(MachineGunCombat.prototype), {
    shots: { getChildren: () => shots },
    enemies: { getChildren: () => units },
    enemyShots: { getChildren: () => drones },
    effects: { impacts: { play() { hits.push('удар'); } } },
    scene: {},
    purchases: { mgDamageLevel: 0 },
    bonuses: { mgDamage: 0 },
    hurt(unit, damage) {
      if (unit.outOfCombat || !unit.takes('mg')) {
        return;
      }
      unit.hit(damage);
    },
    hits,
  });
}

test('ближний солдат забирает пулю, дальний на том же отрезке её не получает', () => {
  const near = soldier('ближний', 140);
  const far = soldier('дальний', 200);
  const shot = bullet(100, 240);
  const combat = gun([shot], [far, near]);
  combat.resolveHits();
  assert.equal(shot.active, false);
  assert.deepEqual(near.hits, [1]);
  assert.deepEqual(far.hits, []);
  assert.deepEqual(combat.hits, ['удар']);
});

test('дрон ближе солдата сбивает пулю, солдат остаётся цел', t => {
  t.mock.method(StrikeDrone, 'burstAt', () => {});
  const unit = soldier('солдат', 200);
  const drone = Object.assign(Object.create(StrikeDrone.prototype), {
    x: 140, y: 0, active: true,
    destroy() { this.active = false; },
  });
  const shot = bullet(100, 240);
  const combat = gun([shot], [unit], [drone]);
  combat.resolveHits();
  assert.equal(shot.active, false);
  assert.equal(drone.active, false);
  assert.deepEqual(unit.hits, []);
  assert.deepEqual(combat.hits, []);
});
