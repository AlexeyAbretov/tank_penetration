// Состав, порядок выхода и награды волны без сцены и спрайтов.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { load } from '../load.mjs';

const { planWave, SANDBOX_LAST_WAVE, meatAssaultHp } = await load('./src/systems/waves/planWave.ts');
const { boss, wave: waveCopy } = (await load('./src/locale/index.ts')).t();
const { EnemyFactory } = await load('./src/entities/enemies/EnemyFactory.ts');
const { DebugEnemyFactory } = await load('./src/entities/enemies/DebugEnemyFactory.ts');
const { DebugWaveManager } = await load('./src/systems/waves/DebugWaveManager.ts');

test('дебаг-менеджер фиксирует и освобождает план у переданной фабрики', () => {
  const calls = [];
  const timers = [];
  const waves = new DebugWaveManager({
    timing: { announceMs: 100 },
    regularMax: 3,
    count: () => 2,
    isBossWave: () => false,
    specialTitle: () => null,
    spawnGap: () => 10,
    lockWavePlan: () => calls.push('lock'),
    unlockWavePlan: () => calls.push('unlock'),
  }, { width: 1280 });
  const scene = {
    input: {},
    events: new EventEmitter(),
    time: { delayedCall: (_, callback) => timers.push(callback) },
  };
  const noop = () => {};
  waves.bind(scene, {}, {}, {}, () => false, noop, noop, noop, noop);
  assert.deepEqual(calls.splice(0), ['unlock']);

  waves.beginNextWave();
  assert.deepEqual(calls.splice(0), ['unlock']);
  timers.shift()(); // Баннер снят, очередь назначена.
  assert.deepEqual(calls.splice(0), ['lock']);

  waves.reset();
  waves.resumeCombat(2, 0, []);
  assert.deepEqual(calls.splice(0), ['unlock', 'unlock']);
  waves.reset();
  waves.resumeCombat(2, 1, []);
  assert.deepEqual(calls.splice(0), ['unlock', 'lock']);
  waves.reset();
  waves.resumeShop(2);
  assert.deepEqual(calls, ['unlock', 'lock']);
});

// Проверяем оба направления между кодом записи и классом, не вызывая конструктор Phaser.
function queue(Factory, wave) {
  class Probe extends Factory {
    static spawnUnit(kind) {
      return Object.create(kind.prototype);
    }
  }
  return Array.from({ length: Probe.count(wave) }, (_, i) => Probe.kindOf(Probe.create(i, { wave })));
}

test('дебют на босс-волне входит в отряд со следующей волны', () => {
  const regular = wave => queue(EnemyFactory, wave);
  assert.deepEqual(regular(0), []);
  assert.deepEqual(regular(1), Array(5).fill('assault'));
  assert.deepEqual(regular(3), [...Array(6).fill('assault'), 'gunner']);
  assert.deepEqual(regular(8).slice(-2), ['gunner', 'gunner']);
  for (const [wave, kind] of [[10, 'truck'], [20, 'rocket'], [30, 'buggy'], [40, 'heli']]) {
    assert.deepEqual(regular(wave + 1), [...regular(wave - 1), kind]);
  }
  assert.equal(regular(13).at(-1), 'truck');
  assert.equal(regular(501).length, 100);
  assert.equal(SANDBOX_LAST_WAVE, 50);
  assert.ok(regular(41).includes('heli'));
  assert.deepEqual(regular(50), ['howitzer']);
});

test('сдвиг дебюта на очередной шаг заменяет его, порядок круга зависит от дебюта', () => {
  const kinds = { ...EnemyFactory.kinds, rocket: { debutWave: 8 } };
  assert.deepEqual(planWave(8, kinds), [...planWave(7, kinds), 'rocket']);
  assert.deepEqual(planWave(13, kinds).slice(-3), ['rocket', 'truck', 'rocket']);
  const together = { ...kinds, truck: { debutWave: 8 } };
  assert.deepEqual(planWave(18, together).slice(-3), ['truck', 'truck', 'rocket']);
});

test('после знакомства ведущий чередуется, второй танк уступает место суперсолдату', () => {
  const bosses = wave => queue(EnemyFactory, wave);
  assert.deepEqual([10, 20, 30, 40].map(bosses), [['super'], ['tank'], ['carrier'], ['btr']]);
  assert.deepEqual(bosses(50), ['howitzer']);
  assert.deepEqual(bosses(60), ['tank', 'howitzer']);
  assert.deepEqual(bosses(70), ['super', 'howitzer']);
  assert.deepEqual(bosses(80), ['tank', 'super', 'howitzer']);
  assert.deepEqual(bosses(90), ['super', 'tank', 'carrier', 'howitzer']);
  assert.deepEqual(bosses(100), ['tank', 'super', 'carrier', 'btr', 'howitzer']);
  assert.deepEqual(bosses(120), ['tank', 'super', 'super', 'carrier', 'carrier', 'btr', 'howitzer']);
  assert.deepEqual(bosses(170), ['super', 'tank', 'super', 'super', 'super', 'carrier', 'carrier', 'btr', 'howitzer']);
  assert.equal(EnemyFactory.bossTitle(80), boss.join([boss.super, boss.heavy, boss.howitzer]));
  assert.equal(EnemyFactory.bossTitle(120), boss.join([boss.super, boss.heavy, boss.carrier, boss.btr, boss.howitzer]));
});

test('пятёрки выпускают мясорубку, соседние волны и боссы остаются прежними', () => {
  const regular = wave => queue(EnemyFactory, wave);
  assert.deepEqual(regular(4), regular(6));
  assert.deepEqual(regular(5), Array(21).fill('assault'));
  assert.equal(regular(15).length, 30);
  assert.deepEqual(regular(15).slice(-2), ['gunner', 'gunner']);
  assert.equal(regular(15).filter(kind => kind === 'assault').length, 28);
  assert.equal(regular(25).filter(kind => kind === 'gunner').length, 3);
  assert.equal(regular(35).filter(kind => kind === 'gunner').length, 4);
  assert.equal(regular(45).length, 57);
  assert.equal(regular(165).length, 100);
  assert.deepEqual(regular(10), ['super']);
  assert.equal(meatAssaultHp(5), 3);
  assert.equal(meatAssaultHp(45), 23);
  assert.equal(EnemyFactory.spawnGap(5), 114);
  assert.equal(EnemyFactory.spawnGap(4), 256);
  assert.equal(EnemyFactory.specialTitle(5), waveCopy.meatGrinder);
  assert.equal(EnemyFactory.specialTitle(6), null);
  assert.equal(EnemyFactory.shopBrief(4), null);
  assert.equal(EnemyFactory.shopBrief(5), waveCopy.shopBrief(waveCopy.meatGrinder, [waveCopy.heads('assault', 21)]));
  assert.equal(
    EnemyFactory.shopBrief(15),
    waveCopy.shopBrief(waveCopy.meatGrinder, [waveCopy.heads('assault', 28), waveCopy.heads('gunner', 2)]),
  );
  assert.equal(DebugEnemyFactory.specialTitle(5), null);
  assert.equal(DebugEnemyFactory.count(5), DebugEnemyFactory.regularCountOf());
});

test('штурмовик мясорубки держит половинный запас и полный ранг шага после спавна и загрузки', () => {
  const bar = () => {
    const item = {
      active: true,
      setOrigin() { return item; },
      setSize() {},
      setPosition() {},
      setDepth() { return item; },
      setVisible() {},
      setText() {},
      destroy() {},
    };
    return item;
  };
  const scene = {
    add: { existing() {}, rectangle: bar, text: bar },
    physics: { add: { existing() {} } },
    time: { delayedCall() {} },
    tweens: { add() {} },
  };
  const spawned = EnemyFactory.create(0, { scene, wave: 5, x: 500, y: 300 });
  assert.equal(spawned.maxHp, 3);
  assert.equal(spawned.hp, 3);
  assert.equal(spawned.paceRank, 5);
  const restored = EnemyFactory.restore('assault', { scene, wave: 5, x: 500, y: 300 }, 2, 5);
  assert.equal(restored.maxHp, 3);
  assert.equal(restored.hp, 2);
  const ordinary = EnemyFactory.create(0, { scene, wave: 4, x: 500, y: 300 });
  assert.equal(ordinary.maxHp, 4);
  assert.equal(ordinary.paceRank, 4);
});

test('дебаг повторяет смешанный отряд для добавок и считает награды по месту в очереди', () => {
  const debug = wave => queue(DebugEnemyFactory, wave);
  const regular = ['assault', 'gunner', 'truck', 'rocket', 'buggy', 'heli'];
  assert.deepEqual(debug(7), regular);
  assert.equal(DebugEnemyFactory.kindAt(7, 7), 'gunner');
  assert.deepEqual(debug(13), ['super', 'tank', 'carrier', 'btr', 'howitzer']);
  assert.deepEqual(debug(47), ['super', 'super']);
  assert.deepEqual(debug(48), ['tank']);
  assert.deepEqual(debug(49), ['carrier', 'carrier']);
  assert.deepEqual(debug(52), debug(13));
  assert.equal(DebugEnemyFactory.bossTitle(52), boss.all);
  assert.deepEqual(DebugEnemyFactory.rewardAt(7, 1), { coins: 2, score: 10 });
  assert.deepEqual(DebugEnemyFactory.rewardAt(13, 4), { coins: 200, score: 200 });
});

test('волны как в игре берут очередь, паузу и мясорубку обычной партии', () => {
  DebugEnemyFactory.toggleGameWaves();
  try {
    const game = wave => queue(DebugEnemyFactory, wave);
    const regular = wave => queue(EnemyFactory, wave);
    assert.deepEqual(game(1), regular(1));
    assert.deepEqual(game(5), regular(5));
    assert.deepEqual(game(10), ['super']);
    assert.equal(DebugEnemyFactory.spawnGap(5), EnemyFactory.spawnGap(5));
    assert.equal(DebugEnemyFactory.specialTitle(5), waveCopy.meatGrinder);
    assert.equal(DebugEnemyFactory.isBossWave(10), true);
    assert.equal(DebugEnemyFactory.isBossWave(8), false);
    DebugEnemyFactory.lockWavePlan();
    DebugEnemyFactory.toggleGameWaves();
    assert.deepEqual(game(5), regular(5));
    DebugEnemyFactory.unlockWavePlan();
    assert.equal(DebugEnemyFactory.count(5), DebugEnemyFactory.regularCountOf());
    assert.equal(DebugEnemyFactory.specialTitle(5), null);
  } finally {
    DebugEnemyFactory.unlockWavePlan();
    if (DebugEnemyFactory.gameWavesEnabled()) {
      DebugEnemyFactory.toggleGameWaves();
    }
  }
});
