// Пикап, багги, вертолёт, тяжёлый танк, БТР и САУ держат фигуру силуэта: один прямоугольник оставлял воздух над капотом,
// перед носом, под винтом, над лбом танка, между колёсами БТР и под стволом САУ, и луч крита обрывался далеко от корпуса.
import assert from 'node:assert/strict';
import test from 'node:test';
import { expectBounds } from './expectBounds.mjs';
import { load } from '../load.mjs';

const { GAME, PickupTruck, RocketBuggy, Helicopter, HeavyTank, Btr, Howitzer } = await load('./tests/gameFixture.mjs');
const { hitAlong, unitHitbox } = await load('./src/systems/combat/unitHit.ts');
const { resolveShellHits } = await load('./src/systems/combat/resolveShellHits.ts');
const { critBeamReach } = await load('./src/systems/combat/critBeamReach.ts');

function placed(Unit, fit, scale, extra = {}) {
  return Object.assign(Object.create(Unit.prototype), {
    x: 400,
    y: 300,
    originX: fit.originX,
    originY: fit.originY,
    scaleX: scale,
    scaleY: scale,
    ...extra,
  });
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

test('пикап на ходу держит голову стрелка, пулемёт, кабину, кузов и колёса', () => {
  const unit = placed(PickupTruck, PickupTruck.placed, PickupTruck.placed.scale, { texture: { key: 'pickup-0' } });
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, PickupTruck.hitParts.length);
  for (let i = 0; i < parts.length; i += 1) {
    const fit = PickupTruck.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * PickupTruck.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * PickupTruck.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
  const rect = unit.hitRect();
  assert.ok(Math.abs(rect.bottom - unit.y) < 1e-6);
});

test('снаряд над капотом пикапа проходит мимо фигуры, луч крита встаёт у кабины', () => {
  const unit = placed(PickupTruck, PickupTruck.placed, PickupTruck.placed.scale, { texture: { key: 'pickup-0' } });
  const frame = PickupTruck.frame;
  const aboveHood = spritePoint(unit, frame, 20, 10);
  const hood = spritePoint(unit, frame, 20, 45);
  const cabin = spritePoint(unit, frame, 50, 24);
  const gunner = spritePoint(unit, frame, 112, 4);
  const parts = unit.hitRects();
  assert.equal(covers(parts, aboveHood), false);
  assert.equal(covers(parts, hood), true);
  assert.equal(covers(parts, cabin), true);
  assert.equal(covers(parts, gunner), true);
  assert.equal(hitAlong({ x0: aboveHood.x, y0: aboveHood.y - 8, x1: aboveHood.x, y1: aboveHood.y + 4 }, unit, 46), null);
  const along = hitAlong({ x0: 100, y0: cabin.y, x1: 700, y1: cabin.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: cabin.y, x1: 700, y1: cabin.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  const reach = critBeamReach(100, cabin.y, 0, 600, [unitHitbox(unit)]);
  assert.ok(Math.abs(100 + reach - cabin.x) > 1);
  assert.ok(reach < cabin.x - 100);
  const oldLeft = unit.x + (PickupTruck.placed.bodyX - unit.originX * frame.w) * unit.scaleX;
  assert.equal(reach > oldLeft - 100, true);
});

test('пикап на рубеже держит тело и пулемёт отдельными прямоугольниками', () => {
  const unit = placed(PickupTruck, PickupTruck.placed, PickupTruck.placed.scale, {
    texture: { key: PickupTruck.aimKey },
    aim: 0,
    recoil: { x: 0, climb: 0 },
  });
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, PickupTruck.aimHitParts.length + PickupTruck.gunHitParts.length);
  const gun = PickupTruck.gunHitRects(unit.x, unit.y, unit.scaleX, 0);
  for (let i = 0; i < gun.length; i += 1) {
    const part = parts[PickupTruck.aimHitParts.length + i];
    assert.ok(Math.abs(part.left - gun[i].left) < 1e-6);
    assert.ok(Math.abs(part.top - gun[i].top) < 1e-6);
    assert.ok(Math.abs(part.right - gun[i].right) < 1e-6);
    assert.ok(Math.abs(part.bottom - gun[i].bottom) < 1e-6);
  }
  const muzzle = PickupTruck.muzzleAt(unit.x, unit.y, unit.scaleX, 0);
  const barrel = { x: muzzle.x + 8, y: muzzle.y };
  const above = { x: muzzle.x + 8, y: muzzle.y - 18 };
  assert.equal(covers(parts, barrel), true);
  assert.equal(covers(parts, above), false);
});

test('багги держит носики ракет, блок, кабину, капот, кузов, днище и колёса', () => {
  const unit = placed(RocketBuggy, RocketBuggy.placed, RocketBuggy.placed.scale);
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, RocketBuggy.hitParts.length);
  for (let i = 0; i < parts.length; i += 1) {
    const fit = RocketBuggy.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * RocketBuggy.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * RocketBuggy.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
});

test('снаряд над капотом багги проходит мимо фигуры, луч крита встаёт у кабины', () => {
  const unit = placed(RocketBuggy, RocketBuggy.placed, RocketBuggy.placed.scale);
  const frame = RocketBuggy.frame;
  const aboveHood = spritePoint(unit, frame, 20, 30);
  const hood = spritePoint(unit, frame, 50, 50);
  const cabin = spritePoint(unit, frame, 100, 30);
  const tip = spritePoint(unit, frame, 125, 8);
  const wheel = spritePoint(unit, frame, 42, 80);
  const between = spritePoint(unit, frame, 90, 80);
  const parts = unit.hitRects();
  assert.equal(covers(parts, aboveHood), false);
  assert.equal(covers(parts, between), false);
  assert.equal(covers(parts, hood), true);
  assert.equal(covers(parts, cabin), true);
  assert.equal(covers(parts, tip), true);
  assert.equal(covers(parts, wheel), true);
  assert.equal(hitAlong({ x0: aboveHood.x, y0: aboveHood.y - 8, x1: aboveHood.x, y1: aboveHood.y + 4 }, unit, 46), null);
  const along = hitAlong({ x0: 100, y0: cabin.y, x1: 700, y1: cabin.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: cabin.y, x1: 700, y1: cabin.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  const reach = critBeamReach(100, cabin.y, 0, 600, [unitHitbox(unit)]);
  assert.ok(Math.abs(100 + reach - cabin.x) > 1);
  assert.ok(reach < cabin.x - 100);
  const oldLeft = unit.x + (RocketBuggy.placed.bodyX - unit.originX * frame.w) * unit.scaleX;
  assert.equal(reach > oldLeft - 100, true);
});

test('вертолёт держит винты, хвост, кабину, фюзеляж, салазки и пулемёт', () => {
  const unit = placed(Helicopter, Helicopter.placed, Helicopter.placed.scale, { aim: 0 });
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, Helicopter.hitParts.length + Helicopter.gunHitParts.length);
  for (let i = 0; i < Helicopter.hitParts.length; i += 1) {
    const fit = Helicopter.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * Helicopter.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * Helicopter.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
  }
  const gun = Helicopter.gunHitRects(unit.x, unit.y, unit.scaleX, 0);
  for (let i = 0; i < gun.length; i += 1) {
    const part = parts[Helicopter.hitParts.length + i];
    assert.ok(Math.abs(part.left - gun[i].left) < 1e-6);
    assert.ok(Math.abs(part.top - gun[i].top) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
});

test('снаряд перед носом вертолёта проходит мимо фигуры, луч крита встаёт у фюзеляжа', () => {
  const unit = placed(Helicopter, Helicopter.placed, Helicopter.placed.scale, { aim: 0 });
  const frame = Helicopter.frame;
  const ahead = spritePoint(unit, frame, -10, 60);
  const underRotor = spritePoint(unit, frame, 15, 30);
  const fuselage = spritePoint(unit, frame, 20, 60);
  const rotor = spritePoint(unit, frame, 96, 8);
  const parts = unit.hitRects();
  assert.equal(covers(parts, ahead), false);
  assert.equal(covers(parts, underRotor), false);
  assert.equal(covers(parts, fuselage), true);
  assert.equal(covers(parts, rotor), true);
  assert.equal(hitAlong({ x0: ahead.x - 20, y0: ahead.y, x1: ahead.x + 8, y1: ahead.y }, unit, 46), null);
  const along = hitAlong({ x0: 100, y0: fuselage.y, x1: 700, y1: fuselage.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: fuselage.y, x1: 700, y1: fuselage.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  const reach = critBeamReach(100, fuselage.y, 0, 600, [unitHitbox(unit)]);
  const oldLeft = unit.x + (-20 - unit.originX * frame.w) * unit.scaleX;
  assert.equal(reach > oldLeft - 100, true);
  assert.ok(Math.abs(100 + reach - fuselage.x) < 20);
});

test('тяжёлый танк держит башенку, башню, корпус, гусеницу и пушку', () => {
  const unit = placed(HeavyTank, HeavyTank.placed, HeavyTank.placed.scale, { aim: 0, recoil: { x: 0 } });
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, HeavyTank.hitParts.length + HeavyTank.gunHitParts.length);
  for (let i = 0; i < HeavyTank.hitParts.length; i += 1) {
    const fit = HeavyTank.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * HeavyTank.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * HeavyTank.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const gun = HeavyTank.gunHitRects(unit.x, unit.y, unit.scaleX, 0);
  for (let i = 0; i < gun.length; i += 1) {
    const part = parts[HeavyTank.hitParts.length + i];
    assert.ok(Math.abs(part.left - gun[i].left) < 1e-6);
    assert.ok(Math.abs(part.top - gun[i].top) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
});

test('снаряд над лбом тяжёлого танка проходит мимо фигуры, луч крита встаёт у башни', () => {
  const unit = placed(HeavyTank, HeavyTank.placed, HeavyTank.placed.scale, { aim: 0, recoil: { x: 0 } });
  const frame = HeavyTank.frame;
  const aboveGlacis = spritePoint(unit, frame, 70, 32);
  const cupola = spritePoint(unit, frame, 146, 21);
  const turret = spritePoint(unit, frame, 140, 40);
  const hull = spritePoint(unit, frame, 140, 80);
  const track = spritePoint(unit, frame, 140, 104);
  const barrel = spritePoint(unit, frame, 80, 44);
  const parts = unit.hitRects();
  assert.equal(covers(parts, aboveGlacis), false);
  assert.equal(covers(parts, cupola), true);
  assert.equal(covers(parts, turret), true);
  assert.equal(covers(parts, hull), true);
  assert.equal(covers(parts, track), true);
  assert.equal(covers(parts, barrel), true);
  assert.equal(hitAlong({ x0: aboveGlacis.x, y0: aboveGlacis.y - 8, x1: aboveGlacis.x, y1: aboveGlacis.y + 4 }, unit, 46), null);
  const along = hitAlong({ x0: 100, y0: turret.y, x1: 700, y1: turret.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: turret.y, x1: 700, y1: turret.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  const reach = critBeamReach(100, turret.y, 0, 600, [unitHitbox(unit)]);
  const oldLeft = unit.x + (HeavyTank.placed.bodyX - unit.originX * frame.w) * unit.scaleX;
  assert.equal(reach > oldLeft - 100, true);
});

test('БТР держит башенку, крышу, нос, корпус, колёса и пушку', () => {
  const unit = placed(Btr, Btr.hullFit, Btr.scale, { aim: 0, recoil: { x: 0 } });
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, Btr.hitParts.length + Btr.gunHitParts.length);
  for (let i = 0; i < Btr.hitParts.length; i += 1) {
    const fit = Btr.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * Btr.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * Btr.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const gun = Btr.gunHitRects(unit.x, unit.y, unit.scaleX, 0);
  for (let i = 0; i < gun.length; i += 1) {
    const part = parts[Btr.hitParts.length + i];
    assert.ok(Math.abs(part.left - gun[i].left) < 1e-6);
    assert.ok(Math.abs(part.top - gun[i].top) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
});

test('снаряд над носом БТР и между колёсами проходит мимо фигуры, луч крита встаёт у корпуса', () => {
  const unit = placed(Btr, Btr.hullFit, Btr.scale, { aim: 0, recoil: { x: 0 } });
  const frame = Btr.frame;
  const aboveNose = spritePoint(unit, frame, 50, 40);
  const between = spritePoint(unit, frame, 99, 93);
  const turret = spritePoint(unit, frame, 120, 38);
  const hull = spritePoint(unit, frame, 140, 70);
  const wheel = spritePoint(unit, frame, 83, 93);
  const barrel = spritePoint(unit, frame, 70, 40);
  const parts = unit.hitRects();
  assert.equal(covers(parts, aboveNose), false);
  assert.equal(covers(parts, between), false);
  assert.equal(covers(parts, turret), true);
  assert.equal(covers(parts, hull), true);
  assert.equal(covers(parts, wheel), true);
  assert.equal(covers(parts, barrel), true);
  assert.equal(hitAlong({ x0: aboveNose.x, y0: aboveNose.y - 8, x1: aboveNose.x, y1: aboveNose.y + 4 }, unit, 46), null);
  const along = hitAlong({ x0: 100, y0: hull.y, x1: 700, y1: hull.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: hull.y, x1: 700, y1: hull.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  const reach = critBeamReach(100, hull.y, 0, 600, [unitHitbox(unit)]);
  const nose = Math.min(...parts
    .filter((part) => part.top <= hull.y && part.bottom >= hull.y)
    .map((part) => part.left));
  assert.ok(Math.abs(100 + reach - nose) < 1e-6);
});

test('САУ держит ступени ствола, рубку, скос корпуса и гусеницу', () => {
  const unit = placed(Howitzer, Howitzer.placed, Howitzer.placed.scale);
  const parts = unit.hitRects();
  expectBounds(unit, parts);
  assert.equal(parts.length, Howitzer.hitParts.length);
  for (let i = 0; i < parts.length; i += 1) {
    const fit = Howitzer.hitParts[i];
    const left = unit.x + (fit.bodyX - unit.originX * Howitzer.frame.w) * unit.scaleX;
    const top = unit.y + (fit.bodyY - unit.originY * Howitzer.frame.h) * unit.scaleY;
    assert.ok(Math.abs(parts[i].left - left) < 1e-6);
    assert.ok(Math.abs(parts[i].top - top) < 1e-6);
    assert.ok(Math.abs(parts[i].right - (left + fit.bodyW * unit.scaleX)) < 1e-6);
    assert.ok(Math.abs(parts[i].bottom - (top + fit.bodyH * unit.scaleY)) < 1e-6);
  }
  const box = unitHitbox(unit);
  assert.equal('rects' in box, true);
});

test('снаряд под стволом САУ и над носом корпуса проходит мимо фигуры, луч крита встаёт у рубки', () => {
  const unit = placed(Howitzer, Howitzer.placed, Howitzer.placed.scale);
  const frame = Howitzer.frame;
  const underBarrel = spritePoint(unit, frame, 70, 40);
  const underLowerBarrel = spritePoint(unit, frame, 100, 50);
  const aboveHull = spritePoint(unit, frame, 80, 62);
  const muzzle = spritePoint(unit, frame, 52, 14);
  const barrel = spritePoint(unit, frame, 80, 32);
  const casemate = spritePoint(unit, frame, 160, 68);
  const hull = spritePoint(unit, frame, 140, 88);
  const track = spritePoint(unit, frame, 140, 104);
  const parts = unit.hitRects();
  assert.equal(covers(parts, underBarrel), false);
  assert.equal(covers(parts, underLowerBarrel), false);
  assert.equal(covers(parts, aboveHull), false);
  assert.equal(covers(parts, muzzle), true);
  assert.equal(covers(parts, barrel), true);
  assert.equal(covers(parts, casemate), true);
  assert.equal(covers(parts, hull), true);
  assert.equal(covers(parts, track), true);
  assert.equal(hitAlong({ x0: underBarrel.x, y0: underBarrel.y - 8, x1: underBarrel.x, y1: underBarrel.y + 4 }, unit, 46), null);
  const along = hitAlong({ x0: 100, y0: casemate.y, x1: 700, y1: casemate.y }, unit, 46);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hits = resolveShellHits(
    { x0: 100, y0: casemate.y, x1: 700, y1: casemate.y },
    [unitHitbox(unit)],
  );
  assert.equal(hits.length, 1);
  const reach = critBeamReach(100, casemate.y, 0, 600, [unitHitbox(unit)]);
  const nose = Math.min(...parts
    .filter((part) => part.top <= casemate.y && part.bottom >= casemate.y)
    .map((part) => part.left));
  assert.ok(Math.abs(100 + reach - nose) < 1e-6);
});

test('стоящий тяжёлый танк восстанавливает обе колеи до края поля и продолжает их при движении', () => {
  let sizes = 0;
  const scene = {
    textures: { exists: () => true },
    add: {
      tileSprite: (x, y, width, height) => ({
        x, y, width, height,
        setOrigin() {}, setScale() {}, setDepth() {},
        setPosition(x, y) { Object.assign(this, { x, y }); },
        setSize(width, height) { sizes++; Object.assign(this, { width, height }); },
      }),
    },
  };
  const tank = placed(HeavyTank, HeavyTank.placed, HeavyTank.placed.scale, { scene, rutRibbon: [] });
  const front = tank.trackFront();
  tank.layRut();
  assert.equal(tank.rutRibbon.length, 2);
  const check = x => {
    for (const ribbon of tank.rutRibbon) {
      assert.equal(ribbon.x, x);
      assert.equal(ribbon.tilePositionX, x);
      assert.equal(ribbon.width, GAME.width - x);
    }
  };
  check(front);
  sizes = 0;
  for (let i = 0; i < 60; i++) tank.layRut();
  assert.equal(sizes, 0);
  tank.x -= 12;
  tank.layRut();
  check(front - 12);
});
