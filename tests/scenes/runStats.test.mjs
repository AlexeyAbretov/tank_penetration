// Счётчики партии без клиента: урон без перебора, промах, поглощение, касание и стена.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { EnemyFactory } = await load('./src/entities/enemies/EnemyFactory.ts');
const { CombatSystem } = await load('./src/systems/combat/CombatSystem.ts');
const { RunStats } = await load('./src/scenes/RunStats.ts');
const { emptyRunStats, readDefeatReport, readRunStats } = await load('./src/saves/runStatsSave.ts');
const { setDifficulty } = await load('./src/difficulty.ts');

class Item extends EventEmitter {
  visible = true;
  active = true;
  setPosition() { return this; }
  setOrigin() { return this; }
  setDepth() { return this; }
  setScale() { return this; }
  setSize() { return this; }
  setVisible() { return this; }
}
for (const method of ['setAlpha', 'setTexture']) {
  Item.prototype[method] = function () { return this; };
}

function assault() {
  const body = {
    enable: true,
    velocity: { x: -40, y: 0 },
    setAllowGravity() {},
    setSize() {},
    setOffset() {},
    setImmovable() {},
    stop() { this.velocity.x = 0; this.velocity.y = 0; },
    setVelocity(x, y) { this.velocity = { x, y }; },
    setVelocityX(x) { this.velocity.x = x; },
    setVelocityY(y) { this.velocity.y = y; },
  };
  const scene = {
    registry: { get: () => 1 },
    tweens: { killTweensOf() {}, add() {} },
    add: {
      existing() {},
      rectangle: () => new Item(),
    },
    physics: { add: { existing(unit) { unit.body = body; } } },
  };
  const unit = EnemyFactory.restore('assault', {
    scene, x: 640, y: 360, wave: 3, shots: { add() {} }, fireTarget: { x: 80, y: 360 },
  }, 3, 3);
  unit.anims = {
    isPlaying: true,
    timeScale: 1,
    stop() { this.isPlaying = false; },
    play() { this.isPlaying = true; },
  };
  return unit;
}

function unit(hp) {
  return {
    hp,
    outOfCombat: false,
    takes: () => true,
    mechanical: () => false,
    hit(damage) {
      this.hp = Math.max(0, this.hp - damage);
      return this.hp <= 0;
    },
    kill() {
      this.outOfCombat = true;
    },
  };
}

function combatWith(stats) {
  const kills = [];
  const base = [];
  const combat = Object.create(CombatSystem.prototype);
  combat.callbacks = {
    stats,
    onKill: (coins, score) => kills.push({ coins, score }),
    onBaseHit: (amount) => base.push(amount),
  };
  combat.effects = {
    infantryDeath: { play() {} },
    vehicleExplosion: { play() {} },
    assaultExplosion: { play() {} },
  };
  combat.wall = { up: () => false };
  return { combat, kills, base };
}

test('урон по врагу не перебирает запас, убийство и промах пишутся отдельно', () => {
  const stats = new RunStats();
  const { combat, kills } = combatWith(stats);
  const wounded = unit(7);
  combat.hurtEnemy(wounded, 4, false, undefined, 'shell', false, 'tank');
  assert.equal(wounded.hp, 3);
  assert.equal(stats.capture().damageBySource.tank, 4);
  assert.equal(stats.capture().kills, 0);

  const doomed = unit(7);
  combat.hurtEnemy(doomed, 40, false, undefined, 'shell', false, 'tank');
  assert.equal(doomed.hp, 0);
  assert.equal(stats.capture().damageBySource.tank, 11);
  assert.equal(stats.capture().kills, 1);
  assert.equal(kills.length, 1);

  stats.noteTankShot({ second: false, crit: false, pierce: false });
  stats.noteTankMiss();
  assert.equal(stats.capture().tank.shots, 1);
  assert.equal(stats.capture().tank.misses, 1);
});

test('поглощение и стена не ставят последний удар, касание штурмовика входит в убийства', () => {
  const stats = new RunStats();
  stats.noteAbsorb(12);
  stats.noteRicochet();
  stats.noteWallBlock();
  assert.equal(stats.capture().absorbed, 12);
  assert.equal(stats.capture().ricocheted, 1);
  assert.equal(stats.capture().wallBlocked, 1);
  assert.equal(stats.capture().abilities.wall.blocked, 1);
  assert.equal(stats.capture().lastHit, null);

  stats.noteKill('assault');
  stats.noteBaseHit('assault', 8);
  assert.equal(stats.capture().kills, 1);
  assert.equal(stats.capture().killsByKind.assault, 1);
  assert.equal(stats.capture().baseHits.assault.damage, 8);
  assert.deepEqual(stats.capture().lastHit, { source: 'assault', amount: 8 });
});

test('атомный взрыв пишет снятый запас, а не служебное число удара', () => {
  const stats = new RunStats();
  const before = 36;
  stats.noteDamage('nuclear', before, true, 'gunner');
  assert.equal(stats.capture().damageBySource.nuclear, 36);
  assert.equal(stats.capture().abilities.nuclear.damage, 36);
  assert.equal(stats.capture().abilities.nuclear.kills, 1);
  assert.equal(stats.capture().killsByKind.gunner, 1);
});

test('касание штурмовика входит в убийства, стена не пишет удар по базе', () => {
  setDifficulty('normal');
  const stats = new RunStats();
  const { combat, kills, base } = combatWith(stats);
  const unit = assault();
  unit.kill = function () { this.outOfCombat = true; };
  const amount = unit.touchDamage();
  combat.hitBase(unit);
  assert.equal(unit.outOfCombat, true);
  assert.equal(EnemyFactory.kindOf(unit), 'assault');
  assert.equal(stats.capture().kills, 1);
  assert.equal(stats.capture().baseHits.assault.damage, amount);
  assert.deepEqual(stats.capture().lastHit, { source: 'assault', amount });
  assert.equal(kills.length, 0);
  assert.deepEqual(base, [amount]);

  const walled = new RunStats();
  const next = combatWith(walled);
  next.combat.wall = { up: () => true };
  const held = assault();
  held.kill = function () { this.outOfCombat = true; };
  next.combat.hitBase(held);
  assert.equal(held.outOfCombat, true);
  assert.equal(EnemyFactory.kindOf(held), 'assault');
  assert.equal(walled.capture().kills, 1);
  assert.equal(walled.capture().baseHits.assault.hits, 0);
  assert.equal(walled.capture().lastHit, null);
  assert.deepEqual(next.base, []);
});

test('старый отчёт сохраняет известные источники урона и отбрасывает неизвестные', () => {
  const report = readDefeatReport({
    wave: 3,
    score: 12,
    damageBySource: { ricochet: 2.5, unknown: 10 },
    baseHits: { howitzer: { damage: 4.5, hits: 1 }, unknown: { damage: 3, hits: 1 } },
    lastHit: { source: 'unknown', amount: 3 },
  });
  assert.equal(report.damageBySource.ricochet, 2.5);
  assert.equal(report.damageBySource.tank, 0);
  assert.equal(report.damageBySource.unknown, undefined);
  assert.deepEqual(report.baseHits.howitzer, { damage: 4.5, hits: 1 });
  assert.deepEqual(report.baseHits.drone, { damage: 0, hits: 0 });
  assert.equal(report.baseHits.unknown, undefined);
  assert.equal(report.lastHit, null);
  assert.deepEqual(readDefeatReport(JSON.parse(JSON.stringify(report))), report);
});

test('старая запись без поля статистики читается как нули', () => {
  const stats = readRunStats(undefined);
  assert.deepEqual(stats, emptyRunStats());
  const run = new RunStats();
  run.restore(undefined);
  run.noteTankHit();
  assert.equal(run.capture().tank.hits, 1);
  assert.equal(run.capture().fightMs, 0);
});
