// Выбор высоты штурмовика: зазор, шаг после разрыва, мины и пятна зажигательного.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const {
  pickAssaultLane,
  pathHitsMine,
  pathHitsPatch,
  ASSAULT_GAP,
  ASSAULT_LANE,
  MINE_LANE,
} = await load('./src/systems/combat/assaultLane.ts');

const base = {
  x: 640,
  y: 360,
  reason: 'space',
  mines: [],
  patches: [],
  others: [{ y: 360 }],
};

test('свободный зазор новую высоту не просит', () => {
  assert.equal(pickAssaultLane({ ...base, others: [{ y: 360 + ASSAULT_GAP }] }), null);
});

test('тесный сосед сдвигает штурмовика на зазор', () => {
  const y = pickAssaultLane(base);
  assert.ok(y !== null);
  assert.ok(Math.abs(y - 360) >= ASSAULT_GAP - 1);
  assert.ok(y >= ASSAULT_LANE.min && y <= ASSAULT_LANE.max);
});

test('после разрыва шаг уходит от высоты взрыва', () => {
  const y = pickAssaultLane({ ...base, reason: 'dodge', blastY: 360, others: [] });
  assert.ok(y !== null);
  assert.ok(Math.abs(y - 360) >= 40);
  assert.ok(Math.abs(y - 360) <= 70);
});

test('мина закрывает новую линию, своя линия остаётся слепой', () => {
  const open = pickAssaultLane({ ...base, others: [] , reason: 'dodge', blastY: 300 });
  assert.ok(open !== null);
  const blocked = pickAssaultLane({
    ...base,
    reason: 'dodge',
    blastY: 300,
    others: [],
    mines: [{ x: 500, y: open }],
  });
  if (blocked !== null) {
    assert.notEqual(blocked, open);
    assert.equal(pathHitsMine(640, blocked, [{ x: 500, y: open }]), false);
  }
  assert.equal(pathHitsMine(640, 360, [{ x: 500, y: 360 }]), true);
  assert.equal(pathHitsMine(640, 360 + MINE_LANE + 1, [{ x: 500, y: 360 }]), false);
});

test('пятно на пути просит обход, костры в этот расчёт не входят', () => {
  const patch = { x: 500, y: 360, radius: 40 };
  assert.equal(pathHitsPatch(640, 360, [patch]), true);
  const y = pickAssaultLane({
    ...base,
    reason: 'patch',
    others: [],
    patches: [patch],
  });
  assert.ok(y !== null);
  assert.equal(pathHitsPatch(640, y, [patch]), false);
});

test('закрытые стороны оставляют солдата на месте', () => {
  const y = pickAssaultLane({
    ...base,
    reason: 'dodge',
    blastY: 360,
    others: [],
    mines: [
      { x: 500, y: 304 },
      { x: 500, y: 416 },
      { x: 500, y: 320 },
      { x: 500, y: 400 },
      { x: 500, y: 290 },
      { x: 500, y: 430 },
    ],
  });
  assert.equal(y, null);
});
