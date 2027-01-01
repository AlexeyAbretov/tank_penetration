// Фугас, бронебойный и крит меняют уже существующий выстрел: радиус, пробитие, урон и край поля.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };

const {
  ShellCombat,
  EnemyUnit,
  Physics,
  StrikeDrone,
  SpecializationBuild,
  Tank,
  fireDelayFor,
} = await load('./tests/gameFixture.mjs');
const {
  pierceLeftForShot,
  shellHitRaw,
  shotBlastRadius,
  shotPierceChance,
  shotReloadMs,
  shotShellDamage,
  specializationShot,
} = await load('./src/specializations/specializationShot.ts');

const soldier = (x, radius = EnemyUnit.shellHitRadius, name = 'солдат', y = 0, extra = {}) => ({
  name, x, y, radius, ...extra,
});

function fire({
  steps, units = [], pierceLeft, blastRadius, owned = [], crit = false, damage = 1, drone,
}) {
  const hits = [];
  const damages = [];
  const crits = [];
  const blasts = [];
  const sprays = [];
  const soldiers = units.map((unit) => {
    const { name, x, y, radius } = unit;
    const spriteY = y + 42;
    return Object.assign(Object.create(EnemyUnit.prototype), unit, {
      name, x, y: spriteY, displayHeight: unit.displayHeight ?? 100, hitRadius: radius,
      active: true, outOfCombat: false,
      // Зелёная рамка тела уже фигуры попадания: кровь должна выйти с неё, не с края фигуры.
      body: unit.body ?? { x: x - 8, y: -18, width: 16, height: 36 },
      hit(amount, _wire, critHit) {
        hits.push(name);
        damages.push(amount);
        crits.push(critHit === true);
        return false;
      },
    });
  });
  const drones = drone ? [Object.assign(Object.create(StrikeDrone.prototype), drone, {
    active: true,
    destroy() { this.active = false; hits.push('дрон'); },
  })] : [];
  const shell = Object.assign(new Physics.Arcade.Image(null, 100, 0), {
    rotation: 0,
    destroy() { this.active = false; },
  });
  const build = new SpecializationBuild();
  for (const slot of owned) {
    build.grant(slot.id);
    for (let rank = 1; rank < slot.rank; rank++) {
      build.raise(slot.id);
    }
  }
  const flight = {
    pierceLeft: pierceLeft ?? pierceLeftForShot(specializationShot(build.owned()), () => 0),
    passed: [],
    piercedAny: false,
    crit,
  };
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    shells: { getChildren: () => [shell] },
    shellFlights: new Map([[shell, flight]]),
    enemies: { getChildren: () => soldiers },
    enemyShots: { getChildren: () => drones },
    callbacks: {},
    effects: { impacts: { play() {} } },
    purchases: { blastLevel: 0, damageLevel: damage - 1, knockbackLevel: 0 },
    bonuses: { blast: 0, damage: 0, knockback: 0 },
    specializations: build,
    shellKnockback: () => 0,
    blastRadius: blastRadius === undefined ? undefined : () => blastRadius,
    playBlast: (x, y) => blasts.push([x, y]),
    bloodSpray: {
      setEmitterAngle() {},
      emitParticleAt(x, y) { sprays.push(['кровь', x, y]); },
    },
    pierceSparks: {
      setEmitterAngle() {},
      emitParticleAt(x, y) { sprays.push(['искры', x, y]); },
    },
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
  if (blastRadius === undefined) {
    delete combat.blastRadius;
  }
  for (const to of steps) {
    const { x, y, body } = shell;
    const end = typeof to === 'number' ? { x: to, y: 0 } : to;
    body.prevFrame = { x: x - 27, y: y - 11 };
    body.position = { x: end.x - 27, y: end.y - 11 };
    combat.tick(16, false, false);
    if (!shell.active) break;
    shell.x += body.position.x - body.prevFrame.x;
    shell.y += body.position.y - body.prevFrame.y;
  }
  return {
    hits, damages, crits, blasts, sprays, active: shell.active, pierceLeft: flight.pierceLeft,
    passed: flight.passed.map((unit) => unit.name),
    radius: combat.blastRadius(),
  };
}

test('сборка фугаса, бронебойного и крита даёт множители ранга, остальные слоты выстрел не меняют', () => {
  assert.deepEqual(specializationShot([]), {
    radiusMul: 1, reloadMul: 1, directHitMul: 1, shellDamageMul: 1, burstDamageMul: 1,
    firstPierceChance: 0, secondPierceChance: 0, vehicleDamageMul: 1, explodeAtEdge: false,
    critChance: 0, critMul: 1, bossCritMul: 1, secondChance: 0, spreadDeg: 0,
    fireChance: 0, splitChance: 0, fragmentCount: 0, fragmentDamageShare: 0, fragmentRadius: 0,
  });
  assert.equal(shotBlastRadius(10, [{ id: 'he', rank: 1 }]), 11);
  assert.equal(shotBlastRadius(10, [{ id: 'he', rank: 5 }]), 13);
  assert.equal(shotBlastRadius(10, [{ id: 'armorPiercing', rank: 1 }]), 7);
  assert.equal(shotReloadMs(1000, [{ id: 'crit', rank: 1 }]), 1100);
  assert.equal(shotPierceChance([{ id: 'armorPiercing', rank: 1 }]), 20);
  assert.equal(shotPierceChance([{ id: 'armorPiercing', rank: 5 }]), 100);
  assert.equal(shotPierceChance([]), 0);
  assert.equal(specializationShot([{ id: 'doubleShot', rank: 1 }]).reloadMul, 1.8);
  assert.equal(specializationShot([{ id: 'cassette', rank: 1 }]).reloadMul, 1.6);
  assert.equal(specializationShot([{ id: 'incendiary', rank: 1 }]).reloadMul, 1.15);
  assert.equal(specializationShot([{ id: 'incendiary', rank: 1 }]).fireChance, 0.10);
  assert.equal(specializationShot([{ id: 'incendiary', rank: 5 }]).fireChance, 0.40);
  assert.equal(shotReloadMs(1000, [{ id: 'incendiary', rank: 1 }]), 1150);
  assert.equal(shotReloadMs(1000, [{ id: 'incendiary', rank: 5 }]), 1030);
  assert.equal(pierceLeftForShot(specializationShot([{ id: 'armorPiercing', rank: 1 }]), () => 0), 1);
  assert.equal(pierceLeftForShot(specializationShot([{ id: 'armorPiercing', rank: 1 }]), () => 0.20), 0);
  assert.equal(pierceLeftForShot(specializationShot([{ id: 'armorPiercing', rank: 5 }]), () => 0.99), 1);
  assert.equal(pierceLeftForShot(specializationShot([{ id: 'armorPiercing', rank: 2 }]), () => 0), 2);
  assert.equal(pierceLeftForShot(specializationShot([]), () => 0), 0);
});

test('двойной выстрел ранга 1 при уроне 14 снимает 10,5', () => {
  const result = fire({
    units: [soldier(200, 46, 'цель')],
    owned: [{ id: 'doubleShot', rank: 1 }],
    damage: 14,
    steps: [240],
  });
  assert.deepEqual(result.damages, [10.5]);
});

test('фугас режет прямое попадание и оставляет полный урон осколкам', () => {
  const first = fire({
    units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
    owned: [{ id: 'he', rank: 1 }],
    steps: [240],
  });
  assert.deepEqual(first.hits, ['передний', 'сбоку']);
  assert.deepEqual(first.damages, [0.8, 1]);
  assert.equal(first.blasts.length, 1);
});

test('фугас ранга 1 расширяет стартовый радиус 10 до 11 и достаёт соседа сбоку', () => {
  const plain = fire({
    units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
    steps: [240],
  });
  assert.deepEqual(plain.hits, ['передний']);

  const he = fire({
    units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
    owned: [{ id: 'he', rank: 1 }],
    damage: 10,
    steps: [240],
  });
  assert.deepEqual(he.hits, ['передний', 'сбоку']);
});

test('цель прямого попадания фугаса второй раз от осколков не страдает', () => {
  const result = fire({
    units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
    owned: [{ id: 'he', rank: 1 }],
    damage: 10,
    steps: [240],
  });
  assert.deepEqual(result.hits, ['передний', 'сбоку']);
  assert.equal(result.damages[0], 8);
  assert.equal(result.damages[1], 10);
});

function shootLook({ owned = [], random = () => 0.99 } = {}) {
  const shells = [];
  const build = new SpecializationBuild();
  for (const slot of owned) {
    build.grant(slot.id);
    for (let rank = 1; rank < slot.rank; rank++) {
      build.raise(slot.id);
    }
  }
  const scene = {
    physics: {
      add: {
        image(x, y, key) {
          const shell = Object.assign(new Physics.Arcade.Image(null, x, y), {
            key,
            rotation: 0,
            destroy() { this.active = false; },
            setBlendMode() { return this; },
          });
          shells.push(shell);
          return shell;
        },
      },
    },
    add: {
      image() {
        return {
          setDepth() { return this; },
          setBlendMode() { return this; },
          setRotation() { return this; },
          setScale() { return this; },
          destroy() {},
        };
      },
    },
    textures: {
      exists: (key) => key === 'tank-shell' || key === 'tank-shell-ap' || key === 'shell',
    },
    tweens: { add() {} },
  };
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    scene,
    tank: {
      isDead: false,
      tryFire() { return { x: 100, y: 360, angle: 0 }; },
    },
    shells: { add(shell) { return shell; } },
    shellFlights: new Map(),
    pendingSecondShotMs: 0,
    specializations: build,
    purchases: { fireRateLevel: 0, flightLevel: 0 },
    bonuses: { speedLevel: 0, flightLevel: 0 },
    effects: { tankShot: { play() {} } },
    callbacks: { onTankShot() {} },
  });
  const previous = Math.random;
  Math.random = random;
  try {
    combat.shoot();
    return shells[0].key;
  } finally {
    Math.random = previous;
  }
}

test('латунная картинка бронебойного только у снаряда, который прошьёт цель', () => {
  assert.equal(shootLook({
    owned: [{ id: 'armorPiercing', rank: 1 }],
    random: () => 0,
  }), 'tank-shell-ap');
  assert.equal(shootLook({
    owned: [{ id: 'armorPiercing', rank: 1 }],
    random: () => 0.99,
  }), 'tank-shell');
  assert.equal(shootLook({
    owned: [{ id: 'armorPiercing', rank: 5 }],
    random: () => 0.99,
  }), 'tank-shell-ap');
  assert.equal(shootLook({ random: () => 0 }), 'tank-shell');
});

test('бронебойный прошивает первую цель по шансу ранга и режет радиус', () => {
  const pierced = fire({
    units: [soldier(170, 20), soldier(210, 20, 'второй')],
    owned: [{ id: 'armorPiercing', rank: 1 }],
    steps: [240],
  });
  assert.deepEqual(pierced.hits, ['солдат', 'второй']);
  assert.deepEqual(pierced.passed, ['солдат']);
  assert.equal(pierced.blasts.length, 1);
  assert.equal(pierced.radius, 7);

  const missed = fire({
    units: [soldier(170, 20), soldier(210, 20, 'второй')],
    owned: [{ id: 'armorPiercing', rank: 1 }],
    pierceLeft: 0,
    steps: [240],
  });
  assert.deepEqual(missed.hits, ['солдат']);
  assert.deepEqual(missed.passed, []);
  assert.equal(missed.blasts.length, 1);
});

test('бронебойный в точке выхода из пехоты брызжет кровью, из техники — искрами', (t) => {
  t.mock.method(StrikeDrone, 'burstAt', () => {});
  const infantry = fire({
    units: [soldier(170, 20), soldier(230, 20, 'второй')],
    owned: [{ id: 'armorPiercing', rank: 1 }],
    steps: [260],
  });
  assert.deepEqual(infantry.sprays, [['кровь', 178, 0]]);

  const boss = fire({
    units: [soldier(170, 20, 'суперсолдат'), soldier(230, 20, 'второй')],
    owned: [{ id: 'armorPiercing', rank: 1 }],
    steps: [260],
  });
  assert.deepEqual(boss.sprays, [['кровь', 178, 0]]);

  const vehicle = fire({
    units: [soldier(170, 20, 'пикап', 0, { mechanical() { return true; } }), soldier(230, 20, 'второй')],
    owned: [{ id: 'armorPiercing', rank: 1 }],
    steps: [260],
  });
  assert.deepEqual(vehicle.sprays, [['искры', 190, 0]]);

  const drone = fire({
    drone: { x: 170, y: 0 },
    units: [soldier(230, 20, 'второй')],
    owned: [{ id: 'armorPiercing', rank: 1 }],
    steps: [260],
  });
  assert.deepEqual(drone.sprays, [['искры', 170 + StrikeDrone.reach, 0]]);
});

test('без бронебойного снаряд первую цель не прошивает', () => {
  const plain = fire({
    units: [soldier(170, 20), soldier(230, 20, 'второй')],
    steps: [260],
  });
  assert.deepEqual(plain.hits, ['солдат']);
  assert.deepEqual(plain.passed, []);
  assert.deepEqual(plain.sprays, []);
});

test('бронебойный со второго ранга может прошить вторую цель', () => {
  const result = fire({
    units: [soldier(150, 20, 'первый'), soldier(190, 20, 'второй'), soldier(230, 20, 'третий')],
    owned: [{ id: 'armorPiercing', rank: 2 }],
    pierceLeft: 2,
    steps: [260],
  });
  assert.deepEqual(result.hits, ['первый', 'второй', 'третий']);
  assert.deepEqual(result.passed, ['первый', 'второй']);
  assert.deepEqual(result.sprays, [['кровь', 158, 0], ['кровь', 198, 0]]);
});

test('бронебойный после последней цели рвётся у края поля', () => {
  const result = fire({
    units: [soldier(170, 20)],
    owned: [{ id: 'armorPiercing', rank: 1 }],
    steps: [1400],
  });
  assert.equal(result.active, false);
  assert.deepEqual(result.hits, ['солдат']);
  assert.equal(result.blasts.length, 1);
  assert.ok(result.blasts[0][0] > 1280);
});

test('без бронебойного снаряд за краем исчезает без взрыва', () => {
  const result = fire({
    steps: [1400],
  });
  assert.equal(result.active, false);
  assert.deepEqual(result.hits, []);
  assert.deepEqual(result.blasts, []);
});

test('крит множит пробитие и разрыв одним броском', () => {
  const pierced = fire({
    units: [soldier(150, 20, 'первый'), soldier(190, 20, 'второй')],
    owned: [{ id: 'crit', rank: 1 }],
    pierceLeft: 1,
    crit: true,
    steps: [220],
  });
  assert.deepEqual(pierced.hits, ['первый', 'второй']);
  assert.deepEqual(pierced.damages, [2.5, 2.5]);

  const burst = fire({
    units: [soldier(200, 46, 'передний'), soldier(200, 46, 'сбоку', 32)],
    owned: [{ id: 'crit', rank: 1 }],
    blastRadius: 50,
    crit: true,
    steps: [240],
  });
  assert.deepEqual(burst.hits, ['передний', 'сбоку']);
  assert.deepEqual(burst.damages, [2.5, 2.5]);
  assert.deepEqual(pierced.crits, [true, true]);
  assert.deepEqual(burst.crits, [true, true]);
});

test('крит передаёт врагу признак удара, обычный выстрел его не ставит', () => {
  const plain = fire({
    units: [soldier(200, 46, 'цель')],
    steps: [240],
  });
  assert.deepEqual(plain.crits, [false]);

  const crit = fire({
    units: [soldier(200, 46, 'цель')],
    owned: [{ id: 'crit', rank: 1 }],
    crit: true,
    steps: [240],
  });
  assert.deepEqual(crit.crits, [true]);
});

test('вспышка крита красная, обычный разрыв остаётся белым', async () => {
  const Phaser = (await load('./tests/phaserStub.mjs')).default;
  const sparkTints = [];
  const flashes = [];
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    blastRadius: () => 10,
    blast: {
      speed: null,
      setParticleTint(color) { sparkTints.push(color); },
      emitParticleAt() {},
    },
    scene: {
      add: {
        image() {
          const flash = {
            tint: 0xffffff,
            tintMode: Phaser.TintModes.MULTIPLY,
            setDepth() { return this; },
            setBlendMode() { return this; },
            setScale() { return this; },
            setTint(color) { this.tint = color; return this; },
            setTintMode(mode) { this.tintMode = mode; return this; },
          };
          flashes.push(flash);
          return flash;
        },
      },
      tweens: { add() {} },
    },
  });
  combat.playBlast(40, 80, false);
  combat.playBlast(40, 80, true);
  assert.deepEqual(sparkTints, [0xffffff, Tank.critBlastTint]);
  assert.equal(flashes[0].tint, 0xffffff);
  assert.equal(flashes[0].tintMode, Phaser.TintModes.MULTIPLY);
  assert.equal(flashes[1].tint, Tank.critBlastTint);
  assert.equal(flashes[1].tintMode, Phaser.TintModes.FILL);
});

test('крит пятого ранга по боссу сильнее обычного множителя', () => {
  const shot = specializationShot([{ id: 'crit', rank: 5 }]);
  assert.equal(shellHitRaw(10, shot, { direct: false, vehicle: false, boss: false, crit: true }), 30);
  assert.equal(shellHitRaw(10, shot, { direct: false, vehicle: false, boss: true, crit: true }), 33);
});

test('бронебойный пятого ранга даёт технике лишние десять процентов', () => {
  const shot = specializationShot([{ id: 'armorPiercing', rank: 5 }]);
  assert.equal(shellHitRaw(10, shot, { direct: false, vehicle: true, boss: false, crit: false }), 11);
  assert.equal(shellHitRaw(10, shot, { direct: false, vehicle: false, boss: false, crit: false }), 10);
});

test('перезарядка крита на старте становится 1,10 с', () => {
  assert.equal(fireDelayFor(0, 0), 1000);
  assert.equal(shotReloadMs(fireDelayFor(0, 0), [{ id: 'crit', rank: 1 }]), 1100);
});

test('перезарядка двойного выстрела и кассеты на рангах 1 и 5 одна', () => {
  assert.equal(shotReloadMs(1000, [{ id: 'doubleShot', rank: 1 }]), 1800);
  assert.equal(shotReloadMs(1000, [{ id: 'doubleShot', rank: 5 }]), 1800);
  assert.equal(shotReloadMs(1000, [{ id: 'cassette', rank: 1 }]), 1600);
  assert.equal(shotReloadMs(1000, [{ id: 'cassette', rank: 5 }]), 1600);
  assert.equal(shotShellDamage(1, [{ id: 'doubleShot', rank: 1 }]), 0.75);
  assert.equal(shotShellDamage(1, [{ id: 'cassette', rank: 1 }]), 0.8);
});

test('окно характеристик получает радиус, пробивание и перезарядку уже со сборкой', async () => {
  const { ShopController } = await load('./src/shops/wave/ShopController.ts');
  const { combatBonuses, GameSceneFactory } = await load('./tests/gameFixture.mjs');
  const seen = [];
  const hud = { setCoins() {}, setTankStats: (...row) => seen.push(row) };
  const build = new SpecializationBuild();
  const [, , , game] = GameSceneFactory.scenes();
  const shop = new ShopController(
    { add: { existing() {} }, input: {}, events: { on() {}, once() {} } },
    hud, {}, { getCoins: () => 0, spendCoins: () => false, addCoins() {} },
    combatBonuses(game.profile.campaign.progressSave.load()), () => {}, () => {}, () => {},
    class { show() {} refresh() {} hide() {} setPaused() {} },
    () => null,
    build,
  );
  shop.syncTankStats();
  assert.deepEqual(seen.at(-1).slice(0, 5), [1, 10, 0, 1000, 2000]);
  build.grant('he');
  shop.syncTankStats();
  assert.deepEqual(seen.at(-1).slice(0, 5), [1, 11, 0, 1000, 2000]);
  build.reset();
  build.grant('armorPiercing');
  shop.syncTankStats();
  assert.deepEqual(seen.at(-1).slice(0, 5), [1, 7, 20, 1000, 2000]);
  build.reset();
  build.grant('crit');
  shop.syncTankStats();
  assert.deepEqual(seen.at(-1).slice(0, 5), [1, 10, 0, 1100, 2000]);
  build.reset();
  build.grant('doubleShot');
  shop.syncTankStats();
  assert.deepEqual(seen.at(-1).slice(0, 5), [0.75, 10, 0, 1800, 2000]);
  build.reset();
  build.grant('cassette');
  shop.syncTankStats();
  assert.deepEqual(seen.at(-1).slice(0, 5), [0.8, 10, 0, 1600, 2000]);
  build.reset();
  build.grant('incendiary');
  shop.syncTankStats();
  assert.deepEqual(seen.at(-1).slice(0, 5), [1, 10, 0, 1150, 2000]);
});
