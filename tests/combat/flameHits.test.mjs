// Струя и костры огнемёта бьют корпус, а не одну середину длинной машины.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { CombatSystem } = await load('./tests/gameFixture.mjs');
const { FlameTank } = await load('./src/entities/FlameTank.ts');

const muzzle = { x: 154, y: 236 };
const reach = 1280 * FlameTank.shop.reach;

function tipToward(y) {
  const dy = Math.max(-reach, Math.min(reach, y - muzzle.y));
  const angle = Math.asin(dy / reach);
  return {
    x: muzzle.x + Math.cos(angle) * reach,
    y: muzzle.y + Math.sin(angle) * reach,
  };
}

function btrAtGunLine() {
  const scale = 1.7;
  const left = 640 + (38 - 140) * scale;
  const top = 206 + (34 - 59) * scale;
  const rect = { left, top, right: left + 194 * scale, bottom: top + 65 * scale };
  return {
    active: true,
    outOfCombat: false,
    hp: 400,
    rect,
    hitRect() { return this.rect; },
    hitCenter() {
      return { x: (this.rect.left + this.rect.right) / 2, y: (this.rect.top + this.rect.bottom) / 2 };
    },
    takes: () => true,
    hit(damage) {
      this.hp = Math.max(0, this.hp - damage);
      return this.hp === 0;
    },
  };
}

function flameCombat(unit, ignited) {
  return Object.assign(Object.create(CombatSystem.prototype), {
    enemies: { getChildren: () => [unit] },
    purchases: { flameDamageLevel: 0 },
    bonuses: { flameDamage: 0 },
    burns: { ignite: (target) => ignited.push(target), isBurning: () => false },
    callbacks: { onKill() {} },
    effects: { vehicleExplosion: { play() {} }, infantryDeath: { play() {} } },
  });
}

test('струя снимает здоровье БТР на рубеже и поджигает корпус', () => {
  const unit = btrAtGunLine();
  const ignited = [];
  const combat = flameCombat(unit, ignited);
  const to = tipToward(unit.hitCenter().y);
  combat.scorchStream(muzzle, to, new Set());
  assert.equal(unit.hp, 400 - FlameTank.shop.streamDamage);
  assert.deepEqual(ignited, [unit]);
});

test('круглая цель по-прежнему получает урон, только если струя накрыла центр', () => {
  const unit = {
    active: true,
    outOfCombat: false,
    hp: 20,
    hitRect: () => null,
    hitCenter() { return { x: this.x, y: this.y }; },
    takes: () => true,
    hit(damage) {
      this.hp = Math.max(0, this.hp - damage);
      return this.hp === 0;
    },
    x: 300,
    y: 236,
  };
  const ignited = [];
  const combat = flameCombat(unit, ignited);
  combat.scorchStream(muzzle, { x: muzzle.x + reach, y: muzzle.y }, new Set());
  assert.equal(unit.hp, 20 - FlameTank.shop.streamDamage);
  unit.x = 700;
  unit.hp = 20;
  ignited.length = 0;
  combat.scorchStream(muzzle, { x: muzzle.x + reach, y: muzzle.y }, new Set());
  assert.equal(unit.hp, 20);
  assert.deepEqual(ignited, []);
});

test('костёр на конце струи тоже бьёт нос БТР и поджигает его', () => {
  const unit = btrAtGunLine();
  const ignited = [];
  const combat = flameCombat(unit, ignited);
  const point = tipToward(unit.hitCenter().y);
  const patch = {
    points: [point, { x: point.x, y: point.y + 24 }],
    hit: new Set(),
  };
  combat.scorchPatch(patch);
  assert.equal(unit.hp, 400 - FlameTank.shop.patchDamage);
  assert.deepEqual(ignited, [unit]);
});
