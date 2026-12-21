// Попадания снаряда в кадре боя и порядок входа в круги без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { CombatSystem, EnemyUnit, Helicopter, DroneCarrier, Physics, StrikeDrone } = await load('./tests/gameFixture.mjs');
const { resolveShellHits } = await load('./src/systems/combat/resolveShellHits.ts');

const soldier = (x, radius = EnemyUnit.shellHitRadius, name = 'солдат', y = 0) => ({ name, x, y, radius });
const drone = (x, y = 0) => ({ x, y });

function fire({ steps, units = [], target, pierce = false, blastRadius = 0, markGround, onFieldImpact }) {
  const hits = [];
  const blasts = [];
  const soldiers = units.map(({ name, x, y, radius, Unit = EnemyUnit }) => Object.assign(Object.create(Unit.prototype), {
    // hitCenter() и точка урона осколками на 42 пикселя выше ног.
    name, x, y: Unit === EnemyUnit ? y + 42 : y, displayHeight: 100, hitRadius: radius, active: true, outOfCombat: false,
    // Цель переживает удар, чтобы повторный урон был виден в журнале.
    hit() { hits.push(name); return false; },
  }));
  const drones = target ? [Object.assign(Object.create(StrikeDrone.prototype), target, {
    active: true,
    destroy() { this.active = false; hits.push('дрон'); },
  })] : [];
  const shell = Object.assign(new Physics.Arcade.Image(null, 100, 0), {
    destroy() { this.active = false; },
  });
  const flight = { pierce, passed: null };
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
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
    // Из всего кадра оставляем только снаряд танка.
    tickMachineGun() {}, tickLaser() {}, tickFlame() {}, tickSalvo() {},
    resolveMgHits() {}, cleanupMgShots() {}, resolveRicochetHits() {}, snareOnWire() {}, checkBaseReach() {},
  });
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
  return { hits, blasts, active: shell.active, pierce: flight.pierce, passed: flight.passed?.name };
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
    const result = shoot({ units: [{ ...narrow, Unit }] });
    assert.equal(result.blasts.length, 1);
  }
  assert.deepEqual(marks, []);
  shoot({ units: [narrow], target: drone(140), pierce: true });
  assert.deepEqual(marks, [['shell', 150, 0]]);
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

check('при наклонном полёте осколки расходятся от точки входа в координатах спрайта', {
  units: [soldier(130, 10, 'первый', 40), soldier(121, 1, 'рядом', 34)],
  steps: [{ x: 160, y: 80 }], blastRadius: 4,
}, { ...burst(124, 'первый', 'рядом'), blasts: [[124, 32]] });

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
