// Проверяем раскладку по настоящим размерам PNG без запуска клиента.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { load } from '../load.mjs';

const { createBattlefield, preloadBattlefield } = await load('./src/gfx/battlefield.ts');
const { craterImages } = await load('./src/gfx/craters.ts');

function frame(path) {
  const data = readFileSync(`public/${path}`);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

test('При расширении растёт только луг, при сужении лишние полосы удаляются', () => {
  const frames = new Map();
  const visible = new Set();
  const scene = {
    load: {
      image: (key, path) => frames.set(key, frame(path)),
      spritesheet() {},
    },
    textures: { getFrame: key => frames.get(key) },
    add: {
      image(x, y, key) {
        const image = {
          x, y, key, ...frames.get(key),
          setOrigin(value) { assert.equal(value, 0); return this; },
          setDepth(value) { assert.ok(value < 0); return this; },
          destroy() { visible.delete(this); },
        };
        visible.add(image);
        return image;
      },
    },
  };
  preloadBattlefield(scene);
  const field = createBattlefield(scene, 1280);
  const [base] = visible;
  assert.equal(base.width, 1280);
  const layout = () => Array.from(visible, img => [img.key, img.x, img.y, img.height]);
  const start = [['battlefield', 0, 0, 720]];
  assert.deepEqual(layout(), start);
  field.resize(1680);
  const wide = [...start, ['meadow', 1280, 0, 720]];
  assert.deepEqual(layout(), wide);
  const edge = 1280 + frames.get('meadow').width;
  field.resize(edge);
  assert.deepEqual(layout(), wide);
  field.resize(edge + 1);
  assert.deepEqual(layout(), [...wide, ['meadow', edge, 0, 720]]);
  field.resize(1280);
  assert.deepEqual(layout(), start);
  field.resize(1680);
  assert.deepEqual(layout(), wide);
  assert.ok(visible.has(base));
});

test('близкий удар меняет только задетые ориентиры, огонь не разрушает камень', async () => {
  const { Landmarks } = await load('./src/systems/combat/Landmarks.ts');
  const frames = [];
  const field = new Landmarks(state => frames.push({ ...state }));
  const blast = (x, y, radius) => field.impact({ kind: 'blast', x, y, radius });
  blast(716, 185, 30);
  blast(716, -1, 300);
  assert.equal(frames.length, 0);
  blast(716, 184, 30);
  assert.deepEqual(field.capture(), { tree: 1 });
  field.impact({ kind: 'napalm', center: 716, width: 38 });
  blast(716, 132, 30);
  assert.equal(frames.length, 2);
  assert.deepEqual(field.capture(), { tree: 2 });
  field.impact({ kind: 'fire', x: 346, y: 104, radius: 10 });
  field.impact({ kind: 'fire', x: 950, y: 84, radius: 10 });
  field.impact({ kind: 'fire', x: 538, y: 586, radius: 12 });
  assert.deepEqual(field.capture(), { tree: 2, bush: 1 });
  blast(300, 100, 36);
  assert.deepEqual(field.capture(), { tree: 2, bush: 1, rock: 1, fence: 1 });
  blast(286, 598, 16);
  assert.equal(field.capture().stones, 1);
  field.impact({ kind: 'nuclear' });
  assert.equal(field.capture().wall, 1);
  assert.equal(field.capture().stones2, 1);
  assert.equal(field.capture().stones3, 1);
  assert.equal(frames.length, 6);
});

test('нижние ориентиры и обломки остаются над рядом, кроме камней и второй стенки', async () => {
  const { createLandmarkLayer } = await load('./src/gfx/landmarkLayer.ts');
  const { EnemyUnit, Helicopter } = await load('./tests/gameFixture.mjs');
  function unitDepth(y, Unit = EnemyUnit, outOfCombat = false) {
    const unit = Object.assign(Object.create(Unit.prototype), { y, outOfCombat, pinDepth() {} });
    unit.placeDepth();
    return unit.depth;
  }
  const positions = new Map();
  const stages = new Map();
  // Включая переключатель автоприменения над кнопкой. Проверяем всю ширину ряда.
  const top = 638 - 48 - 22 - 16;
  const scene = {
    add: { image(x, y, key) {
      positions.set(key, { x, y });
      return { setOrigin() { return this; }, setDepth(z) { positions.get(key).depth = z; } };
    } },
    textures: {
      get: () => ({ getSourceImage: () => ({}) }),
      remove: key => positions.delete(key),
      createCanvas(key, width, height) {
        const ctx = {
          translate() {}, clearRect() {}, save() {}, beginPath() {}, lineTo() {},
          clip() {}, drawImage() {}, restore() {},
          fillRect(x, y, w, h) {
            const origin = positions.get(key);
            if (origin.y === 0) return;
            assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
            assert.ok(origin.x + x >= 240 && origin.x + x + w < 1280);
            // Камни и вторая стенка стоят на линии иконок. Остальные нижние ориентиры остаются выше ряда.
            if (key.startsWith('landmark-stones') || key === 'landmark-bricks2') {
              assert.ok(origin.y + y + h < 638);
            } else {
              assert.ok(origin.y + y + h < top);
            }
          },
        };
        return { key, getContext: () => ctx, refresh() {
          if (positions.get(key).y > 0) stages.set(key, (stages.get(key) ?? 0) + 1);
        } };
      },
    },
  };
  const layer = createLandmarkLayer(scene, false);
  const lowerIds = ['bricks', 'bricks2', 'shrub', 'shrub2', 'shrub3', 'shrub4',
    'stones', 'stones2', 'stones3'];
  for (const id of lowerIds) {
    const { y, depth } = positions.get('landmark-' + id);
    const base = y + 48;
    assert.ok(unitDepth(base - 1) < depth, id + ' закрывает ноги за собой');
    assert.ok(unitDepth(base + 8) > depth, id + ' остаётся за ближним солдатом');
    assert.ok(unitDepth(base - 30, Helicopter) > depth);
  }
  assert.equal(unitDepth(360), 10.9);
  assert.equal(unitDepth(360, EnemyUnit, true), 8.45);
  const baseY = id => positions.get('landmark-' + id).y + 48;
  assert.ok(baseY('stones2') < baseY('stones3') && baseY('stones3') < baseY('stones'));
  assert.ok(baseY('shrub2') < baseY('stones2'));
  assert.ok(baseY('shrub') < baseY('bricks'));
  layer.landmarks.impact({ kind: 'fire', x: 286, y: 598, radius: 24 });
  layer.landmarks.impact({ kind: 'napalm', center: 538, width: 40 });
  assert.equal(layer.landmarks.capture().stones, undefined);
  assert.equal(layer.landmarks.capture().stones2, undefined);
  layer.landmarks.impact({ kind: 'blast', x: 286, y: 598, radius: 16 });
  assert.equal(layer.landmarks.capture().stones, 1);
  assert.equal(stages.get('landmark-stones'), 2);
  layer.landmarks.impact({ kind: 'napalm', center: 640, width: 128 });
  assert.equal(layer.landmarks.capture().shrub, 1);
  assert.equal(layer.landmarks.capture().tree, 1);
  assert.equal(layer.landmarks.capture().stones2, undefined);
  const center = { kind: 'blast', x: 620, y: 520, radius: 20 };
  layer.landmarks.impact(center);
  assert.equal(layer.landmarks.capture().bricks, 1);
  layer.landmarks.impact(center);
  assert.equal(layer.landmarks.capture().bricks, 2);
  layer.landmarks.impact({ kind: 'blast', x: 1200, y: 570, radius: 20 });
  layer.landmarks.impact({ kind: 'blast', x: 1200, y: 570, radius: 20 });
  assert.equal(layer.landmarks.capture().bricks2, 2);
  layer.landmarks.impact({ kind: 'blast', x: 666, y: 502, radius: 20 });
  for (const [key, { y, depth }] of positions) {
    if (y > 0 && lowerIds.some(id => key === 'landmark-' + id)
      && (key === 'landmark-bricks' || key === 'landmark-shrub' || key === 'landmark-stones')) {
      assert.ok(depth < unitDepth(480), 'обломки лежат под ногами');
    }
  }
  assert.equal(stages.get('landmark-bricks'), 3);
  assert.equal(stages.get('landmark-shrub'), 2);
  layer.destroy();
  assert.equal(positions.size, 0);
});

test('полевые камни стоят на линии иконок и раскалываются только от взрыва', async () => {
  const { createLandmarkLayer } = await load('./src/gfx/landmarkLayer.ts');
  const { stones } = await load('./src/systems/combat/Landmarks.ts');
  const positions = new Map();
  const skillY = 638 - 48;
  const scene = {
    add: { image(x, y, key) {
      positions.set(key, { x, y });
      return { setOrigin() { return this; }, setDepth() {} };
    } },
    textures: {
      get: () => ({ getSourceImage: () => ({}) }),
      remove: key => positions.delete(key),
      createCanvas(key, width, height) {
        const ctx = {
          translate() {}, clearRect() {}, save() {}, beginPath() {}, lineTo() {},
          clip() {}, drawImage() {}, restore() {},
          fillRect(x, y, w, h) {
            if (!key.startsWith('landmark-stones')) return;
            const origin = positions.get(key);
            assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
            assert.ok(origin.x + x >= 240 && origin.x + x + w < 1280);
            assert.ok(origin.y + y + h < 638);
          },
        };
        return { key, getContext: () => ctx, refresh() {} };
      },
    },
  };
  const layer = createLandmarkLayer(scene, false);
  for (const group of stones) {
    const origin = positions.get('landmark-' + group.id);
    assert.equal(origin.x, group.x - 64);
    assert.equal(origin.y, group.y - 48);
    assert.ok(Math.abs(group.y - skillY) <= 30, group.id + ' стоит на линии иконок');
  }
  layer.landmarks.impact({ kind: 'fire', x: stones[0].x, y: stones[0].y, radius: 12 });
  layer.landmarks.impact({ kind: 'napalm', center: stones[1].x, width: 24 });
  assert.equal(layer.landmarks.capture().stones, undefined);
  assert.equal(layer.landmarks.capture().stones2, undefined);
  layer.landmarks.impact({ kind: 'blast', x: stones[2].x, y: stones[2].y, radius: 12 });
  assert.equal(layer.landmarks.capture().stones3, 1);
  layer.destroy();
  assert.equal(positions.size, 0);
});

test('тень куста овальная и пропадает вместе с кроной', async () => {
  const { createLandmarkLayer } = await load('./src/gfx/landmarkLayer.ts');
  const shade = '#241d1966';
  const shadows = [];
  const scene = {
    add: { image() {
      return { setOrigin() { return this; }, setDepth() {} };
    } },
    textures: {
      get: () => ({ getSourceImage: () => ({}) }),
      remove() {},
      createCanvas(key) {
        let color = '';
        const ctx = {
          translate() {}, clearRect() {}, save() {}, beginPath() {}, lineTo() {},
          clip() {}, drawImage() {}, restore() {},
          set fillStyle(value) { color = value; },
          fillRect(x, y, w, h) {
            if (key === 'landmark-shrub' && color === shade) shadows.push({ x, y, w, h });
          },
        };
        return { key, getContext: () => ctx, refresh() {} };
      },
    },
  };
  const layer = createLandmarkLayer(scene, false);
  assert.ok(shadows.length > 1, 'тень куста собрана из нескольких полос');
  const widths = shadows.map(row => row.w);
  assert.ok(Math.min(...widths) < Math.max(...widths), 'края тени уже середины');
  assert.ok(shadows.every(row => row.h <= 2), 'тень не лежит одним прямоугольником');
  shadows.length = 0;
  layer.landmarks.impact({ kind: 'blast', x: 666, y: 502, radius: 20 });
  assert.equal(layer.landmarks.capture().shrub, 1);
  assert.equal(shadows.length, 0, 'после обгорания тени нет');
  layer.destroy();
});

test('после удара у куста остаются голые развилки без щепок у земли', async () => {
  const { createLandmarkLayer } = await load('./src/gfx/landmarkLayer.ts');
  const twigs = [];
  const leaves = [];
  const scene = {
    add: { image() {
      return { setOrigin() { return this; }, setDepth() {} };
    } },
    textures: {
      get: () => ({ getSourceImage: () => ({}) }),
      remove() {},
      createCanvas(key) {
        let color = '';
        const ctx = {
          translate() {}, clearRect() {}, save() {}, beginPath() {}, lineTo() {},
          clip() {}, drawImage() {}, restore() {},
          set fillStyle(value) { color = value; },
          fillRect(x, y, w, h) {
            if (key === 'landmark-shrub' && (color === '#6b4428' || color === '#3c2816')) {
              twigs.push({ x, y, w, h, color });
            }
            if (key === 'landmark-shrub' && (color === '#465d24' || color === '#657c2e' || color === '#354821')) {
              leaves.push({ x, y, w, h, color });
            }
            if (key === 'landmark-shrub' && (color === '#544334' || (color === '#382f22' && y >= 48))) {
              twigs.push({ debris: true, x, y, w, h, color });
            }
          },
        };
        return { key, getContext: () => ctx, refresh() {} };
      },
    },
  };
  const layer = createLandmarkLayer(scene, false);
  assert.equal(twigs.length, 0, 'у целого куста каркас скрыт листвой');
  twigs.length = 0;
  leaves.length = 0;
  layer.landmarks.impact({ kind: 'blast', x: 666, y: 502, radius: 20 });
  assert.equal(layer.landmarks.capture().shrub, 1);
  assert.ok(twigs.length > 20, 'голый куст собран из веток');
  assert.ok(twigs.every(twig => !twig.debris), 'щепок у подошвы больше нет');
  assert.ok(twigs.every(twig => twig.w === 1 && twig.h === 1), 'ветка рисуется пикселем');
  const xs = twigs.map(twig => twig.x);
  const ys = twigs.map(twig => twig.y);
  assert.ok(Math.min(...xs) < 52 && Math.max(...xs) > 76, 'развилки расходятся в стороны');
  assert.ok(Math.min(...ys) < 28 && Math.max(...ys) > 42, 'каркас стоит от кроны до земли');
  assert.ok(leaves.length > 12, 'у подошвы остаётся немного листвы');
  assert.ok(leaves.every(bit => bit.y >= 40), 'листва лежит у основания веток');
  layer.destroy();
});

test('трава под напалмом, силуэт дерева над огнём, текстуры освобождаются', async () => {
  const { createLandmarkLayer } = await load('./src/gfx/landmarkLayer.ts');
  const { NapalmStrip } = await load('./src/abilities/napalm/NapalmStrip.ts');
  const keys = new Set();
  const depths = new Map();
  const napalm = [];
  const sprite = {
    setOrigin() { return this; }, setDepth() { return this; }, play() {},
    setScale() { return this; }, setFlipX() {}, setDisplaySize() { return this; },
  };
  let refreshes = 0;
  let grass = 0;
  let silhouettes = 0;
  const wood = new Set();
  const trunk = [];
  const rows = new Map();
  const shadows = [];
  const roadside = new Set();
  const scene = {
    anims: { exists: () => true },
    textures: {
      exists: () => true,
      createCanvas(key, canvasWidth, canvasHeight) {
        assert.ok(!keys.has(key));
        keys.add(key);
        let clipped = false;
        const ctx = {
          translate() {}, save() {}, beginPath() {}, lineTo() {},
          clearRect(x, y, w) {
            if (key === 'landmark-ground') rows.clear();
            if (x + w > 1100) roadside.clear();
          },
          fillRect(x, y, width, height) {
            if (key === 'field-landmarks' && x >= 650 && x < 780) {
              assert.ok(depths.get(key) > napalm[1]);
              if (y >= 100) trunk.push([x, y, width, height, this.fillStyle]);
              for (let row = y; row < y + height; row++) wood.add(row);
            }
            if (x > 1000) {
              assert.ok(x + width <= 220 + canvasWidth && y + height <= canvasHeight);
              roadside.add(x + ',' + y);
            }
            if (depths.get(key) < napalm[0] && y === 134) shadows.push(width);
          },
          clip() { clipped = true; }, restore() { clipped = false; },
          drawImage(field, sx, sy, w, h, x, y) {
            if (clipped) {
              assert.ok(depths.get(key) > napalm[1]);
              silhouettes++;
            } else {
              assert.ok(depths.get(key) < napalm[0]);
              if (w > 2 && x > 600 && x < 820) {
                assert.ok(!rows.has(y), 'трава дерева ложится без перекрытий');
                rows.set(y, [x, x + w]);
              }
              grass++;
            }
          },
        };
        return { key, getContext: () => ctx, refresh() { refreshes++; } };
      },
      get: () => ({ getSourceImage: () => ({}), setFilter() {} }),
      remove: key => keys.delete(key),
    },
    add: {
      image: (x, y, key) => ({ setOrigin() { return this; }, setDepth(z) { depths.set(key, z); } }),
      container: () => ({ setDepth(z) { napalm.push(z); return this; }, add() {}, destroy() {} }),
      sprite: () => sprite, particles: () => ({}),
    },
  };
  const strip = new NapalmStrip(scene, 3000, 6);
  assert.ok(napalm[0] < napalm[1]);
  const layer = createLandmarkLayer(scene, false);
  assert.ok(trunk.length > 0);
  const leafyTrunk = trunk.slice();
  assert.equal(silhouettes, 1, 'с исходной поляны берём только крону');
  for (const stage of [1, 2]) {
    trunk.length = 0;
    grass = silhouettes = 0;
    wood.clear();
    layer.landmarks.impact({ kind: 'napalm', center: 640, width: 256 });
    assert.equal(layer.landmarks.capture().tree, stage);
    assert.ok(grass > 0);
    assert.equal(silhouettes, 0, 'старые ветви и основание не просвечивают');
    if (stage === 1) assert.deepEqual(trunk, leafyTrunk);
    for (let y = stage === 1 ? 50 : 120; y <= 135; y++) assert.ok(wood.has(y));
    if (stage === 2) assert.ok(!wood.has(90));
    for (let y = 0; y <= 146; y += 2) assert.ok(rows.has(y));
    const [left, right] = rows.get(130);
    assert.ok(left <= 666 && right >= 814, 'закрыта вся тень кроны');
    assert.ok(rows.get(100)[0] > 650, 'куст у кладки остался на месте');
  }
  assert.ok(shadows[1] < shadows[0], 'тень пня короче тени ствола');
  layer.landmarks.impact({ kind: 'napalm', center: 640, width: 256 });
  assert.equal(refreshes, 16);
  assert.ok(roadside.has('1076,84') && roadside.has('1174,69'));
  layer.landmarks.restore({ signpost: 1, crates: 1 });
  assert.ok(!roadside.has('1076,84') && !roadside.has('1174,69'));
  assert.ok(roadside.has('1076,120') && roadside.has('1158,89'));
  layer.landmarks.impact({ kind: 'blast', x: 1188, y: 110, radius: 20 });
  assert.ok(!roadside.has('1158,89') && roadside.has('1160,102'));
  strip.destroy();
  layer.destroy();
  assert.equal(createLandmarkLayer(scene, true), undefined);
  assert.equal(keys.size, 0);
});

test('Эскиз кампании меняется на волне после босса и дальше десятого не растёт', async () => {
  const { campaignFieldStage } = await load('./src/gfx/fieldStages.ts');
  assert.equal(campaignFieldStage(1), 0);
  assert.equal(campaignFieldStage(10), 0);
  assert.equal(campaignFieldStage(11), 1);
  assert.equal(campaignFieldStage(20), 1);
  assert.equal(campaignFieldStage(21), 2);
  assert.equal(campaignFieldStage(100), 9);
  assert.equal(campaignFieldStage(101), 10);
  assert.equal(campaignFieldStage(120), 10);
});

test('Кадры воронок сохраняют размеры для отступов и масштаба взрывов', () => {
  assert.deepEqual(Object.values(craterImages).map(frame), [
    { width: 193, height: 77 },
    { width: 243, height: 97 },
    { width: 193, height: 70 },
    { width: 194, height: 62 },
  ]);
});
