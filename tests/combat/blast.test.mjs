// Радиус взрыва снаряда, потолки уровней и масштаб вспышки без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const {
  CombatSystem,
  HowitzerShell,
  Rocket,
  ShellCombat,
  StrikeDrone,
  Tank,
  blastRadiusFor,
  maxProgressBlastLevel,
  maxShopBlastLevel,
} = await load('./tests/gameFixture.mjs');

function blastGroup(t) {
  const shots = new Set();
  const sizes = [];
  const events = [];
  function add(Type, x) {
    const shot = Object.assign(Object.create(Type.prototype), {
      active: true, x, y: 100,
      destroy() {
        this.active = false;
        shots.delete(this);
        events.push(x);
      },
      hurt() { this.destroy(); },
      down() { this.destroy(); },
    });
    shots.add(shot);
    return shot;
  }
  t.mock.method(StrikeDrone, 'burstAt', (_, x) => events.push(`burst ${x}`));
  const enemyShots = {
    getChildren() {
      const snapshot = Array.from(shots);
      sizes.push(snapshot.length);
      return snapshot;
    },
  };
  return { add, enemyShots, sizes, events };
}

test('разрыв сначала сбивает соседних дронов, затем поражает снаряды САУ', t => {
  const { add, enemyShots, sizes, events } = blastGroup(t);
  add(HowitzerShell, 101);
  add(HowitzerShell, 102);
  add(StrikeDrone, 103);
  add(StrikeDrone, 104);
  add(StrikeDrone, 105).active = false;
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    enemyShots, enemies: { getChildren: () => [] }, shellFlights: new Map(),
    callbacks: { stats: { noteAirDown: kind => events.push(kind) } },
    effects: { impacts: { play: () => events.push('impact') } },
    playBlast() {}, blastRadius: () => 10, howitzerDamage: () => 1,
    onBlast: () => events.push('end'),
  });
  combat.detonateShell({ active: true, destroy() {} }, 100, 100);
  assert.deepEqual(events, ['impact', 103, 'burst 103', 'drone', 104, 'burst 104', 'drone', 101, 102, 'end']);
  assert.deepEqual(sizes, [5, 3]);
});

test('ЭМИ гасит ракеты до дронов, атомный взрыв видит новые цели в порядке группы', t => {
  const { add, enemyShots, sizes, events } = blastGroup(t);
  add(StrikeDrone, 1);
  add(StrikeDrone, 2);
  add(Rocket, 3);
  add(Rocket, 4);
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
    enemyShots, enemies: { getChildren: () => [{ active: true, outOfCombat: true }] },
    scene: { textures: { exists: () => false }, registry: new Map() },
    purchases: {}, callbacks: {},
    effects: { rocketBurst: { play: () => events.push('rockets') } },
  });
  combat.pulseEmp(100);
  assert.deepEqual(events, [3, 4, 'rockets', 1, 'burst 1', 2, 'burst 2']);
  assert.deepEqual(sizes, [4, 2]);

  events.length = 0;
  add(HowitzerShell, 5);
  add(StrikeDrone, 6);
  add(HowitzerShell, 7);
  combat.detonateNuclear();
  assert.deepEqual(events, [5, 6, 7]);
  assert.deepEqual(sizes, [4, 2, 3]);
});

test('радиус взрыва растёт шагом 2 от базы 10 и останавливается на 64', () => {
  assert.equal(blastRadiusFor(0), 10);
  assert.equal(blastRadiusFor(1), 12);
  assert.equal(blastRadiusFor(13), 36);
  assert.equal(blastRadiusFor(27), 64);
  assert.equal(blastRadiusFor(28), 64);
  assert.equal(maxShopBlastLevel(0), 27);
  assert.equal(maxShopBlastLevel(16), 11);
  assert.equal(maxProgressBlastLevel, 16);
});

test('вспышка и искры держат стартовый размер при радиусе 10 и растут вместе с кругом', () => {
  assert.equal(Tank.blastFlashScale(10), 20 / 48);
  assert.equal(Tank.blastFlashScale(64), 128 / 48);
  assert.equal(Tank.blastFlashScale(0), 0.55);
  assert.equal(Tank.blastSparkScale(10), 1);
  assert.equal(Tank.blastSparkScale(20), 2);
  assert.equal(Tank.blastSparkScale(0), 1);
});
