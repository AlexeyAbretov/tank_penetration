// Пехота держит фигуру силуэта: круг больше не торчит под подошвой и перед стволом.
// У штурмовика фигура из трёх прямоугольников: ствол больше не тянет воздух над собой и под собой.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { GunnerInfantry, RocketInfantry, EnemyUnit } = await load('./tests/gameFixture.mjs');
const { AssaultInfantry } = await load('./src/entities/enemies/AssaultInfantry.ts');
const { SuperSoldier } = await load('./src/entities/enemies/SuperSoldier.ts');
const { hitAlong, unitHitbox } = await load('./src/systems/combat/unitHit.ts');
const { resolveShellHits } = await load('./src/systems/combat/resolveShellHits.ts');

function placed(Unit, fit, scale, textureKey = '') {
  return Object.assign(Object.create(Unit.prototype), {
    x: 400,
    y: 300,
    originX: fit.originX,
    originY: fit.originY,
    scaleX: scale,
    scaleY: scale,
    texture: { key: textureKey },
  });
}

function expectFit(unit, frame, fit, scale) {
  const rect = unit.hitRect();
  const left = unit.x + (fit.bodyX - unit.originX * frame.w) * scale;
  const top = unit.y + (fit.bodyY - unit.originY * frame.h) * scale;
  assert.ok(Math.abs(rect.left - left) < 1e-6);
  assert.ok(Math.abs(rect.top - top) < 1e-6);
  assert.ok(Math.abs(rect.right - (left + fit.bodyW * scale)) < 1e-6);
  assert.ok(Math.abs(rect.bottom - (top + fit.bodyH * scale)) < 1e-6);
  assert.ok(Math.abs(rect.bottom - unit.y) < 1e-6);
  const box = unitHitbox(unit);
  assert.equal('radius' in box, false);
  return rect;
}

function spritePoint(unit, frame, fx, fy) {
  return {
    x: unit.x + (fx - unit.originX * frame.w) * unit.scaleX,
    y: unit.y + (fy - unit.originY * frame.h) * unit.scaleY,
  };
}

function covers(parts, point) {
  return parts.some((rect) => (
    point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
  ));
}

test('штурмовик держит прямоугольник шага до подошвы', () => {
  const unit = placed(AssaultInfantry, AssaultInfantry.fit, EnemyUnit.placed.scale);
  expectFit(unit, AssaultInfantry.frame, AssaultInfantry.hit, EnemyUnit.placed.scale);
});

test('штурмовик держит каску, ствол с грудью и ноги отдельными прямоугольниками', () => {
  const unit = placed(AssaultInfantry, AssaultInfantry.fit, EnemyUnit.placed.scale);
  const parts = unit.hitRects();
  assert.equal(parts.length, AssaultInfantry.hitParts.length);
  for (let i = 0; i < parts.length; i += 1) {
    const fit = AssaultInfantry.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * AssaultInfantry.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * AssaultInfantry.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
  assert.equal('radius' in box, false);
});

test('снаряд над стволом и под стволом штурмовика проходит мимо фигуры', () => {
  const unit = placed(AssaultInfantry, AssaultInfantry.fit, EnemyUnit.placed.scale);
  const frame = AssaultInfantry.frame;
  const above = spritePoint(unit, frame, 10, 6);
  const below = spritePoint(unit, frame, 8, 32);
  const rifle = spritePoint(unit, frame, 4, 18);
  const helmet = spritePoint(unit, frame, 36, 8);
  const legs = spritePoint(unit, frame, 36, 40);
  const parts = unit.hitRects();
  assert.equal(covers(parts, above), false);
  assert.equal(covers(parts, below), false);
  assert.equal(covers(parts, rifle), true);
  assert.equal(covers(parts, helmet), true);
  assert.equal(covers(parts, legs), true);
  const aboveTop = spritePoint(unit, frame, 10, 2);
  const aboveBottom = spritePoint(unit, frame, 10, 10);
  const belowTop = spritePoint(unit, frame, 8, 28);
  const belowBottom = spritePoint(unit, frame, 8, 50);
  assert.equal(hitAlong({ x0: aboveTop.x, y0: aboveTop.y, x1: aboveBottom.x, y1: aboveBottom.y }, unit, 46), null);
  assert.equal(hitAlong({ x0: belowTop.x, y0: belowTop.y, x1: belowBottom.x, y1: belowBottom.y }, unit, 46), null);
  const rifleAlong = hitAlong({ x0: 100, y0: rifle.y, x1: 700, y1: rifle.y }, unit, 46);
  assert.equal(rifleAlong !== null && rifleAlong > 0 && rifleAlong < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: rifle.y, x1: 700, y1: rifle.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
});

test('стрелок на шаге и в стойке держит свой прямоугольник', () => {
  const walk = placed(GunnerInfantry, GunnerInfantry.fit, EnemyUnit.placed.scale, 'gunner-0');
  expectFit(walk, GunnerInfantry.frame, GunnerInfantry.hit, EnemyUnit.placed.scale);
  const aim = placed(GunnerInfantry, GunnerInfantry.aimFit, EnemyUnit.placed.scale, GunnerInfantry.aimKey);
  expectFit(aim, GunnerInfantry.aimFrame, GunnerInfantry.aimHit, EnemyUnit.placed.scale);
});

test('ракетчик на шаге и на колене держит свой прямоугольник', () => {
  const walk = placed(RocketInfantry, RocketInfantry.fit, EnemyUnit.placed.scale, 'rocketman-0');
  expectFit(walk, RocketInfantry.frame, RocketInfantry.hit, EnemyUnit.placed.scale);
  const aim = placed(RocketInfantry, RocketInfantry.aimFit, EnemyUnit.placed.scale, RocketInfantry.aimKey);
  expectFit(aim, RocketInfantry.aimFrame, RocketInfantry.aimHit, EnemyUnit.placed.scale);
});

test('суперсолдат на беге и в стойке держит свой прямоугольник', () => {
  const run = placed(SuperSoldier, SuperSoldier.fit, SuperSoldier.scale, 'super-0');
  expectFit(run, SuperSoldier.frame, SuperSoldier.hit, SuperSoldier.scale);
  const aim = placed(SuperSoldier, SuperSoldier.aimFit, SuperSoldier.scale, SuperSoldier.aimKey);
  expectFit(aim, SuperSoldier.aimFrame, SuperSoldier.aimHit, SuperSoldier.scale);
});

test('снаряд под подошвой и перед фигурой ракетчика проходит мимо прямоугольника', () => {
  const unit = placed(RocketInfantry, RocketInfantry.aimFit, EnemyUnit.placed.scale, RocketInfantry.aimKey);
  const rect = unit.hitRect();
  const under = rect.bottom + 4;
  const ahead = rect.left - 4;
  assert.equal(hitAlong({ x0: 100, y0: under, x1: 700, y1: under }, unit, 46), null);
  assert.equal(hitAlong({ x0: ahead, y0: 100, x1: ahead, y1: 400 }, unit, 46), null);
  const through = (rect.top + rect.bottom) / 2;
  const along = hitAlong({ x0: 100, y0: through, x1: 700, y1: through }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: through, x1: 700, y1: through },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  assert.ok(Math.abs(100 + 600 * hits[0].along - rect.left) < 1e-6);
});

test('старый круг ракетчика ещё доставал точку под подошвой, прямоугольник её не берёт', () => {
  const unit = placed(RocketInfantry, RocketInfantry.aimFit, EnemyUnit.placed.scale, RocketInfantry.aimKey);
  unit.displayHeight = RocketInfantry.aimFrame.h * EnemyUnit.placed.scale;
  const rect = unit.hitRect();
  const circleY = unit.y - unit.displayHeight * 0.42;
  const belowFeet = unit.y + 4;
  assert.equal(belowFeet > rect.bottom, true);
  assert.equal(Math.hypot(0, belowFeet - circleY) <= EnemyUnit.shellHitRadius, true);
  assert.equal(hitAlong({ x0: 100, y0: belowFeet, x1: 700, y1: belowFeet }, unit, EnemyUnit.shellHitRadius), null);
});
