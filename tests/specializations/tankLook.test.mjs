// Состав навесок по взятым слотам. Ранг картинку не меняет, Phaser для этого не нужен.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { tankLookIds, sameTankLook } = await load('./src/entities/tank/tankLook.ts');
const { SpecializationBuild } = await load('./src/specializations/specializationBuild.ts');

test('пустая сборка не ставит навесок', () => {
  assert.deepEqual(tankLookIds([]), []);
  const build = new SpecializationBuild();
  assert.deepEqual(tankLookIds(build.owned()), []);
});

test('один слот даёт одну навеску, прокачка состав не меняет', () => {
  const build = new SpecializationBuild();
  assert.equal(build.grant('crit'), true);
  assert.deepEqual(tankLookIds(build.owned()), ['crit']);
  assert.equal(build.raise('crit'), true);
  assert.deepEqual(build.owned(), [{ id: 'crit', rank: 2 }]);
  assert.deepEqual(tankLookIds(build.owned()), ['crit']);
});

test('два слота дают две навески в порядке слотов', () => {
  const build = new SpecializationBuild();
  assert.equal(build.grant('he'), true);
  assert.equal(build.grant('crit'), true);
  assert.deepEqual(tankLookIds(build.owned()), ['he', 'crit']);
});

test('сброс слотов снимает все навески', () => {
  const build = new SpecializationBuild();
  build.grant('incendiary');
  build.grant('doubleShot');
  build.reset();
  assert.deepEqual(tankLookIds(build.owned()), []);
});

test('повтор того же списка считается тем же видом', () => {
  assert.equal(sameTankLook(['crit'], ['crit']), true);
  assert.equal(sameTankLook(['he', 'crit'], ['he', 'crit']), true);
  assert.equal(sameTankLook(['crit'], ['he']), false);
  assert.equal(sameTankLook(['he'], ['he', 'crit']), false);
  assert.equal(sameTankLook([], []), true);
});
