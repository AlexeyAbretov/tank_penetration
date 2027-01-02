// Пехота держит фигуру силуэта: круг больше не торчит под подошвой и перед стволом.
// У штурмовика фигура из трёх прямоугольников: ствол больше не тянет воздух над собой и под собой.
// У стрелка на шаге фигура из каски, груди, винтовки и ног: ствол больше не тянет воздух над собой и под собой.
// На стрельбе винтовка входит в фигуру отдельными частями.
// У ракетчика на шаге фигура из каски, трубы с грудью и ног: труба выдвигает фигуру вперёд.
// У суперсолдата фигура из частей силуэта: на беге пулемёт не тянет воздух, на стрельбе ствол входит в фигуру.
import assert from 'node:assert/strict';
import test from 'node:test';
import { expectBounds } from './expectBounds.mjs';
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

test('стрелок на шаге держит габарит шага до подошвы', () => {
  const unit = placed(GunnerInfantry, GunnerInfantry.fit, EnemyUnit.placed.scale, 'gunner-0');
  expectFit(unit, GunnerInfantry.frame, GunnerInfantry.hit, EnemyUnit.placed.scale);
});

test('стрелок на шаге держит каску, грудь, винтовку и ноги отдельными прямоугольниками', () => {
  const unit = placed(GunnerInfantry, GunnerInfantry.fit, EnemyUnit.placed.scale, 'gunner-0');
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, GunnerInfantry.hitParts.length);
  for (let i = 0; i < parts.length; i += 1) {
    const fit = GunnerInfantry.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * GunnerInfantry.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * GunnerInfantry.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
  assert.equal('radius' in box, false);
});

test('снаряд над винтовкой и под винтовкой шагающего стрелка проходит мимо фигуры', () => {
  const unit = placed(GunnerInfantry, GunnerInfantry.fit, EnemyUnit.placed.scale, 'gunner-0');
  const frame = GunnerInfantry.frame;
  const above = spritePoint(unit, frame, 8, 16);
  const below = spritePoint(unit, frame, 4, 50);
  const rifle = spritePoint(unit, frame, 4, 36);
  const helmet = spritePoint(unit, frame, 32, 6);
  const legs = spritePoint(unit, frame, 32, 50);
  const parts = unit.hitRects();
  assert.equal(covers(parts, above), false);
  assert.equal(covers(parts, below), false);
  assert.equal(covers(parts, rifle), true);
  assert.equal(covers(parts, helmet), true);
  assert.equal(covers(parts, legs), true);
  const aboveTop = spritePoint(unit, frame, 8, 8);
  const aboveBottom = spritePoint(unit, frame, 8, 22);
  const belowTop = spritePoint(unit, frame, 4, 46);
  const belowBottom = spritePoint(unit, frame, 4, 58);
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

test('стрелок в стойке держит тело и винтовку отдельными прямоугольниками', () => {
  const unit = placed(GunnerInfantry, GunnerInfantry.aimFit, EnemyUnit.placed.scale, GunnerInfantry.aimKey);
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, GunnerInfantry.aimHitParts.length + GunnerInfantry.rifleHitParts.length);
  for (let i = 0; i < GunnerInfantry.aimHitParts.length; i += 1) {
    const fit = GunnerInfantry.aimHitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * GunnerInfantry.aimFrame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * GunnerInfantry.aimFrame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const rifle = GunnerInfantry.rifleHitRects(unit.x, unit.y, unit.scaleX, 0);
  for (let i = 0; i < rifle.length; i += 1) {
    const part = parts[GunnerInfantry.aimHitParts.length + i];
    assert.ok(Math.abs(part.left - rifle[i].left) < 1e-6);
    assert.ok(Math.abs(part.top - rifle[i].top) < 1e-6);
    assert.ok(Math.abs(part.right - rifle[i].right) < 1e-6);
    assert.ok(Math.abs(part.bottom - rifle[i].bottom) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
  const rect = unit.hitRect();
  const body = GunnerInfantry.aimHit;
  const bodyLeft = unit.x + (body.bodyX - unit.originX * GunnerInfantry.aimFrame.w) * unit.scaleX;
  assert.equal(rect.left < bodyLeft, true);
  assert.ok(Math.abs(rect.bottom - unit.y) < 1e-6);
});

test('снаряд по винтовке стреляющего стрелка попадает, воздух над стволом проходит мимо', () => {
  const unit = placed(GunnerInfantry, GunnerInfantry.aimFit, EnemyUnit.placed.scale, GunnerInfantry.aimKey);
  const muzzle = GunnerInfantry.muzzleAt(unit.x, unit.y, unit.scaleX, 0);
  const barrel = { x: muzzle.x + 8, y: muzzle.y };
  const above = { x: muzzle.x + 8, y: muzzle.y - 18 };
  const parts = unit.hitRects();
  assert.equal(covers(parts, barrel), true);
  assert.equal(covers(parts, above), false);
  const along = hitAlong({ x0: 100, y0: barrel.y, x1: 700, y1: barrel.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: barrel.y, x1: 700, y1: barrel.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  assert.equal(hitAlong({ x0: above.x, y0: above.y - 8, x1: above.x, y1: above.y + 4 }, unit, 46), null);
});

test('ракетчик на шаге и на колене держит свой прямоугольник', () => {
  const walk = placed(RocketInfantry, RocketInfantry.fit, EnemyUnit.placed.scale, 'rocketman-0');
  expectFit(walk, RocketInfantry.frame, RocketInfantry.hit, EnemyUnit.placed.scale);
  const aim = placed(RocketInfantry, RocketInfantry.aimFit, EnemyUnit.placed.scale, RocketInfantry.aimKey);
  expectFit(aim, RocketInfantry.aimFrame, RocketInfantry.aimHit, EnemyUnit.placed.scale);
});

test('ракетчик на шаге держит каску, трубу с грудью и ноги отдельными прямоугольниками', () => {
  const unit = placed(RocketInfantry, RocketInfantry.fit, EnemyUnit.placed.scale, 'rocketman-0');
  const parts = unit.hitRects();
  assert.equal(parts.length, RocketInfantry.hitParts.length);
  for (let i = 0; i < parts.length; i += 1) {
    const fit = RocketInfantry.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * RocketInfantry.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * RocketInfantry.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
  assert.equal('radius' in box, false);
  const rect = unit.hitRect();
  const tube = parts[1];
  assert.equal(tube.left <= rect.left + 1e-6, true);
  assert.equal(tube.left < parts[0].left, true);
  assert.equal(tube.left < parts[2].left, true);
});

test('снаряд над трубой и под трубой шагающего ракетчика проходит мимо фигуры', () => {
  const unit = placed(RocketInfantry, RocketInfantry.fit, EnemyUnit.placed.scale, 'rocketman-0');
  const frame = RocketInfantry.frame;
  const above = spritePoint(unit, frame, 8, 3);
  const below = spritePoint(unit, frame, 8, 28);
  const tube = spritePoint(unit, frame, 4, 12);
  const helmet = spritePoint(unit, frame, 22, 3);
  const legs = spritePoint(unit, frame, 22, 40);
  const parts = unit.hitRects();
  assert.equal(covers(parts, above), false);
  assert.equal(covers(parts, below), false);
  assert.equal(covers(parts, tube), true);
  assert.equal(covers(parts, helmet), true);
  assert.equal(covers(parts, legs), true);
  const aboveTop = spritePoint(unit, frame, 8, 1);
  const aboveBottom = spritePoint(unit, frame, 8, 5);
  const belowTop = spritePoint(unit, frame, 8, 22);
  const belowBottom = spritePoint(unit, frame, 8, 40);
  assert.equal(hitAlong({ x0: aboveTop.x, y0: aboveTop.y, x1: aboveBottom.x, y1: aboveBottom.y }, unit, 46), null);
  assert.equal(hitAlong({ x0: belowTop.x, y0: belowTop.y, x1: belowBottom.x, y1: belowBottom.y }, unit, 46), null);
  const tubeAlong = hitAlong({ x0: 100, y0: tube.y, x1: 700, y1: tube.y }, unit, 46);
  assert.equal(tubeAlong !== null && tubeAlong > 0 && tubeAlong < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: tube.y, x1: 700, y1: tube.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
});

test('ракетчик на колене держит один прямоугольник стойки', () => {
  const unit = placed(RocketInfantry, RocketInfantry.aimFit, EnemyUnit.placed.scale, RocketInfantry.aimKey);
  const parts = unit.hitRects();
  assert.equal(parts.length, 1);
  const rect = unit.hitRect();
  assert.ok(Math.abs(parts[0].left - rect.left) < 1e-6);
  assert.ok(Math.abs(parts[0].top - rect.top) < 1e-6);
  assert.ok(Math.abs(parts[0].right - rect.right) < 1e-6);
  assert.ok(Math.abs(parts[0].bottom - rect.bottom) < 1e-6);
});

test('суперсолдат на беге держит габарит шага до подошвы', () => {
  const unit = placed(SuperSoldier, SuperSoldier.fit, SuperSoldier.scale, 'super-0');
  expectFit(unit, SuperSoldier.frame, SuperSoldier.hit, SuperSoldier.scale);
});

test('суперсолдат на беге держит каску, спину, пулемёт с грудью и ноги отдельными прямоугольниками', () => {
  const unit = placed(SuperSoldier, SuperSoldier.fit, SuperSoldier.scale, 'super-0');
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, SuperSoldier.hitParts.length);
  for (let i = 0; i < parts.length; i += 1) {
    const fit = SuperSoldier.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * SuperSoldier.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * SuperSoldier.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
  assert.equal('radius' in box, false);
});

test('снаряд над пулемётом и под пулемётом бегущего суперсолдата проходит мимо фигуры', () => {
  const unit = placed(SuperSoldier, SuperSoldier.fit, SuperSoldier.scale, 'super-0');
  const frame = SuperSoldier.frame;
  const above = spritePoint(unit, frame, 10, 20);
  const below = spritePoint(unit, frame, 8, 70);
  const gun = spritePoint(unit, frame, 8, 52);
  const helmet = spritePoint(unit, frame, 64, 8);
  const legs = spritePoint(unit, frame, 64, 90);
  const parts = unit.hitRects();
  assert.equal(covers(parts, above), false);
  assert.equal(covers(parts, below), false);
  assert.equal(covers(parts, gun), true);
  assert.equal(covers(parts, helmet), true);
  assert.equal(covers(parts, legs), true);
  const aboveTop = spritePoint(unit, frame, 10, 8);
  const aboveBottom = spritePoint(unit, frame, 10, 32);
  const belowTop = spritePoint(unit, frame, 8, 66);
  const belowBottom = spritePoint(unit, frame, 8, 100);
  assert.equal(hitAlong({ x0: aboveTop.x, y0: aboveTop.y, x1: aboveBottom.x, y1: aboveBottom.y }, unit, 46), null);
  assert.equal(hitAlong({ x0: belowTop.x, y0: belowTop.y, x1: belowBottom.x, y1: belowBottom.y }, unit, 46), null);
  const gunAlong = hitAlong({ x0: 100, y0: gun.y, x1: 700, y1: gun.y }, unit, 46);
  assert.equal(gunAlong !== null && gunAlong > 0 && gunAlong < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: gun.y, x1: 700, y1: gun.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
});

test('суперсолдат в стойке держит тело и пулемёт отдельными прямоугольниками', () => {
  const unit = placed(SuperSoldier, SuperSoldier.aimFit, SuperSoldier.scale, SuperSoldier.aimKey);
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, SuperSoldier.aimHitParts.length + SuperSoldier.gunHitParts.length);
  for (let i = 0; i < SuperSoldier.aimHitParts.length; i += 1) {
    const fit = SuperSoldier.aimHitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * SuperSoldier.aimFrame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * SuperSoldier.aimFrame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const gun = SuperSoldier.gunHitRects(unit.x, unit.y, unit.scaleX, 0);
  for (let i = 0; i < gun.length; i += 1) {
    const part = parts[SuperSoldier.aimHitParts.length + i];
    assert.ok(Math.abs(part.left - gun[i].left) < 1e-6);
    assert.ok(Math.abs(part.top - gun[i].top) < 1e-6);
    assert.ok(Math.abs(part.right - gun[i].right) < 1e-6);
    assert.ok(Math.abs(part.bottom - gun[i].bottom) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
  const rect = unit.hitRect();
  const body = SuperSoldier.aimHit;
  const bodyLeft = unit.x + (body.bodyX - unit.originX * SuperSoldier.aimFrame.w) * unit.scaleX;
  assert.equal(rect.left < bodyLeft, true);
  assert.ok(Math.abs(rect.bottom - unit.y) < 1e-6);
});

test('снаряд по пулемёту стреляющего суперсолдата попадает, воздух над стволом проходит мимо', () => {
  const unit = placed(SuperSoldier, SuperSoldier.aimFit, SuperSoldier.scale, SuperSoldier.aimKey);
  const muzzle = SuperSoldier.muzzleAt(unit.x, unit.y, unit.scaleX, 0);
  const barrel = { x: muzzle.x + 8, y: muzzle.y };
  const above = { x: muzzle.x + 8, y: muzzle.y - 18 };
  const parts = unit.hitRects();
  assert.equal(covers(parts, barrel), true);
  assert.equal(covers(parts, above), false);
  const along = hitAlong({ x0: 100, y0: barrel.y, x1: 700, y1: barrel.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: barrel.y, x1: 700, y1: barrel.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  assert.equal(hitAlong({ x0: above.x, y0: above.y - 8, x1: above.x, y1: above.y + 4 }, unit, 46), null);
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

test('базовая фигура врага сохраняет круг и одиночный прямоугольник', () => {
  const unit = Object.create(EnemyUnit.prototype);
  assert.equal(unit.hitRects(), null);
  const rect = { left: 1, top: 2, right: 3, bottom: 4 };
  unit.hitRect = () => rect;
  assert.deepEqual(unit.hitRects(), [rect]);
});

test('глубина и здоровье обновляются до проверки оглушения и паузы', () => {
  for (const [held, paused] of [[true, false], [false, true], [false, false]]) {
    const calls = [];
    const unit = Object.assign(Object.create(EnemyUnit.prototype), {
      anims: {}, scene: { time: { paused }, registry: new Map() },
      placeDepth() { calls.push('depth'); },
      syncBar() { calls.push('bar'); },
      tickHold() { calls.push('hold'); return held; },
      act() { calls.push('act'); },
    });
    unit.preUpdate(0, 16);
    assert.deepEqual(calls, held || paused ? ['depth', 'bar', 'hold'] : ['depth', 'bar', 'hold', 'act']);
  }
});

test('повёрнутый пулемёт суперсолдата входит в габарит и принимает попадание', () => {
  const unit = placed(SuperSoldier, SuperSoldier.aimFit, SuperSoldier.scale, SuperSoldier.aimKey);
  unit.aim = 0.25;
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  const muzzle = SuperSoldier.muzzleAt(unit.x, unit.y, unit.scaleX, unit.aim);
  const x = muzzle.x + 8;
  const shot = y => hitAlong({ x0: x, y0: y - 2, x1: x, y1: y + 2 }, unit, 46);
  assert.notEqual(shot(muzzle.y), null);
  assert.equal(shot(muzzle.y - 18), null);
});
