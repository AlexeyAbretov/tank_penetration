// Колонка отчёта держит строки внутри своей высоты: перенос увеличивает стопку, прокрутка доходит до конца.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const {
  REPORT_COL_H,
  REPORT_LINE_H,
  reportColumnContentH,
  reportColumnOffset,
  reportLineStep,
  reportStackedHeight,
} = await load('./src/ui/defeatReportColumn.ts');
const { defeatReportView } = await load('./src/scenes/defeatReportView.ts');
const { emptyRunStats } = await load('./src/saves/runStatsSave.ts');
const { ABILITY_IDS } = await load('./src/abilities/abilityIds.ts');
const { ENEMY_KINDS } = await load('./src/types/EnemySave.ts');
const { BASE_HIT_KINDS, DAMAGE_SOURCES } = await load('./src/saves/runStatsSave.ts');
const { setLanguage } = await load('./src/locale/index.ts');

function filled(record) {
  return Object.fromEntries(Object.keys(record).map((key) => [key, record[key]]));
}

function fullReport() {
  const stats = emptyRunStats();
  const killsByKind = filled(stats.killsByKind);
  for (const kind of ENEMY_KINDS) {
    killsByKind[kind] = 3;
  }
  const damageBySource = filled(stats.damageBySource);
  for (const source of DAMAGE_SOURCES) {
    damageBySource[source] = 10;
  }
  const baseHits = filled(stats.baseHits);
  for (const kind of BASE_HIT_KINDS) {
    baseHits[kind] = { damage: 4, hits: 2 };
  }
  const abilities = filled(stats.abilities);
  for (const id of ABILITY_IDS) {
    abilities[id] = {
      launches: 2,
      damage: 8,
      kills: 1,
      stunned: 1,
      rockets: 1,
      drones: 1,
      pushed: 1,
      blocked: 1,
    };
  }
  return {
    victory: false,
    forfeit: false,
    difficulty: 'normal',
    wave: 40,
    clearedWaves: 39,
    fightMs: 120_000,
    kills: 30,
    score: 400,
    coins: 20,
    hp: 10,
    recordWave: 40,
    bestScore: 400,
    beatWaveRecord: true,
    beatScoreRecord: true,
    lastHit: { source: 'bullet', amount: 6 },
    killsByKind,
    damageBySource,
    tank: { shots: 20, hits: 12, misses: 8, crits: 2, pierces: 1, seconds: 3, splits: 1 },
    mgShots: 40,
    mgHits: 18,
    mgOwned: true,
    baseHits,
    absorbed: 5,
    ricocheted: 2,
    wallBlocked: 4,
    airRockets: 3,
    airDrones: 2,
    abilities,
    ownedAbilities: [...ABILITY_IDS],
    laserOwned: true,
    laserBursts: 4,
    laserRockets: 1,
    laserDrones: 1,
    build: [
      { id: 'he', rank: 2 },
      { id: 'crit', rank: 1 },
    ],
    previous: { wave: 12, fightMs: 40_000, kills: 8, score: 90 },
    hadIncendiary: true,
    hadCrit: true,
    hadPierce: true,
    hadDouble: true,
    hadCassette: true,
  };
}

test('перенос строки выше шага, пустая строка остаётся шагом', () => {
  assert.equal(reportLineStep('коротко', 16), REPORT_LINE_H);
  assert.equal(reportLineStep('длинная строка колонки', 36), 36);
  assert.equal(reportLineStep('', 0), REPORT_LINE_H);
});

test('полная правая, левая и средняя колонки выше окна и докручиваются до конца', () => {
  setLanguage('ru');
  const view = defeatReportView(fullReport());
  for (const lines of [view.left, view.middle, view.right]) {
    const stacked = reportStackedHeight(lines.map((text) => ({ text, height: REPORT_LINE_H })));
    const contentH = reportColumnContentH(stacked, REPORT_COL_H);
    assert.ok(stacked > REPORT_COL_H, `колонка из ${lines.length} строк должна не влезть`);
    assert.equal(contentH, stacked);
    const end = reportColumnOffset(0, contentH, contentH, REPORT_COL_H);
    assert.equal(end, contentH - REPORT_COL_H);
    assert.equal(reportColumnOffset(end, 40, contentH, REPORT_COL_H), end);
    assert.equal(reportColumnOffset(end, -contentH, contentH, REPORT_COL_H), 0);
  }
  assert.ok(view.right.length >= view.left.length);
  assert.ok(view.right.length >= view.middle.length);
});

test('короткая колонка не прокручивается', () => {
  const stacked = reportStackedHeight([
    { text: 'Итог', height: REPORT_LINE_H },
    { text: '', height: 0 },
    { text: 'Волна 4', height: REPORT_LINE_H },
  ]);
  const contentH = reportColumnContentH(stacked, REPORT_COL_H);
  assert.equal(contentH, REPORT_COL_H);
  assert.equal(reportColumnOffset(0, 80, contentH, REPORT_COL_H), 0);
});
