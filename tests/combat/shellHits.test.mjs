// Попадания снаряда в кадре боя и порядок входа в фигуры целей без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { ShellCombat, EnemyUnit, Helicopter, DroneCarrier, HeavyTank, Btr, Howitzer, PickupTruck, RocketBuggy, Physics, StrikeDrone } = await load('./tests/gameFixture.mjs');
const { resolveShellHits, shellExit } = await load('./src/systems/combat/resolveShellHits.ts');

const soldier = (x, radius = EnemyUnit.shellHitRadius, name = 'солдат', y = 0) => ({ name, x, y, radius });
const drone = (x, y = 0) => ({ x, y });

function fire({ steps, units = [], target, pierce = false, blastRadius = 0, markGround, onFieldImpact }) {
  const hits = [];
  const blasts = [];
  const soldiers = units.map((unit) => {
    const { name, x, y, radius, Unit = EnemyUnit } = unit;
    return Object.assign(Object.create(Unit.prototype), unit, {
      // hitCenter() и точка урона осколками на 42 пикселя выше ног.
      name, x, y: Unit === EnemyUnit ? y + 42 : y, displayHeight: unit.displayHeight ?? 100, hitRadius: radius, active: true, outOfCombat: false,
      // Цель переживает удар, чтобы повторный урон был виден в журнале.
      hit() { hits.push(name); return false; },
    });
  });
  const drones = target ? [Object.assign(Object.create(StrikeDrone.prototype), target, {
    active: true,
    destroy() { this.active = false; hits.push('дрон'); },
  })] : [];
  const shell = Object.assign(new Physics.Arcade.Image(null, 100, 0), {
    destroy() { this.active = false; },
  });
  const flight = { pierceLeft: pierce ? 1 : 0, passed: [], piercedAny: false, crit: false };
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    shells: { getChildren: () => [shell] },
    shellFlights: new Map([[shell, flight]]),
    enemies: { getChildren: () => soldiers },
    enemyShots: { getChildren: () => drones },
    callbacks: { markGround, onFieldImpact },
    effects: { impacts: { play() {} } },
    shellDamage: () => 1,
    shellKnockback: () => 0,
    blastRadius: () => blastRadius,
    playBlast: (x, y) => blasts.push([x, y]),
    hurt(unit, damage, wire, blastAt, strike = 'other', crit = false) {
      if (unit.outOfCombat || !unit.takes(strike)) {
        return;
      }
      if (unit.hit(damage, wire, crit)) {
        unit.kill?.(blastAt);
        this.callbacks.onKill?.(unit.coinReward, unit.scoreReward);
      }
    },
  });
  combat.cassette = combat.createCassette();
  for (const to of steps) {
    const { x, y, body } = shell;
    const end = typeof to === 'number' ? { x: to, y: 0 } : to;
    // До postUpdate спрайт ещё в начале шага. Тело отсчитывает путь от левого верхнего угла.
    body.prevFrame = { x: x - 27, y: y - 11 };
    body.position = { x: end.x - 27, y: end.y - 11 };
    combat.tick(16, false, false);
    assert.deepEqual(body.prevFrame, { x: x - 27, y: y - 11 });
    if (!shell.active) break;
    // Спрайт выжившего снаряда сдвигает только Arcade.
    assert.deepEqual([shell.x, shell.y], [x, y]);
    shell.x += body.position.x - body.prevFrame.x;
    shell.y += body.position.y - body.prevFrame.y;
  }
  assert.equal(combat.shellFlights.has(shell), shell.active);
  return {
    hits, blasts, active: shell.active, pierce: flight.pierceLeft > 0,
    passed: flight.passed.at(-1)?.name,
  };
}

const miss = { hits: [], blasts: [], active: true, pierce: false, passed: undefined };
const burst = (x, ...hits) => ({ ...miss, active: false, hits, blasts: [[x, 0]] });
const passed = { ...miss, hits: ['солдат'], passed: 'солдат' };
const onSoldier = burst(100, 'солдат');
const narrow = soldier(170, 20);

test('след остаётся только в точке наземного разрыва', t => {
  t.mock.method(StrikeDrone, 'burstAt', () => {});
  const marks = [];
  const impacts = [];
  const shoot = input => fire({ steps: [240], markGround: (...args) => marks.push(args),
    onFieldImpact: hit => impacts.push(hit), ...input });
  shoot({ steps: [2000] });
  shoot({ units: [narrow], pierce: true });
  shoot({ target: drone(170) });
  for (const Unit of [Helicopter, DroneCarrier]) {
    const placed = Unit.placed;
    const result = shoot({
      units: [{
        ...narrow, Unit,
        originX: placed.originX, originY: placed.originY,
        scaleX: placed.scale, scaleY: placed.scale,
      }],
    });
    assert.equal(result.blasts.length, 1);
  }
  assert.deepEqual(marks, []);
  shoot({ units: [narrow], target: drone(140), pierce: true });
  assert.deepEqual(marks, [['shell', 150, 0, 0]]);
  assert.deepEqual(impacts, [{ kind: 'blast', x: 150, y: 0, radius: 0 }]);
});

function check(title, input, expected) {
  test(title, t => {
    t.mock.method(StrikeDrone, 'burstAt', () => {});
    assert.deepEqual(fire(input), expected);
  });
}

for (const steps of [[240], [140, 160, 180, 240], [150, 160, 192, 240]]) {
  const path = [100, ...steps].join(' → ');
  check(`взрыв на входе в круг солдата, путь ${path}`, {
    units: [narrow], steps,
  }, burst(150, 'солдат'));

  check(`солдат закрывает дрона, путь ${path}`, {
    units: [narrow], target: drone(210), steps,
  }, burst(150, 'солдат'));

  check(`прошивание солдата и взрыв на дроне, путь ${path}`, {
    units: [narrow], target: drone(210), pierce: true, steps,
  }, { ...burst(210, 'солдат', 'дрон'), passed: 'солдат' });

  check(`прошивание дрона и взрыв на солдате, путь ${path}`, {
    units: [narrow], target: drone(140), pierce: true, steps,
  }, burst(150, 'дрон', 'солдат'));
}

const both = { units: [soldier(125)], target: drone(110), steps: [130] };
check('в начале шага снаряд внутри двух кругов, первым в списке стоит солдат', both, onSoldier);
check('при одновременном входе прошивка достаётся солдату, разрыв — дрону', {
  ...both, pierce: true,
}, { ...burst(110, 'солдат', 'дрон'), passed: 'солдат' });

check('солдат перед дроном получает первый удар', {
  units: [soldier(110)], target: drone(125), steps: [130],
}, onSoldier);

check('при двух входах на старте сохраняется порядок группы, даже если второй центр ближе', {
  units: [soldier(125, 30, 'дальний'), soldier(110, 15)], steps: [120],
}, burst(100, 'дальний'));

check('больший круг с дальним центром задет раньше ближнего', {
  units: [soldier(155, 5), soldier(170, 30, 'дальний')], steps: [240],
}, burst(140, 'дальний'));

check('большой радиус солдата меняет порядок входа при тех же центрах', {
  units: [soldier(130, 40)], target: drone(120), steps: [135],
}, onSoldier);

check('при меньшем радиусе солдата первым задет дрон', {
  units: [soldier(130, 20)], target: drone(120), steps: [135],
}, burst(120, 'дрон'));

check('на кадре выстрела точка у дула уже на краю круга солдата', {
  units: [soldier(120, 20)], steps: [100],
}, onSoldier);

check('касание края дрона в середине отрезка взрывает снаряд на дроне', {
  target: drone(170, StrikeDrone.reach), steps: [240],
}, { ...burst(170, 'дрон'), blasts: [[170, StrikeDrone.reach]] });

check('на пиксель дальше края дрона снаряд проходит мимо', {
  target: drone(170, StrikeDrone.reach + 1), steps: [240],
}, miss);

check('повторный контакт с прошитым солдатом не взрывает снаряд и не повторяет урон', {
  units: [soldier(110)], pierce: true, steps: [105, 110],
}, passed);

check('взрыв на следующей цели не задевает прошитого солдата осколками', {
  units: [soldier(110), soldier(130, 20, 'второй')], pierce: true, blastRadius: 50, steps: [110, 120],
}, { ...burst(110, 'солдат', 'второй'), passed: 'солдат' });

check('стартовый радиус 10 не достаёт соседа сбоку в толпе', {
  units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
  blastRadius: 10,
  steps: [240],
}, burst(154, 'передний'));

check('радиус 11 в толпе достаёт край круга соседа сбоку', {
  units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
  blastRadius: 11,
  steps: [240],
}, burst(154, 'передний', 'сбоку'));

check('радиус 50 в толпе достаёт край круга соседа сзади', {
  units: [soldier(200, 46, 'передний'), soldier(236, 46, 'сзади')],
  blastRadius: 50,
  steps: [240],
}, { ...burst(154, 'передний', 'сзади'), blasts: [[154, 0]] });

check('радиус 50 в толпе достаёт край круга соседа сбоку', {
  units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
  blastRadius: 50,
  steps: [240],
}, burst(154, 'передний', 'сбоку'));

check('на зазоре толпы радиус 36 достаёт край круга соседа сзади', {
  units: [soldier(200, 46, 'передний'), soldier(236, 46, 'сзади')],
  blastRadius: 36,
  steps: [240],
}, burst(154, 'передний', 'сзади'));

check('на зазоре толпы радиус 35 не достаёт край круга соседа сзади', {
  units: [soldier(200, 46, 'передний'), soldier(236, 46, 'сзади')],
  blastRadius: 35,
  steps: [240],
}, burst(154, 'передний'));

check('радиус 50 не достаёт солдата на редком зазоре', {
  units: [soldier(200, 46, 'передний'), soldier(400, 46, 'далеко')],
  blastRadius: 50,
  steps: [240],
}, burst(154, 'передний'));

check('при наклонном полёте осколки расходятся от точки входа в координатах спрайта', {
  units: [soldier(130, 10, 'первый', 40), soldier(121, 1, 'рядом', 34)],
  steps: [{ x: 160, y: 80 }], blastRadius: 4,
}, { ...burst(124, 'первый', 'рядом'), blasts: [[124, 32]] });

function hullBoss(Unit, name, x, y) {
  const fit = Unit.hullFit ?? Unit.placed;
  const scale = Unit.scale ?? Unit.placed?.scale ?? fit.scale;
  return {
    name, x, y, radius: 20, Unit,
    originX: fit.originX, originY: fit.originY,
    scaleX: scale, scaleY: scale,
  };
}

// Разрыв у края корпуса. Круг по ширине здесь не нужен: осколки достают ближайшую часть фигуры.
test('осколки у края корпуса БТР задевают фигуру', t => {
  t.mock.method(StrikeDrone, 'burstAt', () => {});
  // Корпус правее разрыва: прямого входа нет, нос ещё в радиусе 40.
  const btr = hullBoss(Btr, 'бтр', 298.4, 6.6);
  const live = Object.assign(Object.create(Btr.prototype), btr);
  const parts = live.hitRects();
  const covers = parts.some((rect) => 100 >= rect.left && 100 <= rect.right && 0 >= rect.top && 0 <= rect.bottom);
  assert.equal(covers, false);
  const result = fire({
    units: [soldier(100, 20), btr],
    steps: [100],
    blastRadius: 40,
  });
  assert.deepEqual(result.hits, ['солдат', 'бтр']);
  assert.deepEqual(result.blasts, [[100, 0]]);
});

test('снаряд над крышей БТР проходит мимо прямоугольника корпуса', t => {
  t.mock.method(StrikeDrone, 'burstAt', () => {});
  const btr = hullBoss(Btr, 'бтр', 200, 80);
  const rect = Object.assign(Object.create(Btr.prototype), btr).hitRect();
  assert.ok(rect.top > 20);
  const result = fire({ units: [btr], steps: [280] });
  assert.deepEqual(result, miss);
});

test('снаряд в корпус БТР взрывается на ближней грани фигуры', t => {
  t.mock.method(StrikeDrone, 'burstAt', () => {});
  const btr = hullBoss(Btr, 'бтр', 323.4, 42.5);
  const live = Object.assign(Object.create(Btr.prototype), btr);
  const rect = live.hitRect();
  assert.ok(rect.left > 100 && rect.left < 280);
  assert.ok(Math.abs(rect.top) < 1e-6);
  const result = fire({ units: [btr], steps: [280] });
  assert.equal(result.hits[0], 'бтр');
  const parts = live.hitRects();
  const face = Math.min(...parts
    .filter((part) => part.top <= 0 && part.bottom >= 0)
    .map((part) => part.left));
  assert.ok(Math.abs(result.blasts[0][0] - face) < 1e-6);
  assert.equal(result.blasts[0][1], 0);
});

for (const [Unit, name, y] of [
  [PickupTruck, 'пикапа', 120],
  [RocketBuggy, 'багги', 100],
  [Helicopter, 'вертолёта', 90],
]) {
  test(`снаряд над крышей ${name} проходит мимо прямоугольника корпуса`, t => {
    t.mock.method(StrikeDrone, 'burstAt', () => {});
    const unit = hullBoss(Unit, name, 200, y);
    const rect = Object.assign(Object.create(Unit.prototype), unit).hitRect();
    assert.ok(rect.top > 0);
    const result = fire({ units: [unit], steps: [280] });
    assert.deepEqual(result, miss);
  });
}

for (const [Unit, name, x, y] of [
  [PickupTruck, 'пикап', 288.9, 40],
  [RocketBuggy, 'багги', 244, 30],
  [Helicopter, 'вертолёт', 276, 10],
]) {
  test(`снаряд в корпус ${name} взрывается на ближней грани фигуры`, t => {
    t.mock.method(StrikeDrone, 'burstAt', () => {});
    const unit = hullBoss(Unit, name, x, y);
    const live = Object.assign(Object.create(Unit.prototype), unit);
    const rect = live.hitRect();
    assert.ok(rect.left > 100 && rect.left < 280);
    assert.ok(rect.top <= 0 && rect.bottom >= 0);
    const result = fire({ units: [unit], steps: [280] });
    assert.equal(result.hits[0], name);
    const parts = typeof live.hitRects === 'function' ? live.hitRects() : [rect];
    const face = Math.min(...parts
      .filter((part) => part.top <= 0 && part.bottom >= 0)
      .map((part) => part.left));
    assert.ok(Math.abs(result.blasts[0][0] - face) < 1e-6);
    assert.equal(result.blasts[0][1], 0);
  });
}

check('попадание на последнем шаге происходит до уборки снаряда за краем', {
  units: [narrow], steps: [1400],
}, burst(150, 'солдат'));

check('за краем поля снаряд исчезает без взрыва в том же кадре', {
  steps: [1400],
}, { ...miss, active: false });

test('на наклонном отрезке первым задет дальний центр с большим радиусом', () => {
  const step = { x0: 12, y0: 16, x1: 0, y1: 0 };
  const circles = [
    { target: 'малый', x: 6, y: 8, radius: 1 },
    { target: 'большой', x: 3, y: 4, radius: 8 },
    { target: 'за концом', x: -3, y: -4, radius: 4 },
    { target: 'позади', x: 15, y: 20, radius: 4 },
  ];
  assert.deepEqual(resolveShellHits(step, circles), [
    { target: 'большой', along: 7 / 20 },
    { target: 'малый', along: 9 / 20 },
  ]);
});

test('одновременные входы сохраняют порядок списка, касание в конце тоже считается', () => {
  const step = { x0: 0, y0: 0, x1: 0, y1: 10 };
  const circles = Object.freeze([
    { target: 'касание', x: 2, y: 10, radius: 2 },
    { target: 'сбоку', x: 3, y: 9, radius: 5 },
    { target: 'на оси', x: 0, y: 6, radius: 1 },
  ]);
  assert.deepEqual(resolveShellHits(step, circles), [
    { target: 'сбоку', along: 0.5 },
    { target: 'на оси', along: 0.5 },
    { target: 'касание', along: 1 },
  ]);
});

test('нулевой шаг задевает только круги, содержащие точку выстрела', () => {
  const step = { x0: 2, y0: 3, x1: 2, y1: 3 };
  assert.deepEqual(resolveShellHits(step, [
    { target: 'край', x: 5, y: 7, radius: 5 },
    { target: 'центр', x: 2, y: 3, radius: 1 },
    { target: 'мимо', x: 5, y: 7, radius: 4 },
  ]), [
    { target: 'край', along: 0 },
    { target: 'центр', along: 0 },
  ]);
});

test('снаряд впервые входит в прямоугольник и касается его грани', () => {
  const box = { target: 'бтр', left: 10, top: 4, right: 30, bottom: 16 };
  assert.deepEqual(resolveShellHits({ x0: 0, y0: 10, x1: 40, y1: 10 }, [box]), [
    { target: 'бтр', along: 0.25 },
  ]);
  assert.deepEqual(resolveShellHits({ x0: 0, y0: 4, x1: 40, y1: 4 }, [box]), [
    { target: 'бтр', along: 0.25 },
  ]);
  assert.deepEqual(resolveShellHits({ x0: 0, y0: 3, x1: 40, y1: 3 }, [box]), []);
  assert.deepEqual(resolveShellHits({ x0: 20, y0: 10, x1: 20, y1: 10 }, [box]), [
    { target: 'бтр', along: 0 },
  ]);
});

test('выход снаряда из круга и прямоугольника лежит на дальней грани фигуры', () => {
  const circle = shellExit(
    { x0: 50, y0: 0, x1: 200, y1: 0 },
    { target: 'круг', x: 110, y: 0, radius: 46 },
    0,
  );
  assert.ok(circle);
  assert.ok(Math.abs(circle.x - 156) < 1e-6);
  assert.ok(Math.abs(circle.y) < 1e-6);

  const inside = shellExit(
    { x0: 100, y0: 0, x1: 200, y1: 0 },
    { target: 'круг', x: 110, y: 0, radius: 46 },
    0,
  );
  assert.ok(inside);
  assert.ok(Math.abs(inside.x - 156) < 1e-6);

  const rect = shellExit(
    { x0: 50, y0: 0, x1: 250, y1: 0 },
    { target: 'корпус', left: 100, top: -20, right: 180, bottom: 20 },
    0,
  );
  assert.ok(rect);
  assert.ok(Math.abs(rect.x - 180) < 1e-6);
  assert.ok(Math.abs(rect.y) < 1e-6);

  const compound = {
    target: 'штурмовик',
    rects: [
      { left: 140, top: -30, right: 180, bottom: -10 },
      { left: 100, top: -10, right: 180, bottom: 10 },
      { left: 130, top: 10, right: 180, bottom: 30 },
    ],
  };
  assert.deepEqual(resolveShellHits({ x0: 50, y0: 0, x1: 250, y1: 0 }, [compound]), [
    { target: 'штурмовик', along: 0.25 },
  ]);
  assert.deepEqual(resolveShellHits({ x0: 50, y0: -20, x1: 250, y1: -20 }, [compound]), [
    { target: 'штурмовик', along: 0.45 },
  ]);
  assert.deepEqual(resolveShellHits({ x0: 50, y0: -40, x1: 250, y1: -40 }, [compound]), []);
  const compoundExit = shellExit(
    { x0: 50, y0: 0, x1: 250, y1: 0 },
    compound,
    0,
  );
  assert.ok(compoundExit);
  assert.ok(Math.abs(compoundExit.x - 180) < 1e-6);
  assert.ok(Math.abs(compoundExit.y) < 1e-6);
});

for (const [Unit, name, fit, scale, frame] of [
  [DroneCarrier, 'дрономатка', DroneCarrier.placed, DroneCarrier.placed.scale, DroneCarrier.frame],
]) {
  test(`прямоугольник попадания ${name} совпадает с корпусом`, () => {
    const unit = Object.assign(Object.create(Unit.prototype), {
      x: 400, y: 300,
      originX: fit.originX, originY: fit.originY,
      scaleX: scale, scaleY: scale,
    });
    const rect = unit.hitRect();
    const left = unit.x + (fit.bodyX - fit.originX * frame.w) * scale;
    const top = unit.y + (fit.bodyY - fit.originY * frame.h) * scale;
    assert.ok(Math.abs(rect.left - left) < 1e-6);
    assert.ok(Math.abs(rect.top - top) < 1e-6);
    assert.ok(Math.abs(rect.right - (left + fit.bodyW * scale)) < 1e-6);
    assert.ok(Math.abs(rect.bottom - (top + fit.bodyH * scale)) < 1e-6);
    const center = unit.hitCenter();
    assert.ok(Math.abs(center.x - (rect.left + rect.right) / 2) < 1e-6);
    assert.ok(Math.abs(center.y - (rect.top + rect.bottom) / 2) < 1e-6);
  });
}

test('фигура вертолёта закрывает винты, пулемёт и салазки', () => {
  const placed = Helicopter.placed;
  const unit = Object.assign(Object.create(Helicopter.prototype), {
    x: 400, y: 300,
    originX: placed.originX, originY: placed.originY,
    scaleX: 1, scaleY: 1,
    aim: 0,
  });
  const parts = unit.hitRects();
  const at = (fx, fy) => ({
    x: unit.x + (fx - placed.originX * Helicopter.frame.w),
    y: unit.y + (fy - placed.originY * Helicopter.frame.h),
  });
  const covers = (point) => parts.some((rect) => (
    point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
  ));
  // Верх несущего винта, край хвоста, дуло влево и низ салазок.
  for (const [fx, fy] of [[96, 2], [191, 20], [70, 93]]) {
    assert.equal(covers(at(fx, fy)), true);
  }
  const muzzle = Helicopter.gunHitRects(unit.x, unit.y, 1, 0)[0];
  assert.equal(covers({ x: (muzzle.left + muzzle.right) / 2, y: (muzzle.top + muzzle.bottom) / 2 }), true);
});

test('фигура тяжёлого танка закрывает башенку, гусеницу и ствол', () => {
  const placed = HeavyTank.placed;
  const unit = Object.assign(Object.create(HeavyTank.prototype), {
    x: 400, y: 300,
    originX: placed.originX, originY: placed.originY,
    scaleX: placed.scale, scaleY: placed.scale,
    aim: 0, recoil: { x: 0 },
  });
  const parts = unit.hitRects();
  const at = (fx, fy) => ({
    x: unit.x + (fx - placed.originX * HeavyTank.frame.w) * placed.scale,
    y: unit.y + (fy - placed.originY * HeavyTank.frame.h) * placed.scale,
  });
  const covers = (point) => parts.some((rect) => (
    point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
  ));
  for (const [fx, fy] of [[146, 21], [140, 80], [140, 104]]) {
    assert.equal(covers(at(fx, fy)), true);
  }
  assert.equal(covers(at(70, 32)), false);
  const muzzle = HeavyTank.gunHitRects(unit.x, unit.y, placed.scale, 0)[0];
  assert.equal(covers({ x: (muzzle.left + muzzle.right) / 2, y: (muzzle.top + muzzle.bottom) / 2 }), true);
});

test('фигура БТР закрывает башенку, корпус и колесо', () => {
  const fit = Btr.hullFit;
  const unit = Object.assign(Object.create(Btr.prototype), {
    x: 400, y: 300,
    originX: fit.originX, originY: fit.originY,
    scaleX: Btr.scale, scaleY: Btr.scale,
    aim: 0, recoil: { x: 0 },
  });
  const parts = unit.hitRects();
  const at = (fx, fy) => ({
    x: unit.x + (fx - fit.originX * Btr.frame.w) * Btr.scale,
    y: unit.y + (fy - fit.originY * Btr.frame.h) * Btr.scale,
  });
  const covers = (point) => parts.some((rect) => (
    point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
  ));
  for (const [fx, fy] of [[120, 38], [140, 70], [83, 93]]) {
    assert.equal(covers(at(fx, fy)), true);
  }
  assert.equal(covers(at(50, 40)), false);
  assert.equal(covers(at(99, 93)), false);
  const muzzle = Btr.gunHitRects(unit.x, unit.y, Btr.scale, 0)[0];
  assert.equal(covers({ x: (muzzle.left + muzzle.right) / 2, y: (muzzle.top + muzzle.bottom) / 2 }), true);
});

test('фигура САУ закрывает ступени ствола, рубку, скос корпуса и гусеницу', () => {
  const placed = Howitzer.placed;
  const unit = Object.assign(Object.create(Howitzer.prototype), {
    x: 400, y: 300,
    originX: placed.originX, originY: placed.originY,
    scaleX: placed.scale, scaleY: placed.scale,
  });
  const parts = unit.hitRects();
  const at = (fx, fy) => ({
    x: unit.x + (fx - placed.originX * Howitzer.frame.w) * placed.scale,
    y: unit.y + (fy - placed.originY * Howitzer.frame.h) * placed.scale,
  });
  const covers = (point) => parts.some((rect) => (
    point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
  ));
  for (const [fx, fy] of [[52, 14], [80, 32], [160, 68], [140, 88], [140, 104]]) {
    assert.equal(covers(at(fx, fy)), true);
  }
  assert.equal(covers(at(70, 40)), false);
  assert.equal(covers(at(100, 50)), false);
  assert.equal(covers(at(80, 62)), false);
});
