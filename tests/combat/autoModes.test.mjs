// Автонаведение и автострельба ждут врага в кадре и не берут того, кто ещё за краем.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { GAME, GameSceneFactory, WavePurchases, abilityCombat, combatBonuses, soldier, Howitzer } =
  await load('./tests/gameFixture.mjs');

function battle() {
  const [, , , game] = GameSceneFactory.scenes();
  const purchases = new WavePurchases();
  const bonuses = combatBonuses(game.profile.campaign.progressSave.load());
  const fixture = abilityCombat(game.profile, purchases, bonuses);
  fixture.units.length = 0;
  fixture.combat.tank = { x: 80, y: 360 };
  return fixture;
}

function shotsOf(combat) {
  let shots = 0;
  combat.shoot = () => shots++;
  return {
    fire(autoFire, leftButtonDown = false) {
      combat.handleFireInput({ leftButtonDown: () => leftButtonDown }, autoFire);
      return shots;
    },
  };
}

test('автонаведение не берёт врага, который ещё не вошёл в кадр', () => {
  const { combat, units } = battle();
  const waiting = soldier(0);
  waiting.x = GAME.width + 40;
  units.push(waiting);
  assert.equal(combat.aimPoint(), null);

  waiting.x = GAME.width - 20;
  assert.deepEqual(combat.aimPoint(), waiting.hitCenter());
});

function howitzerAt(x, y) {
  const fit = Howitzer.placed;
  return Object.assign(Object.create(Howitzer.prototype), {
    x,
    y,
    hp: Howitzer.baseHp,
    active: true,
    outOfCombat: false,
    scaleX: fit.scale,
    scaleY: fit.scale,
    originX: fit.originX,
    originY: fit.originY,
    displayWidth: Howitzer.frame.w * fit.scale,
    displayHeight: Howitzer.frame.h * fit.scale,
  });
}

test('автонаведение не ведёт ствол к САУ, пока её фигура ещё за краем', () => {
  const { combat, units } = battle();
  const fit = Howitzer.placed;
  // Картинка уже задевает край, ствол и корпус ещё справа от поля.
  const x = GAME.width - 8 + Howitzer.frame.w * fit.originX * fit.scale;
  const waiting = howitzerAt(x, Howitzer.laneFloor);
  units.push(waiting);
  assert.ok(waiting.hitRect().left > GAME.width);
  assert.equal(combat.aimPoint(), null);

  waiting.x -= waiting.hitRect().left - GAME.width + 1;
  assert.ok(waiting.hitRect().left < GAME.width);
  assert.deepEqual(combat.aimPoint(), waiting.hitCenter());
});

test('автонаведение держит вошедшего врага и не переходит на ближнего новичка', () => {
  const { combat, units } = battle();
  const first = soldier(0);
  first.x = 700;
  const closer = soldier(1);
  closer.x = 400;
  units.push(first);
  assert.deepEqual(combat.aimPoint(), first.hitCenter());

  units.push(closer);
  assert.deepEqual(combat.aimPoint(), first.hitCenter());

  first.outOfCombat = true;
  assert.deepEqual(combat.aimPoint(), closer.hitCenter());
});

test('автострельба ждёт врага в кадре, левая кнопка стреляет и по пустому полю', () => {
  const { combat, units } = battle();
  const shots = shotsOf(combat);
  const waiting = soldier(0);
  waiting.x = GAME.width + 40;
  units.push(waiting);

  assert.equal(shots.fire(true), 0);
  assert.equal(shots.fire(false, true), 1);

  waiting.x = 500;
  assert.equal(shots.fire(true), 2);
});
