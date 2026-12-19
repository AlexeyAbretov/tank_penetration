// Сравниваем два пути попадания снаряда и их совместную работу до смены геометрии.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { CombatSystem, Infantry, Physics, StrikeDrone } = await load('./tests/gameFixture.mjs');

// Полёт начинается в (100, 0). Контакты тел и их порядок задаём на входе
// в обработчик Arcade. Сам мир Phaser в этих проверках не запускается.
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
  const shell = Object.assign(new Physics.Arcade.Image(null, 100, 0), {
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

const miss = { hits: [], blasts: [], pierce: false, passed: undefined };
const burst = (x, ...hits) => ({ ...miss, hits, blasts: [[x, 0]] });
const passed = { ...miss, hits: ['солдат'], passed: 'солдат' };
const onSoldier = burst(100, 'солдат');
const onDrone = burst(110, 'дрон');

// Каждый путь получает свежие объекты. В совместном проходе фазы делят один снаряд.
function compare(title, input, { overlap, resolve, combined }) {
  test(title, t => {
    t.mock.method(StrikeDrone, 'burstAt', () => {});
    assert.deepEqual(fire(input, 'overlap'), overlap, 'только setupOverlap');
    assert.deepEqual(fire(input, 'resolve'), resolve, 'только resolveShellHits');
    assert.deepEqual(fire(input, 'combined'), combined, 'setupOverlap перед resolveShellHits');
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
}, { overlap: miss, resolve: miss, combined: miss });

compare('длинный шаг пересекает солдата и сбивает дрона за ним', {
  units: [narrow], target: drone(210), steps: [step(240)],
}, { overlap: miss, resolve: burst(210, 'дрон'), combined: burst(210, 'дрон') });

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
