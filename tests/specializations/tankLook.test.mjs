// Состав навесок и их спрайты при смене слотов и восстановлении партии.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';
import { fieldScene } from '../tankScene.mjs';

const tankUpgrades = await load('./src/entities/tank/tankUpgrades.ts');
const { Tank } = await load('./src/entities/tank/Tank.ts');
const { tankLookIds, sameTankLook } = await load('./src/entities/tank/tankLook.ts');
const { SpecializationBuild } = await load('./src/specializations/SpecializationBuild.ts');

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

test('приоритет стволов не зависит от порядка слотов, снятие возвращает прежнее дуло', () => {
  const scene = fieldScene();
  const tank = new Tank(scene, 76, 360);
  const gun = [...scene.images].find(image => image.texture.key === 'tank-gun');
  const base = tank.currentMuzzle();
  const speed = tankUpgrades.shellSpeedFor(0, 0);
  for (const [id, key, lower] of [
    ['crit', 'crit', []],
    ['incendiary', 'incendiary', ['crit']],
    ['he', 'he', ['crit', 'incendiary']],
    ['armorPiercing', 'ap', ['crit', 'incendiary']],
    ['cassette', 'cassette', ['crit', 'incendiary', 'he', 'armorPiercing']],
    ['doubleShot', 'double-shot', ['crit', 'incendiary', 'he', 'armorPiercing']],
  ]) {
    tank.setLook([id]);
    const muzzle = tank.currentMuzzle();
    assert.ok(muzzle.x > base.x);
    for (const other of lower) {
      tank.setLook([other]);
      const previous = tank.currentMuzzle();
      for (const ids of [[other, id], [id, other]]) {
        tank.setLook(ids);
        assert.deepEqual(tank.currentMuzzle(), muzzle);
        assert.equal(gun.texture.key, 'tank-' + key + '-barrel');
      }
      assert.equal(tankUpgrades.shellSpeedFor(0, 0), speed);
      tank.setLook([other]);
      assert.deepEqual(tank.currentMuzzle(), previous);
    }
  }
  tank.setLook([]);
  assert.deepEqual(tank.currentMuzzle(), base);
  assert.equal(scene.images.size, 3);
});

test('загрузка и повторная установка сохраняют спрайты, снятие и уничтожение убирают луч', () => {
  const build = new SpecializationBuild();
  build.grant('crit');
  build.grant('incendiary');
  const restored = new SpecializationBuild();
  restored.restore(build.capture());
  const scene = fieldScene();
  const tank = new Tank(scene, 76, 360);
  tank.setLook(tankLookIds(restored.owned()));
  const images = [...scene.images];
  assert.equal(images.length, 7);
  tank.setLook(tankLookIds(restored.owned()));
  assert.equal(scene.images.size, images.length);
  for (const image of images) assert.ok(scene.images.has(image));
  const beam = images.find(image => image.texture.key === 'tank-crit-beam');
  tank.setCritReach(93);
  assert.deepEqual(beam.crop, [0, 0, 93, Tank.critLook.beamH]);
  tank.setQuiet(true);
  assert.equal(beam.visible, false);
  assert.equal(tank.critBeamStart(), null);
  tank.setQuiet(false);
  assert.ok(tank.critBeamStart());
  tank.setLook(['incendiary']);
  assert.equal(scene.images.size, 5);
  assert.equal(tank.critBeamStart(), null);
  tank.setLook(['crit']);
  assert.equal(scene.images.size, 5);
  tank.emit('destroy');
  assert.equal(scene.images.size, 3);
});

test('при расширении поля луч получает новый кадр один раз и сохраняет обрезку от боя', () => {
  const scene = fieldScene();
  const tank = new Tank(scene, 76, 360);
  tank.setLook(['doubleShot', 'crit']);
  const beam = [...scene.images].find(image => image.texture.key === 'tank-crit-beam');
  const frames = [];
  let width = 1;
  scene.textures.get = () => ({ get: () => ({ width }), setFilter() {} });
  scene.textures.remove = key => assert.equal(key, 'tank-crit-beam');
  scene.add.graphics = () => ({
    fillStyle() {}, fillCircle() {}, fillRect() {}, destroy() {},
    generateTexture(key, w, h) {
      frames.push([key, w, h]);
      width = w;
    },
  });
  tank.setCritReach(120);
  tank.setCritReach(90);
  assert.deepEqual(frames, [['tank-crit-beam', Tank.critBeamBakePx(), Tank.critLook.beamH]]);
  assert.deepEqual(beam.crop, [0, 0, 90, Tank.critLook.beamH]);
  tank.setCritReach(width);
  assert.deepEqual(beam.crop, []);
});
