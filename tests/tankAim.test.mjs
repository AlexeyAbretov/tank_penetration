// Проекция башни и линия выстрела без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { Tank } = await load('./src/entities/tank/Tank.ts');

function makeTank() {
  return Object.assign(Object.create(Tank.prototype), {
    x: 0, y: 0, engineMs: 0,
    aim: {
      rotation: 0, length: 2,
      setRotation(angle) { this.rotation = angle; },
      moveTo(part, index) { part.layer = index; },
      add() { this.length++; },
    },
    armor: { rotation: 0, scaleX: 1, scaleY: 1 },
    turret: { rotation: 0, scaleX: 1 },
    gun: { x: 46, y: -7, scaleX: 1 },
    mounts: [], recoil: { offset: 0 },
  });
}

// Точка картинки после преобразований вложенных контейнеров Phaser.
function armorPoint(tank, x, y) {
  for (const part of [tank.turret, tank.armor, tank.aim]) {
    x *= part.scaleX ?? 1;
    y *= part.scaleY ?? 1;
    const c = Math.cos(part.rotation);
    const s = Math.sin(part.rotation);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return { x, y };
}

test('Лоб и корма меняют направление при повороте, вертикальные грани остаются прямыми', () => {
  const tank = makeTank();
  for (const dy of [-480, -43, 43, 480]) {
    tank.aimAt(500, 7 + dy);
    const front = armorPoint(tank, 46, -7);
    const rear = armorPoint(tank, -46, -7);
    assert.ok((front.y + 7) * Math.sign(dy) > 1);
    assert.ok((rear.y + 7) * Math.sign(dy) < -1);
    assert.ok(Math.abs(armorPoint(tank, 46, -20).x - front.x) < 1e-8);
    const root = Tank.mounted(tank.aimAngle, tank.gun.x, tank.gun.y);
    assert.ok(Math.abs(root.y - 14 - front.y) < 1e-8);
  }
});

test('Дуло лежит на линии прицела в обе стороны', () => {
  const tank = makeTank();
  for (const y of [-400, 400]) {
    tank.aimAt(500, y);
    const shot = tank.getMuzzle();
    assert.ok(armorPoint(tank, 1, 0).x < 1 && tank.gun.scaleX < 1);
    assert.equal(tank.gun.layer, y < 0 ? 0 : 1);
    assert.ok(Math.abs(shot.y + (500 - shot.x) * Math.tan(shot.angle) - y) < 1e-8);
  }
  tank.aimAt(500, 7);
  assert.equal(armorPoint(tank, 1, 0).x, 1);
  assert.equal(tank.gun.scaleX, 1);
  assert.ok(Math.abs(tank.getMuzzle().x - 93) < 1e-9);
});

test('На малых углах башня и оба крепления начинают поворот вместе', () => {
  const tank = makeTank();
  tank.aimAt(10, -500);
  const mg = { x: 26, y: -36 };
  tank.attachToTurret(mg, { x: -1.5, y: -41.5, w: 72, h: 25 });
  for (const y of [-36, 50, -5, 19, 7, -500, 500]) {
    tank.aimAt(500, y);
    const scale = armorPoint(tank, 1, 0).x;
    if (y !== 7) assert.ok(99 * (1 - scale) > 1);
    const foot = Tank.mounted(tank.aimAngle, mg.x, mg.y + 19.5);
    const root = Tank.mounted(tank.aimAngle, tank.gun.x, tank.gun.y);
    assert.ok(Math.abs(root.x - (-7 + 46 * scale)) < 1e-8);
    assert.ok(Math.abs(foot.x - (-7 + 26 * scale)) < 1e-8);
    assert.ok(Math.abs(tank.turretHitBoxes[0].y - (mg.y - 5.5)) < 1e-8);
  }
});

test('Крайние углы сохраняют контакт с башней, отдача сдвигает дуло и зону попадания', () => {
  const tank = makeTank();
  tank.aimAt(10, -500);
  const mg = { x: 26, y: -36 };
  tank.attachToTurret(mg, { x: -1.5, y: -41.5, w: 72, h: 25 });
  for (const y of [-500, 500]) {
    tank.aimAt(10, y);
    const angle = tank.aimAngle;
    assert.equal(angle, Math.sign(y) * 0.85);
    const foot = Tank.mounted(angle, mg.x, mg.y + 19.5);
    const root = Tank.mounted(angle, tank.gun.x, tank.gun.y);
    assert.ok(Tank.inBox(foot.x, tank.turretLocalY(foot.x, foot.y), tank.turretBox));
    assert.ok(Tank.inBox(root.x, tank.turretLocalY(root.x, root.y), tank.turretBox));
    assert.ok(tank.containsPoint(foot.x, foot.y));
    const tip = tank.getMuzzle();
    assert.ok(tank.containsPoint(tip.x, tip.y));
    tank.recoil.offset = 8;
    tank.placeGun();
    const back = tank.getMuzzle();
    assert.ok(Math.abs(Math.hypot(tip.x - back.x, tip.y - back.y) - 8) < 1e-8);
    assert.ok(!Tank.inBox(tank.gun.x + 54 * tank.gun.scaleX + 8, tank.gun.y, tank.gunBox));
    tank.recoil.offset = 0;
  }
});
