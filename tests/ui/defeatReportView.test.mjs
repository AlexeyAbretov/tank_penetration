// Сборка вида отчёта без Phaser: нули скрыты, доли округляются, первая партия без сравнения.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { defeatReportView } = await load('./src/scenes/defeatReportView.ts');
const { emptyRunStats } = await load('./src/saves/runStatsSave.ts');
const { setLanguage } = await load('./src/locale/index.ts');

function report(extra = {}) {
  const stats = emptyRunStats();
  return {
    victory: false,
    forfeit: false,
    difficulty: 'normal',
    wave: 4,
    clearedWaves: 3,
    fightMs: 65_000,
    kills: 2,
    score: 20,
    coins: 5,
    hp: 40,
    recordWave: 4,
    bestScore: 20,
    beatWaveRecord: true,
    beatScoreRecord: true,
    lastHit: { source: 'bullet', amount: 6 },
    killsByKind: { ...stats.killsByKind, assault: 2 },
    damageBySource: { ...stats.damageBySource, tank: 30, incendiary: 10 },
    tank: { ...stats.tank, shots: 4, hits: 3, misses: 1, crits: 1 },
    mgShots: 0,
    mgHits: 0,
    mgOwned: false,
    baseHits: stats.baseHits,
    absorbed: 0,
    ricocheted: 0,
    wallBlocked: 0,
    airRockets: 0,
    airDrones: 0,
    abilities: stats.abilities,
    ownedAbilities: [],
    laserOwned: false,
    laserBursts: 0,
    laserRockets: 0,
    laserDrones: 0,
    build: [],
    previous: null,
    hadIncendiary: true,
    hadCrit: false,
    hadPierce: false,
    hadDouble: false,
    hadCassette: false,
    ...extra,
  };
}

test('нули, непокупленный пулемёт и первая партия не попадают в строки', () => {
  setLanguage('ru');
  const view = defeatReportView(report());
  assert.equal(view.footer.length, 0);
  assert.equal(view.middle.some((line) => line.includes('огонь снаряда')), true);
  assert.equal(view.middle.some((line) => line.includes('75%')), true);
  assert.equal(view.middle.some((line) => line.includes('25%')), true);
  assert.equal(view.middle.some((line) => line.includes('Пулемёт')), false);
  assert.equal(view.middle.some((line) => line.includes('Криты')), false);
  assert.equal(view.left.some((line) => line.includes('Сборка')), false);
  assert.equal(view.header.some((line) => line.includes('Последний удар')), true);
});

test('победа без последнего удара и сравнение только со второй партии', () => {
  setLanguage('ru');
  const won = defeatReportView(report({
    victory: true,
    lastHit: { source: 'bullet', amount: 6 },
    previous: { wave: 3, fightMs: 10_000, kills: 1, score: 10 },
  }));
  assert.equal(won.title, 'ПОБЕДА');
  assert.equal(won.header.some((line) => line.includes('Последний удар')), false);
  assert.equal(won.footer.length, 2);
});

test('побитый рекорд отмечает медаль, а не слово', () => {
  setLanguage('ru');
  const beaten = defeatReportView(report());
  assert.equal(beaten.record.wave, 'Рекорд волны 4');
  assert.equal(beaten.record.score, 'Лучшие очки 20');
  assert.equal(beaten.record.waveMedal, true);
  assert.equal(beaten.record.scoreMedal, true);
  assert.equal(beaten.header.some((line) => line.includes('рекорд')), false);
  const held = defeatReportView(report({ beatWaveRecord: false, beatScoreRecord: true }));
  assert.equal(held.record.waveMedal, false);
  assert.equal(held.record.scoreMedal, true);
});

test('живая статистика меняет заголовок и кнопку', () => {
  setLanguage('ru');
  const live = defeatReportView(report(), true);
  assert.equal(live.title, 'СТАТИСТИКА');
  assert.equal(live.action, 'ЗАКРЫТЬ');
  const ended = defeatReportView(report());
  assert.equal(ended.title, 'БАЗА РАЗБИТА');
  assert.equal(ended.action, 'К МАГАЗИНУ');
});
