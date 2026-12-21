// Состав, порядок выхода и награды волны без сцены и спрайтов.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { planWave, SANDBOX_LAST_WAVE } = await load('./src/systems/waves/planWave.ts');
const { boss } = (await load('./src/locale/index.ts')).t();
const { EnemyFactory } = await load('./src/entities/enemies/EnemyFactory.ts');
const { DebugEnemyFactory } = await load('./src/entities/enemies/DebugEnemyFactory.ts');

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
  assert.deepEqual(regular(50), ['super']);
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
  assert.deepEqual(bosses(50), ['super']);
  assert.deepEqual(bosses(60), ['tank']);
  assert.deepEqual(bosses(80), ['tank', 'super']);
  assert.deepEqual(bosses(90), ['super', 'tank', 'carrier']);
  assert.deepEqual(bosses(100), ['tank', 'super', 'carrier', 'btr']);
  assert.deepEqual(bosses(120), ['tank', 'super', 'super', 'carrier', 'carrier', 'btr']);
  assert.deepEqual(bosses(170), ['super', 'tank', 'super', 'super', 'super', 'carrier', 'carrier', 'btr']);
  assert.equal(EnemyFactory.bossTitle(80), boss.join([boss.super, boss.heavy]));
  assert.equal(EnemyFactory.bossTitle(120), boss.join([boss.super, boss.heavy, boss.carrier, boss.btr]));
});

test('дебаг повторяет смешанный отряд для добавок и считает награды по месту в очереди', () => {
  const debug = wave => queue(DebugEnemyFactory, wave);
  const regular = ['assault', 'gunner', 'truck', 'rocket', 'buggy', 'heli'];
  assert.deepEqual(debug(7), regular);
  assert.equal(DebugEnemyFactory.kindAt(7, 7), 'gunner');
  assert.deepEqual(debug(12), ['super', 'tank', 'carrier', 'btr']);
  assert.deepEqual(debug(44), ['super', 'super']);
  assert.deepEqual(debug(45), ['tank']);
  assert.deepEqual(debug(46), ['carrier', 'carrier']);
  assert.deepEqual(debug(48), debug(12));
  assert.equal(DebugEnemyFactory.bossTitle(48), boss.all);
  assert.deepEqual(DebugEnemyFactory.rewardAt(7, 1), { coins: 2, score: 10 });
  assert.deepEqual(DebugEnemyFactory.rewardAt(12, 1), { coins: 200, score: 200 });
});
