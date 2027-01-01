// Скорость поворота башни и пределы угла без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { Tank } = await load('./tests/gameFixture.mjs');

const deg = (value) => (value * Math.PI) / 180;
const close = (actual, expected) => {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
};

test('башня без покупок крутится на 5° за секунду и не перескакивает цель', () => {
  assert.equal(Tank.aimSpeedFor(0, 0), 5);
  close(Tank.turnAim(0, deg(5), 1000, 5), deg(5));
  close(Tank.turnAim(0, deg(8), 1000, 5), deg(5));
  close(Tank.turnAim(deg(8), 0, 1000, 5), deg(3));
  close(Tank.turnAim(deg(10), deg(10), 16, 5), deg(10));
  close(Tank.turnAim(deg(10), deg(40), 0, 5), deg(10));
});

test('угол башни остаётся в пределах примерно −49° и +49°', () => {
  assert.equal(Tank.aimMin, -0.85);
  assert.equal(Tank.aimMax, 0.85);
  close(Tank.turnAim(0, 2, 1000, 240), Tank.aimMax);
  close(Tank.turnAim(0, -2, 1000, 240), Tank.aimMin);
  close(Tank.turnAim(Tank.aimMax, Tank.aimMin, 1000, 240), Tank.aimMin);
});

for (const [angle, x, y, recoilX, recoilY] of [
  [-0.85, 152.1787787126, 268.7085436900, 146.8989135455, 274.7187869311],
  [0.85, 162.6967043846, 470.0516922676, 157.4168392175, 464.0414490265],
]) {
  test(`двойной ствол при угле ${angle} рад — попадание, выстрел и откат`, () => {
    const pivot = () => ({ rotation: 0, setRotation(value) { this.rotation = value; } });
    let recoil;
    const tank = Object.assign(Object.create(Tank.prototype), {
      x: 76, y: 360, engineMs: 30, cooldown: 0,
      aim: pivot(), barrel: pivot(),
      gun: { x: 46, y: -7, setPosition(x, y) { this.x = x; this.y = y; } },
      gunKey: 'tank-double-shot-barrel', lookIds: ['doubleShot'],
      lookSprites: new Map(), turretHits: [],
      scene: { tweens: { killTweensOf() {}, add(config) { recoil = config; } } },
      dropShellCasing() {},
    });
    tank.aimAt(90, angle < 0 ? 0 : 700, 1000, 60);
    close(tank.aimAngle, angle);
    close(tank.barrel.rotation, angle);
    assert.deepEqual(tank.shake, { x: 1, y: 0 });
    // Из-за тряски граница справа проходит между этими соседними пикселями.
    assert.equal(tank.containsPoint(x + 4, y), true);
    assert.equal(tank.containsPoint(x + 5, y), false);
    const shot = tank.tryFire(0, 0);
    close(shot.angle, angle);
    close(shot.x, x);
    close(shot.y, y);
    assert.equal(recoil.targets, tank.gun);
    assert.equal(recoil.x, 38);
    assert.equal(recoil.duration, 40);
    assert.equal(recoil.yoyo, true);
    recoil.targets.x = recoil.x;
    assert.equal(tank.containsPoint(x + 1, y), false);
    assert.equal(tank.containsPoint(recoilX + 1, recoilY), true);
    const second = tank.currentMuzzle();
    close(second.angle, angle);
    close(second.x, recoilX);
    close(second.y, recoilY);
  });
}

test('пустой уровень поворота не даёт башне пустой угол', () => {
  assert.equal(Tank.aimSpeedFor(undefined, undefined), 5);
  assert.equal(Tank.aimSpeedFor(Number.NaN, 0), 5);
  close(Tank.turnAim(0, deg(8), 1000, Number.NaN), deg(5));
  close(Tank.turnAim(Number.NaN, deg(8), 1000, 5), deg(5));
});

test('очки поднимают поворот до 25°/с, волна добивает до 60°/с', () => {
  assert.equal(Tank.maxProgressAimSpeedLevel, 20);
  assert.equal(Tank.aimSpeedFor(0, 1), 6);
  assert.equal(Tank.aimSpeedFor(0, 19), 24);
  assert.equal(Tank.aimSpeedFor(0, 20), 25);
  assert.equal(Tank.aimSpeedFor(0, 21), 25);
  assert.equal(Tank.maxShopAimSpeedLevel(0), 55);
  assert.equal(Tank.aimSpeedFor(1, 0), 6);
  assert.equal(Tank.aimSpeedFor(54, 0), 59);
  assert.equal(Tank.aimSpeedFor(55, 0), 60);
  assert.equal(Tank.aimSpeedFor(56, 0), 60);
  assert.equal(Tank.maxShopAimSpeedLevel(20), 35);
  assert.equal(Tank.aimSpeedFor(34, 20), 59);
  assert.equal(Tank.aimSpeedFor(35, 20), 60);
});

test('луч крита идёт вдоль ствола и в хитбокс не входит', () => {
  assert.equal(Tank.critLook.beam, 'field');
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  const designator = Tank.critDesignatorBox(gunX, gunY);
  const beam = Tank.critBeamAt(gunX, gunY);
  assert.ok(designator.y < gun.y, 'целеуказатель торчит над стволом');
  assert.ok(beam.x > gun.x && beam.x < gun.x + gun.w);
  assert.equal(Tank.inBox(beam.x + 200, beam.y, designator), false);
  assert.equal(Tank.inBox(beam.x + 200, beam.y, gun), false);
  assert.ok(Tank.critBeamBakePx() >= 1280);
});

test('откат ствола сдвигает целеуказатель вместе с трубой', () => {
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const rest = Tank.critDesignatorBox(gunX, gunY);
  const kicked = Tank.critDesignatorBox(gunX - Tank.recoilSlide.kick, gunY);
  assert.equal(kicked.x, rest.x - Tank.recoilSlide.kick);
  assert.equal(kicked.y, rest.y);
});

test('двойной выстрел ставит картинку вложения на место ствола и выносит дуло к её концу', () => {
  assert.equal(Tank.layout.muzzleLength, 54);
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  const dual = Tank.doubleShotGunBox(gunX, gunY);
  assert.equal(dual.w, 91);
  assert.equal(dual.h, 16);
  assert.equal(dual.x, gun.x);
  assert.ok(dual.x + dual.w > gun.x + gun.w);
  assert.ok(dual.y < gun.y);
  assert.equal(Tank.doubleShotLook.originY, 9 / 16);
  assert.equal(Tank.inBox(gunX, gunY, dual), true);
  const kicked = Tank.doubleShotGunBox(gunX - Tank.recoilSlide.kick, gunY);
  assert.equal(kicked.x, dual.x - Tank.recoilSlide.kick);
  assert.equal(Tank.muzzleAlong(gun, gunX), Tank.layout.muzzleLength);
  const inset = gun.x + gun.w - gunX - Tank.layout.muzzleLength;
  assert.equal(Tank.muzzleAlong(dual, gunX), dual.x + dual.w - gunX - inset);
  assert.ok(Tank.muzzleAlong(dual, gunX) > Tank.layout.muzzleLength);
  assert.equal(Tank.muzzleAt(0).x, Tank.mounted(0, gunX + Tank.layout.muzzleLength, gunY).x);
  const designator = Tank.critDesignatorBox(
    gunX,
    gunY,
    Tank.critLook.doubleShotAlong,
    Tank.critLook.doubleShotRise,
  );
  const beam = Tank.critBeamAt(
    gunX,
    gunY,
    Tank.critLook.doubleShotAlong,
    Tank.critLook.doubleShotRise,
  );
  assert.ok(Tank.critLook.doubleShotRise > Tank.critLook.rise);
  assert.ok(designator.y < dual.y, 'целеуказатель торчит над двойным стволом');
  assert.ok(beam.y < dual.y, 'луч идёт над двойным стволом');
  const kickedDesignator = Tank.critDesignatorBox(
    gunX - Tank.recoilSlide.kick,
    gunY,
    Tank.critLook.doubleShotAlong,
    Tank.critLook.doubleShotRise,
  );
  assert.equal(kickedDesignator.x, designator.x - Tank.recoilSlide.kick);
  assert.equal(kickedDesignator.y, designator.y);
});

test('зажигательный ставит канистры на корму корпуса и не закрывает выхлоп', () => {
  const hull = Tank.hullBox();
  const cans = Tank.incendiaryCanBox();
  const exhaust = Tank.exhaustAnchor();
  assert.equal(cans.w, 24);
  assert.equal(cans.h, 16);
  assert.ok(cans.x >= hull.x);
  assert.ok(cans.y >= hull.y);
  assert.ok(cans.x + cans.w <= hull.x + hull.w);
  assert.ok(cans.y + cans.h <= hull.y + hull.h);
  assert.equal(Tank.sticksOut(cans, hull), false);
  assert.equal(Tank.inBox(exhaust.x, exhaust.y, cans), false);
  assert.ok(cans.x < hull.x + hull.w / 2, 'канистры стоят на корме');
});

test('оранжевая полоса зажигательного лежит на борту корпуса и не закрывает выхлоп', () => {
  const hull = Tank.hullBox();
  const stripe = Tank.incendiaryStripeBox();
  const exhaust = Tank.exhaustAnchor();
  const cans = Tank.incendiaryCanBox();
  assert.equal(stripe.w, 128);
  assert.equal(stripe.h, 3);
  assert.ok(stripe.x >= hull.x);
  assert.ok(stripe.y >= hull.y);
  assert.ok(stripe.x + stripe.w <= hull.x + hull.w);
  assert.ok(stripe.y + stripe.h <= hull.y + hull.h);
  assert.equal(Tank.sticksOut(stripe, hull), false);
  assert.equal(Tank.inBox(exhaust.x, exhaust.y, stripe), false);
  assert.ok(stripe.x >= cans.x + cans.w);
});

test('фугас ставит маркировку на борт башни и не выходит за её прямоугольник', () => {
  const turret = Tank.turretBox();
  const mark = Tank.heMarkBox();
  const gunX = Tank.layout.gunX - Tank.layout.seatX;
  const gunY = Tank.layout.gunY - Tank.layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  assert.equal(mark.w, 21);
  assert.equal(mark.h, 12);
  assert.ok(mark.x >= turret.x);
  assert.ok(mark.y >= turret.y);
  assert.ok(mark.x + mark.w <= turret.x + turret.w);
  assert.ok(mark.y + mark.h <= turret.y + turret.h);
  assert.equal(Tank.sticksOut(mark, turret), false);
  assert.ok(mark.x + mark.w <= gun.x, 'маркировка не закрывает ствол');
  const heGun = Tank.heGunBox(gunX, gunY);
  assert.ok(mark.x + mark.w <= heGun.x, 'маркировка не закрывает ствол фугаса');
});

test('бронебойный ставит маркировку на тот же борт башни и не закрывает ствол', () => {
  const turret = Tank.turretBox();
  const mark = Tank.apMarkBox();
  const he = Tank.heMarkBox();
  const gunX = Tank.layout.gunX - Tank.layout.seatX;
  const gunY = Tank.layout.gunY - Tank.layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  assert.equal(mark.w, 23);
  assert.equal(mark.h, 12);
  assert.equal(mark.x, he.x);
  assert.equal(mark.y, he.y);
  assert.ok(mark.x >= turret.x);
  assert.ok(mark.y >= turret.y);
  assert.ok(mark.x + mark.w <= turret.x + turret.w);
  assert.ok(mark.y + mark.h <= turret.y + turret.h);
  assert.equal(Tank.sticksOut(mark, turret), false);
  assert.ok(mark.x + mark.w <= gun.x, 'маркировка не закрывает ствол');
  const apGun = Tank.apGunBox(gunX, gunY);
  assert.ok(mark.x + mark.w <= apGun.x, 'маркировка не закрывает ствол бронебойного');
});

test('фугас ставит картинку ствола на место базовой трубы и выносит дуло к её концу', () => {
  assert.equal(Tank.layout.muzzleLength, 54);
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  const he = Tank.heGunBox(gunX, gunY);
  const dual = Tank.doubleShotGunBox(gunX, gunY);
  assert.equal(he.w, 113);
  assert.equal(he.h, 24);
  assert.equal(he.x, gun.x);
  assert.ok(he.x + he.w > gun.x + gun.w);
  assert.ok(he.y < gun.y);
  assert.ok(he.y + he.h > gun.y + gun.h);
  assert.equal(Tank.inBox(gunX, gunY, he), true);
  const kicked = Tank.heGunBox(gunX - Tank.recoilSlide.kick, gunY);
  assert.equal(kicked.x, he.x - Tank.recoilSlide.kick);
  assert.equal(Tank.muzzleAlong(gun, gunX), Tank.layout.muzzleLength);
  const inset = gun.x + gun.w - gunX - Tank.layout.muzzleLength;
  assert.equal(Tank.muzzleAlong(he, gunX), he.x + he.w - gunX - inset);
  assert.ok(Tank.muzzleAlong(he, gunX) > Tank.layout.muzzleLength);
  assert.equal(dual.w, 91);
});

test('бронебойный ставит картинку ствола на место базовой трубы и выносит дуло к её концу', () => {
  assert.equal(Tank.layout.muzzleLength, 54);
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  const ap = Tank.apGunBox(gunX, gunY);
  const dual = Tank.doubleShotGunBox(gunX, gunY);
  assert.equal(ap.w, 112);
  assert.equal(ap.h, 20);
  assert.equal(ap.x, gun.x);
  assert.ok(ap.x + ap.w > gun.x + gun.w);
  assert.ok(ap.y < gun.y);
  assert.ok(ap.y + ap.h > gun.y + gun.h);
  assert.equal(Tank.inBox(gunX, gunY, ap), true);
  const kicked = Tank.apGunBox(gunX - Tank.recoilSlide.kick, gunY);
  assert.equal(kicked.x, ap.x - Tank.recoilSlide.kick);
  assert.equal(Tank.muzzleAlong(gun, gunX), Tank.layout.muzzleLength);
  const inset = gun.x + gun.w - gunX - Tank.layout.muzzleLength;
  assert.equal(Tank.muzzleAlong(ap, gunX), ap.x + ap.w - gunX - inset);
  assert.ok(Tank.muzzleAlong(ap, gunX) > Tank.layout.muzzleLength);
  assert.equal(dual.w, 91);
});

test('зажигательный ставит картинку ствола на место базовой трубы и выносит дуло к её концу', () => {
  assert.equal(Tank.layout.muzzleLength, 54);
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  const fire = Tank.incendiaryGunBox(gunX, gunY);
  const dual = Tank.doubleShotGunBox(gunX, gunY);
  assert.equal(fire.w, 101);
  assert.equal(fire.h, 20);
  assert.equal(fire.x, gun.x);
  assert.ok(fire.x + fire.w > gun.x + gun.w);
  assert.ok(fire.y < gun.y);
  assert.ok(fire.y + fire.h > gun.y + gun.h);
  assert.equal(Tank.inBox(gunX, gunY, fire), true);
  const kicked = Tank.incendiaryGunBox(gunX - Tank.recoilSlide.kick, gunY);
  assert.equal(kicked.x, fire.x - Tank.recoilSlide.kick);
  assert.equal(Tank.muzzleAlong(gun, gunX), Tank.layout.muzzleLength);
  const inset = gun.x + gun.w - gunX - Tank.layout.muzzleLength;
  assert.equal(Tank.muzzleAlong(fire, gunX), fire.x + fire.w - gunX - inset);
  assert.ok(Tank.muzzleAlong(fire, gunX) > Tank.layout.muzzleLength);
  assert.equal(dual.w, 91);
});

test('крит ставит картинку ствола на место базовой трубы и выносит дуло к её концу', () => {
  assert.equal(Tank.layout.muzzleLength, 54);
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  const crit = Tank.critGunBox(gunX, gunY);
  const dual = Tank.doubleShotGunBox(gunX, gunY);
  assert.equal(crit.w, 106);
  assert.equal(crit.h, 25);
  assert.equal(crit.x, gun.x);
  assert.ok(crit.x + crit.w > gun.x + gun.w);
  assert.ok(crit.y < gun.y);
  assert.ok(crit.y + crit.h > gun.y + gun.h);
  assert.equal(Tank.inBox(gunX, gunY, crit), true);
  const kicked = Tank.critGunBox(gunX - Tank.recoilSlide.kick, gunY);
  assert.equal(kicked.x, crit.x - Tank.recoilSlide.kick);
  assert.equal(Tank.muzzleAlong(gun, gunX), Tank.layout.muzzleLength);
  const inset = gun.x + gun.w - gunX - Tank.layout.muzzleLength;
  assert.equal(Tank.muzzleAlong(crit, gunX), crit.x + crit.w - gunX - inset);
  assert.ok(Tank.muzzleAlong(crit, gunX) > Tank.layout.muzzleLength);
  assert.equal(dual.w, 91);
  const designator = Tank.critDesignatorBox(
    gunX,
    gunY,
    Tank.critLook.barrelAlong,
    Tank.critLook.barrelRise,
  );
  assert.ok(designator.y < crit.y, 'целеуказатель торчит над стволом крита');
  assert.ok(designator.x > crit.x + 45, 'целеуказатель не закрывает метку CRIT');
});

test('кассета ставит картинку ствола на место трубы и выносит дуло к её концу', () => {
  assert.equal(Tank.layout.muzzleLength, 54);
  const layout = Tank.layout;
  const gunX = layout.gunX - layout.seatX;
  const gunY = layout.gunY - layout.seatY;
  const gun = Tank.gunBox(gunX, gunY);
  const cassette = Tank.cassetteGunBox(gunX, gunY);
  assert.equal(cassette.w, 112);
  assert.equal(cassette.h, 17);
  assert.equal(cassette.x, gun.x);
  assert.ok(cassette.x + cassette.w > gun.x + gun.w);
  assert.ok(cassette.y < gun.y);
  assert.ok(cassette.y + cassette.h > gun.y + gun.h);
  assert.equal(Tank.inBox(gunX, gunY, cassette), true);
  const kicked = Tank.cassetteGunBox(gunX - Tank.recoilSlide.kick, gunY);
  assert.equal(kicked.x, cassette.x - Tank.recoilSlide.kick);
  assert.equal(Tank.muzzleAlong(gun, gunX), Tank.layout.muzzleLength);
  const inset = gun.x + gun.w - gunX - Tank.layout.muzzleLength;
  assert.equal(Tank.muzzleAlong(cassette, gunX), cassette.x + cassette.w - gunX - inset);
  assert.ok(Tank.muzzleAlong(cassette, gunX) > Tank.layout.muzzleLength);
});
