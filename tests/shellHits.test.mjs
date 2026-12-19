// Сравниваем оба обработчика попаданий с порядком входа в круги на тех же траекториях.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { CombatSystem, Infantry, Physics, StrikeDrone } = await load('./tests/gameFixture.mjs');
const { resolveShellHits } = await load('./src/systems/combat/resolveShellHits.ts');

// Полёт начинается в (100, 0). Контакты тел и их порядок задаём на входе
// в обработчик Arcade. Сам мир Phaser в этих проверках не запускается.
const startX = 100;
const step = (to, ...contacts) => ({ to, contacts });
const soldier = (x, radius = Infantry.shellHitRadius, name = 'солдат') => ({ name, x, radius });
const drone = (x, y = 0) => ({ x, y });

function fire({ steps, units = [], target, pierce = false, blastRadius = 0 }, mode) {
  const hits = [];
  const blasts = [];
  const soldiers = units.map(({ name, x, radius }) => Object.assign(Object.create(Infantry.prototype), {
    // При такой высоте hitCenter() и точка урона осколками лежат на линии полёта.
    name, x, y: 42, displayHeight: 100, hitRadius: radius, active: true, reachedWall: false,
    // Цель переживает удар, чтобы повторный урон был виден в журнале.
    hit() { hits.push(name); return false; },
  }));
  const drones = target ? [Object.assign(Object.create(StrikeDrone.prototype), target, {
    active: true,
    destroy() { this.active = false; hits.push('дрон'); },
  })] : [];
  const shell = Object.assign(new Physics.Arcade.Image(null, startX, 0), {
    setPosition(x, y) { Object.assign(this, { x, y }); },
    destroy() { this.active = false; },
  });
  const flight = { pierce, passed: null };
  let overlap;
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
    scene: { physics: { add: {
      overlap(shells, infantry, callback) {
        assert.equal(shells, combat.shells);
        assert.equal(infantry, combat.infantry);
        overlap = callback;
      },
    } } },
    shells: { getChildren: () => [shell] },
    shellFlights: new Map([[shell, flight]]),
    infantry: { getChildren: () => soldiers },
    enemyShots: { getChildren: () => drones },
    effects: { impacts: { play() {} } },
    shellDamage: () => 1,
    shellKnockback: () => 0,
    blastRadius: () => blastRadius,
    playBlast: (x, y) => blasts.push([x, y]),
  });
  if (mode !== 'resolve') combat.setupOverlap();
  for (const { to, contacts } of steps) {
    // До postUpdate спрайт ещё в начале шага, тело уже прошло весь отрезок.
    shell.body.prevFrame = { x: shell.x, y: shell.y };
    shell.body.position = { x: to, y: 0 };
    if (mode !== 'resolve') {
      for (const name of contacts) {
        const unit = soldiers.find(unit => unit.name === name);
        assert.ok(unit, name);
        overlap(shell, unit);
      }
    }
    if (mode !== 'overlap') combat.resolveShellHits();
    if (!shell.active) break;
    shell.setPosition(to, 0);
  }
  assert.equal(shell.active, blasts.length === 0);
  assert.equal(combat.shellFlights.has(shell), shell.active);
  return { hits, blasts, pierce: flight.pierce, passed: flight.passed?.name };
}

// Для сравнения берём только прямые цели до разрыва. Урон и взрывы не вызываем.
function trace({ steps, units = [], target: drone, pierce = false }) {
  const circles = units.map(unit => ({ target: unit, x: unit.x, y: 0, radius: unit.radius }));
  if (drone) circles.push({ target: { name: 'дрон' }, ...drone, radius: StrikeDrone.reach });
  const hits = [];
  let passed;
  let x0 = startX;
  for (const { to } of steps) {
    const candidates = resolveShellHits({ x0, y0: 0, x1: to, y1: 0 }, circles);
    for (const { target } of candidates) {
      if (target === passed) continue;
      hits.push(target.name);
      if (!pierce || passed) return hits;
      passed = target;
    }
    x0 = to;
  }
  return hits;
}

const miss = { hits: [], blasts: [], pierce: false, passed: undefined };
const burst = (x, ...hits) => ({ ...miss, hits, blasts: [[x, 0]] });
const passed = { ...miss, hits: ['солдат'], passed: 'солдат' };
const onSoldier = burst(100, 'солдат');
const onDrone = burst(110, 'дрон');

// Каждый путь получает свежие объекты. В совместном проходе фазы делят один снаряд.
function compare(title, input, { overlap, resolve, combined, geometry = combined.hits }) {
  test(title, t => {
    t.mock.method(StrikeDrone, 'burstAt', () => {});
    assert.deepEqual(fire(input, 'overlap'), overlap, 'только setupOverlap');
    assert.deepEqual(fire(input, 'resolve'), resolve, 'только resolveShellHits');
    assert.deepEqual(fire(input, 'combined'), combined, 'setupOverlap перед resolveShellHits');
    assert.deepEqual(trace(input), geometry, 'порядок первого входа в круги');
  });
}

const narrow = soldier(170, 20);
compare('короткие шаги попадают в солдата на пути от 100 до 240', {
  units: [narrow], steps: [step(140), step(160, 'солдат'), step(180, 'солдат'), step(240)],
}, {
  overlap: burst(160, 'солдат'), resolve: burst(160, 'солдат'), combined: burst(160, 'солдат'),
});

compare('один длинный шаг по тому же пути пропускает солдата', {
  units: [narrow], steps: [step(240)],
}, { overlap: miss, resolve: miss, combined: miss, geometry: ['солдат'] });

compare('длинный шаг пересекает солдата и сбивает дрона за ним', {
  units: [narrow], target: drone(210), steps: [step(240)],
}, { overlap: miss, resolve: burst(210, 'дрон'), combined: burst(210, 'дрон'), geometry: ['солдат'] });

// Здесь снаряд уже внутри двух кругов. При равном времени входа решает
// порядок списка в trace — сначала солдаты, следом дрон.
const droneFirst = { units: [soldier(125)], target: drone(110), steps: [step(130, 'солдат')] };
compare('дрон перед солдатом проигрывает раннему контакту Arcade', droneFirst, {
  overlap: onSoldier, resolve: onDrone, combined: onSoldier,
});

compare('солдат перед дроном получает удар в обоих путях', {
  units: [soldier(110)], target: drone(125), steps: [step(130, 'солдат')],
}, { overlap: onSoldier, resolve: onSoldier, combined: onSoldier });

compare('без дрона первый контакт Arcade может опередить ближайшего солдата', {
  units: [soldier(125, 30, 'дальний'), soldier(110, 15)],
  steps: [step(120, 'дальний', 'солдат')],
}, { overlap: burst(100, 'дальний'), resolve: onSoldier, combined: burst(100, 'дальний') });

// В начале шага снаряд уже внутри большого круга, до круга дрона ещё 2 пикселя.
// reachAlong сравнивает проекции центров и ставит дрона первым.
compare('большой радиус солдата меняет порядок входа, но не порядок центров', {
  units: [soldier(130, 40)], target: drone(120), steps: [step(135, 'солдат')],
}, { overlap: onSoldier, resolve: burst(120, 'дрон'), combined: onSoldier });

compare('при меньшем радиусе тот же контакт тел ещё не даёт попадания по солдату', {
  units: [soldier(130, 20)], target: drone(120), steps: [step(135, 'солдат')],
}, { overlap: miss, resolve: burst(120, 'дрон'), combined: burst(120, 'дрон') });

compare('начало шага точно на краю круга солдата засчитывается', {
  units: [soldier(120, 20)], steps: [step(115, 'солдат')],
}, { overlap: onSoldier, resolve: onSoldier, combined: onSoldier });

const tangent = { ...miss, hits: ['дрон'], blasts: [[170, StrikeDrone.reach]] };
compare('касание края дрона в середине отрезка взрывает снаряд на дроне', {
  target: drone(170, StrikeDrone.reach), steps: [step(240)],
}, { overlap: miss, resolve: tangent, combined: tangent });

compare('на пиксель дальше края дрона снаряд проходит мимо', {
  target: drone(170, StrikeDrone.reach + 1), steps: [step(240)],
}, { overlap: miss, resolve: miss, combined: miss });

compare('при прошивании порядок фаз меняет и первую цель, и место взрыва', {
  ...droneFirst, pierce: true,
}, {
  overlap: passed,
  resolve: burst(100, 'дрон', 'солдат'),
  combined: { ...burst(110, 'солдат', 'дрон'), passed: 'солдат' },
});

compare('повторный контакт с прошитым солдатом не взрывает снаряд и не повторяет урон', {
  units: [soldier(110)], pierce: true, steps: [step(105, 'солдат'), step(110, 'солдат')],
}, { overlap: passed, resolve: passed, combined: passed });

const second = { ...burst(110, 'солдат', 'второй'), passed: 'солдат' };
compare('взрыв на следующей цели не задевает прошитого солдата осколками', {
  units: [soldier(110), soldier(130, 20, 'второй')], pierce: true, blastRadius: 50,
  steps: [step(110, 'солдат'), step(120, 'солдат', 'второй')],
}, { overlap: second, resolve: second, combined: second });

const flying = { ...miss, pierce: true };
const throughDrone = { ...miss, hits: ['дрон'] };
compare('за один шаг прошивающий снаряд входит в круг дрона, затем в круг солдата', {
  units: [narrow], target: drone(140), pierce: true, steps: [step(240)],
}, {
  overlap: flying, resolve: throughDrone, combined: throughDrone, geometry: ['дрон', 'солдат'],
});

compare('за один шаг прошивающий снаряд входит в круг солдата, затем в круг дрона', {
  units: [narrow], target: drone(210), pierce: true, steps: [step(240)],
}, {
  overlap: flying, resolve: throughDrone, combined: throughDrone, geometry: ['солдат', 'дрон'],
});

test('разбиение пути на границе круга и внутри него сохраняет обе цели прошивания', () => {
  const input = { units: [narrow], target: drone(210), pierce: true };
  const whole = trace({ ...input, steps: [step(240)] });
  const split = trace({ ...input, steps: [step(150), step(160), step(192), step(240)] });
  assert.deepEqual(split, whole);
});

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
