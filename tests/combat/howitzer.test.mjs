// Дуга снаряда САУ с нижних позиций остаётся на поле, с верхней уходит за верх сцены и возвращается.
// Запас снаряда и очередь босса совпадают с главой.
// На рубеже выстрел сразу, затем 1 с паузы. Отход кончается, когда нос уже за правым краем.
// Сбитая болванка рвётся уже после destroy, поэтому разрыв берёт сцену до снятия снаряда.
// После загрузки машина остаётся на сохранённом месте: первый выход за край сюда не относится.
// Отход и пауза после загрузки продолжаются, старая запись без фазы едет вперёд.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

const { HowitzerSounds, Howitzer, HowitzerShell, ProjectileSystem, ShellCombat, StrikeDrone, Tank, GAME } = await load('./tests/gameFixture.mjs');
const { EnemyFactory } = await load('./src/entities/enemies/EnemyFactory.ts');
const { DebugEnemyFactory } = await load('./src/entities/enemies/DebugEnemyFactory.ts');

function peakOf(from, to) {
  const flight = HowitzerShell.arc(from, to);
  let y = from.y;
  let vy = flight.vy;
  let x = from.x;
  let peak = y;
  const dt = 0.016;
  for (let step = 0; step < 800; step += 1) {
    y += vy * dt;
    x += flight.vx * dt;
    vy += HowitzerShell.gravity * dt;
    peak = Math.min(peak, y);
    if (x <= to.x) {
      break;
    }
  }
  return peak;
}

function muzzleOf(lane) {
  const fit = Howitzer.placed;
  return {
    x: Howitzer.holdX + (Howitzer.muzzle.x - fit.originX * Howitzer.frame.w) * fit.scale,
    y: lane + (Howitzer.muzzle.y - fit.originY * Howitzer.frame.h) * fit.scale,
  };
}

test('дуга снаряда САУ с нижних позиций не уходит выше линии поля', () => {
  const near = peakOf({ x: 900, y: 220 }, { x: 160, y: 420 });
  const far = peakOf({ x: 1100, y: 180 }, { x: 80, y: 500 });
  assert.ok(near >= HowitzerShell.peakMin);
  assert.ok(far >= HowitzerShell.peakMin);

  const aim = Tank.aimPoint();
  for (const lane of Howitzer.lanes.slice(1)) {
    assert.ok(peakOf(muzzleOf(lane), aim) >= HowitzerShell.peakMin);
  }
});

test('с верхней позиции снаряд САУ уходит за верх сцены и возвращается по дуге', () => {
  const from = muzzleOf(Howitzer.lanes[0]);
  const to = Tank.aimPoint();
  const flight = HowitzerShell.arc(from, to);
  assert.ok(flight.vy < 0);

  let y = from.y;
  let vy = flight.vy;
  let x = from.x;
  let peak = y;
  let left = false;
  let back = false;
  const dt = 0.016;
  for (let step = 0; step < 800; step += 1) {
    y += vy * dt;
    x += flight.vx * dt;
    vy += HowitzerShell.gravity * dt;
    peak = Math.min(peak, y);
    if (y < 0) {
      left = true;
    }
    if (left && y >= 0) {
      back = true;
    }
    if (x <= to.x) {
      break;
    }
  }
  assert.ok(peak < 0);
  assert.equal(left, true);
  assert.equal(back, true);
  assert.ok(Math.abs(y - to.y) < 20);
});

test('нижняя граница САУ чуть выше иконок способностей', () => {
  const iconTop = GAME.bannerY - 48 - 32;
  assert.equal(Howitzer.laneFloor, iconTop - 16);
  assert.ok(Howitzer.laneFloor < iconTop);
  assert.equal(Howitzer.lanes[Howitzer.lanes.length - 1], Howitzer.laneFloor);
  assert.equal(Howitzer.seatY(544), Howitzer.laneFloor);
  assert.equal(Howitzer.seatY(400), 400);
  assert.equal(Howitzer.seatY(Howitzer.laneFloor), Howitzer.laneFloor);
});

test('запас САУ и снаряда совпадает с главой', () => {
  assert.equal(Howitzer.baseHp, 500);
  assert.equal(Howitzer.shotDamage, 15);
  assert.equal(Howitzer.fireDelay, 1000);
  assert.equal(Howitzer.coinReward, 200);
  assert.equal(Howitzer.scoreReward, 200);
  assert.equal(HowitzerShell.baseHp, 50);
});

test('САУ встаёт у правого края, кормой внутрь на 6 px', (t) => {
  const width = GAME.width;
  t.after(() => { GAME.width = width; });
  const rearOf = () =>
    Howitzer.holdX + Howitzer.frame.w * (1 - Howitzer.placed.originX) * Howitzer.placed.scale;
  assert.equal(rearOf(), GAME.width - 6);
  GAME.width = 1920;
  assert.equal(rearOf(), 1920 - 6);
  GAME.width = 1280;
  assert.equal(rearOf(), 1280 - 6);
});

function noseOf(x) {
  return x - Howitzer.frame.w * Howitzer.placed.originX * Howitzer.placed.scale;
}

function leavingHowitzer(x) {
  let relocated = false;
  const unit = Object.assign(Object.create(Howitzer.prototype), {
    x,
    y: 292,
    phase: 'out',
    outOfCombat: false,
    scene: { registry: new Map() },
    body: {
      enable: true,
      setVelocityX() {},
      stop() {},
    },
    held() {
      return false;
    },
    relocate() {
      relocated = true;
    },
  });
  return { unit, relocated: () => relocated };
}

function holdingHowitzer(x) {
  let shots = 0;
  const unit = Object.assign(Object.create(Howitzer.prototype), {
    x,
    y: 292,
    phase: 'in',
    pauseLeft: 0,
    bossPhase: 'approach',
    outOfCombat: false,
    scene: { registry: new Map() },
    body: {
      enable: true,
      setVelocityX() {},
      stop() {},
    },
    anims: { stop() {} },
    play(key) { this.animation = key; },
    setTexture() {},
    held() {
      return false;
    },
    shoot() {
      shots += 1;
    },
  });
  unit.scene.anims = { exists: key => key === Howitzer.recoilKey };
  return { unit, shots: () => shots };
}

test('САУ на рубеже стреляет сразу и откатывается после 1 с', () => {
  const beforeHold = holdingHowitzer(Howitzer.holdX + 1);
  beforeHold.unit.act(16);
  assert.equal(beforeHold.shots(), 0);
  assert.equal(beforeHold.unit.animation, undefined);
  assert.equal(beforeHold.unit.phase, 'in');

  const atHold = holdingHowitzer(Howitzer.holdX);
  atHold.unit.act(16);
  assert.equal(atHold.shots(), 1);
  assert.equal(atHold.unit.animation, Howitzer.recoilKey);
  assert.equal(atHold.unit.phase, 'pause');

  atHold.unit.act(Howitzer.fireDelay - 1);
  assert.equal(atHold.unit.phase, 'pause');
  atHold.unit.act(1);
  assert.equal(atHold.unit.phase, 'out');
  assert.equal(atHold.shots(), 1);
});

test('ствол САУ откатывается вдоль трубы и возвращается до отхода корпуса', () => {
  const offsets = new Map();
  let animation;
  let offset;
  const sheet = {
    context: {
      clearRect() {},
      drawImage(_, ...args) {
        if (args.length === 8) offset = args.slice(4, 6);
      },
    },
    add(frame, _, x) { offsets.set(frame, [offset[0] - x, offset[1]]); },
    refresh() {},
    setFilter() {},
  };
  Howitzer.ensureRecoil({
    textures: {
      exists: key => key === Howitzer.textureKey,
      get: () => ({ getSourceImage: howitzerFrame }),
      createCanvas: () => sheet,
    },
    anims: { create(config) { animation = config; } },
  });
  const { frames, frameRate } = animation;
  assert.equal(animation.key, Howitzer.recoilKey);
  assert.equal(frames.at(-1).key, Howitzer.textureKey);
  const travel = frames.slice(0, -1).map(({ frame }) => offsets.get(frame));
  assert.deepEqual(travel[2], [14, 7]);
  assert.ok(travel.every(([x, y]) => x === 2 * y));
  assert.ok(travel.at(-1)[0] < travel[0][0]);
  assert.ok(frames.length * 1000 / frameRate < Howitzer.fireDelay);
});

test('САУ отходит, пока нос не уйдёт за правый край', () => {
  assert.equal(noseOf(Howitzer.offscreenX), GAME.width);

  const stillOnField = leavingHowitzer(GAME.width + 48);
  stillOnField.unit.act(16);
  assert.equal(stillOnField.relocated(), false);
  assert.ok(noseOf(stillOnField.unit.x) < GAME.width);

  const cleared = leavingHowitzer(Howitzer.offscreenX);
  cleared.unit.act(16);
  assert.equal(cleared.relocated(), true);
});

// Стена, танк и лазер снимают снаряд через down или burst. Phaser после destroy обнуляет scene.
function doomedShell() {
  let boomAsked = false;
  const scene = {
    textures: {
      exists() {
        boomAsked = true;
        return false;
      },
    },
  };
  const shell = Object.assign(Object.create(HowitzerShell.prototype), {
    active: true,
    x: 420,
    y: 180,
    hp: HowitzerShell.baseHp,
    scene,
    destroy() {
      this.active = false;
      this.scene = undefined;
    },
  });
  return { shell, boomed: () => boomAsked };
}

function airTarget(t, x = 420, y = 180, hp = 50) {
  const { shell } = doomedShell();
  Object.assign(shell, { x, y, hp, setTint() {} });
  shell.scene.time = { delayedCall() {} };
  const hurt = t.mock.method(shell, 'hurt');
  return {
    shell,
    check(...hits) {
      assert.deepEqual(hurt.mock.calls.map(call => call.arguments[0]), hits);
      assert.equal(shell.hp, Math.max(0, hp - hits.reduce((sum, damage) => sum + damage, 0)));
    },
  };
}

function intercept(targets, owned = []) {
  const shells = [];
  const combat = Object.assign(Object.create(ShellCombat.prototype), {
    shells: { getChildren: () => shells },
    shellFlights: new Map(),
    enemies: { getChildren: () => [] },
    enemyShots: { getChildren: () => targets.map(target => target.shell) },
    callbacks: {},
    effects: { impacts: { play() {} } },
    specializations: { owned: () => owned },
    shellDamage: () => 10,
    blastRadius: () => 20,
    playBlast() {},
    sprayPierceExit() {},
  });
  combat.paintShell = () => {};
  combat.scene = { add: {
    image: (x, y) => ({
      x, y, active: true, setRotation() {}, destroy() {},
      setPosition(nx, ny) { this.x = nx; this.y = ny; },
    }),
  } };
  combat.cassette = combat.createCassette();
  function fire({ pierceLeft = 0, crit = false, split = false } = {}) {
    const shell = {
      x: 390, y: 180, active: true, rotation: 0,
      body: { prevFrame: { x: 0, y: 0 }, position: { x: 30, y: 0 } },
      destroy() { this.active = false; },
    };
    shells.push(shell);
    combat.shellFlights.set(shell, { passed: [], pierceLeft, crit, split });
    combat.tick(16);
    shell.x += 30;
    return shell;
  }
  return { combat, fire };
}

test('при старте внутри дрона и снаряда САУ первым получает удар первый в группе', t => {
  t.mock.method(StrikeDrone, 'burstAt', () => {});
  for (const droneFirst of [true, false]) {
    const target = airTarget(t, 390);
    const drone = Object.assign(Object.create(StrikeDrone.prototype), {
      x: 391, y: 180, active: true,
      destroy() { this.active = false; },
    });
    const shots = [{ shell: drone }, target];
    const { combat, fire } = intercept(droneFirst ? shots : shots.reverse());
    combat.blastRadius = () => 0;
    fire();
    assert.equal(drone.active, !droneFirst);
    target.check(...(droneFirst ? [] : [10]));
  }
});

test('бронебойный прошивает снаряд САУ один раз и взрывается на следующей цели', t => {
  const first = airTarget(t);
  const next = airTarget(t, 450);
  const { combat, fire } = intercept([first, next], [{ id: 'armorPiercing', rank: 1 }]);
  const shell = fire({ pierceLeft: 1 });
  first.check(10);
  next.check();
  assert.ok(shell.active);
  combat.tick(16);
  first.check(10);
  next.check(10);
  assert.equal(shell.active, false);
});

test('прямой удар исключает снаряд САУ только из своего взрыва', t => {
  const target = airTarget(t);
  const neighbor = airTarget(t, 404, 199);
  const { fire } = intercept([target, neighbor]);
  fire();
  target.check(10);
  neighbor.check(10);
  fire();
  target.check(10, 10);
});

test('фугас снижает урон только по снаряду САУ в точке прямого удара', t => {
  const target = airTarget(t);
  const neighbor = airTarget(t, 404, 199);
  const { fire } = intercept([target, neighbor], [{ id: 'he', rank: 1 }]);
  fire();
  target.check(8);
  neighbor.check(10);
});

test('осколок кассеты бьёт снаряд САУ и соседа в радиусе одной долей урона', t => {
  const target = airTarget(t);
  const neighbor = airTarget(t, 425);
  const { combat } = intercept([target, neighbor], [{ id: 'cassette', rank: 1 }]);
  combat.cassette.shards.push({
    sprite: { x: 390, y: 180, active: true, setPosition() {}, destroy() {} },
    angle: 0, leftPx: 90, speed: 1000, radius: 6, crit: false, ignore: null,
  });
  combat.tick(16);
  target.check(3);
  neighbor.check(3);
});

test('при распаде кассеты осколки проходят сквозь уцелевший снаряд САУ', t => {
  const target = airTarget(t);
  const { combat, fire } = intercept([target], [{ id: 'cassette', rank: 1 }]);
  combat.purchases = combat.bonuses = { flightLevel: 0 };
  fire({ split: true });
  target.check(8);
  assert.equal(combat.cassette.shards.length, 3);
  combat.tick(1000);
  target.check(8);
  assert.equal(combat.cassette.shards.length, 0);
});

test('повторный вход в снаряд САУ сохраняет вторую прошивку', t => {
  const target = airTarget(t);
  const { combat, fire } = intercept([target], [{ id: 'armorPiercing', rank: 2 }]);
  const shell = fire({ pierceLeft: 2 });
  combat.tick(16);
  assert.ok(combat.pierces(shell));
  target.check(10);
});

test('крит уничтожает снаряд САУ первым ударом и задевает соседа', t => {
  const target = airTarget(t, 420, 180, 25);
  const neighbor = airTarget(t, 404, 199);
  intercept([target, neighbor], [{ id: 'crit', rank: 5 }]).fire({ crit: true });
  target.check(33);
  assert.equal(target.shell.active, false);
  neighbor.check(33);
});

test('сбитый снаряд САУ рвётся на ещё живой сцене', () => {
  const wall = doomedShell();
  wall.shell.down();
  assert.equal(wall.shell.active, false);
  assert.equal(wall.boomed(), true);

  const tank = doomedShell();
  tank.shell.burst();
  assert.equal(tank.shell.active, false);
  assert.equal(tank.boomed(), true);
});

test('попадание снаряда САУ рвётся на танке, не на точке болванки', () => {
  const bursts = [];
  const texture = {
    get: () => ({ width: 96, height: 96 }),
    source: [{ scaleMode: 0 }],
    setFilter() {},
  };
  const scene = {
    textures: {
      exists: () => true,
      get: () => texture,
    },
    anims: {
      exists: () => true,
      create() {},
      generateFrameNumbers: () => [],
    },
    add: {
      particles: () => ({ setDepth() {} }),
      sprite(x, y, key) {
        bursts.push({ x, y, key });
        const boom = {
          setOrigin() { return boom; },
          setScale() { return boom; },
          setDepth() { return boom; },
          play() { return boom; },
          once() { return boom; },
          destroy() {},
        };
        return boom;
      },
    },
  };
  const shell = Object.assign(Object.create(HowitzerShell.prototype), {
    active: true,
    x: 140,
    y: 360,
    damage: Howitzer.shotDamage,
    rotation: Math.PI,
    hasBounced: () => false,
    destroy() {
      this.active = false;
    },
  });
  const tank = {
    containsPoint: () => true,
    armorPoint: () => ({ x: 84, y: 394 }),
  };
  const hits = [];
  const projectiles = new ProjectileSystem(
    scene,
    tank,
    { getChildren: () => [shell] },
    0,
    (amount) => hits.push(amount),
    { boomSounds: { playTankHit() {} } },
    () => null,
    () => {},
  );

  projectiles.tick();

  assert.equal(shell.active, false);
  assert.deepEqual(hits, [Howitzer.shotDamage]);
  assert.deepEqual(bursts, [{ x: 84, y: 394, key: 'shell-burst' }]);
});

test('снаряд САУ над верхом поля не снимается, пока дуга не вернётся', () => {
  const scene = {
    textures: { exists: () => true },
    add: { particles: () => ({ setDepth() {} }) },
  };
  const shell = Object.assign(Object.create(HowitzerShell.prototype), {
    active: true,
    x: 640,
    y: -40,
    hasBounced: () => false,
    destroy() {
      this.active = false;
    },
  });
  const projectiles = new ProjectileSystem(
    scene,
    { containsPoint: () => false },
    { getChildren: () => [shell] },
    0,
    () => {},
    {},
    () => null,
    () => {},
  );

  projectiles.tick();
  assert.equal(shell.active, true);

  shell.x = -1;
  projectiles.tick();
  assert.equal(shell.active, false);
});

function rutScene() {
  const ribbons = [];
  const fades = [];
  const holds = [];
  return {
    textures: { exists: () => true },
    add: {
      tileSprite(x, y, width, height, key) {
        const ribbon = {
          x,
          y,
          width: Math.floor(width),
          height,
          key,
          alpha: 1,
          active: true,
          scene: {},
          tilePositionX: 0,
          setOrigin() {
            return this;
          },
          setScale() {
            return this;
          },
          setDepth() {
            return this;
          },
          setPosition(nextX, nextY) {
            this.x = nextX;
            this.y = nextY;
            return this;
          },
          setSize(nextW, nextH) {
            this.width = nextW;
            this.height = nextH;
            return this;
          },
          destroy() {
            this.active = false;
            this.scene = null;
          },
        };
        ribbons.push(ribbon);
        return ribbon;
      },
    },
    tweens: {
      add(config) {
        fades.push(config);
      },
      killTweensOf() {},
    },
    time: {
      delayedCall(delay, fire) {
        const timer = { delay, fire, remove() { this.removed = true; } };
        holds.push(timer);
        return timer;
      },
    },
    ribbons,
    fades,
    holds,
  };
}

function howitzerFrame() {
  const buf = readFileSync('public/assets/enemies/howitzer/howitzer.png');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const chunks = [];
  for (let off = 8; off < buf.length; ) {
    const len = buf.readUInt32BE(off);
    if (buf.toString('ascii', off + 4, off + 8) === 'IDAT') {
      chunks.push(buf.subarray(off + 8, off + 8 + len));
    }
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const data = new Uint8ClampedArray(width * height * 4);
  let src = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[src];
    src += 1;
    const row = Buffer.from(raw.subarray(src, src + stride));
    src += stride;
    for (let i = 0; i < stride; i += 1) {
      const a = i >= 4 ? row[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      if (filter === 1) row[i] = (row[i] + a) & 255;
      else if (filter === 2) row[i] = (row[i] + b) & 255;
      else if (filter === 3) row[i] = (row[i] + Math.floor((a + b) / 2)) & 255;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        row[i] = (row[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    data.set(row, y * stride);
    prev = row;
  }
  return { width, height, data };
}

function howitzerSole() {
  const { width, data } = howitzerFrame();
  const y = Howitzer.rutSole;
  let left = width;
  let right = -1;
  for (let x = 0; x < width; x += 1) {
    if (data[(y * width + x) * 4 + 3] > 32) {
      if (x < left) left = x;
      right = x;
    }
  }
  return { left, right };
}

test('САУ оставляет две колеи, отход их не стирает, уход за край гасит', () => {
  const scene = effectsScene();
  const lane = Howitzer.lanes[1];
  const fx = new HowitzerSounds(scene, { volume: 1, follow: () => () => {} });
  const unit = runningHowitzer(scene, 1000);
  unit.preUpdate(0, 16);
  assert.equal(scene.ribbons.length, 2);
  const sole = lane;
  const top = lane + (Howitzer.rutTop - Howitzer.rutSole) * Howitzer.placed.scale;
  assert.equal(scene.ribbons[0].y, top);
  assert.equal(scene.ribbons[1].y, sole);
  const fit = Howitzer.placed;
  const front = 1000 + (Howitzer.trackBand.x - fit.originX * Howitzer.frame.w) * fit.scale;
  assert.equal(scene.ribbons[0].x, front);
  assert.ok(scene.ribbons[0].width > Howitzer.trackBand.w * Howitzer.placed.scale);
  assert.equal(scene.ribbons[0].x + scene.ribbons[0].width, GAME.width);

  unit.x = 900;
  unit.preUpdate(16, 16);
  const left = scene.ribbons[0].x;
  const width = scene.ribbons[0].width;
  assert.ok(left < 900);

  unit.x = 980;
  unit.preUpdate(32, 16);
  assert.equal(scene.ribbons[0].x, left);
  assert.equal(scene.ribbons[0].width, width);

  unit.setY = (next) => {
    unit.y = next;
  };
  unit.setX = (next) => {
    unit.x = next;
  };
  unit.body = { reset() {} };
  unit.syncPace = () => {};
  unit.x = Howitzer.offscreenX;
  unit.restoreStance({ shift: 'out' });
  unit.preUpdate(48, 16);
  assert.equal(scene.emitters[0].active, false);
  assert.ok(scene.clips[0].destroyed);
  assert.equal(scene.ribbons.length, 4);
  assert.equal(scene.fades.length, 2);
  assert.equal(scene.fades[0].duration, 500);
  for (const fade of scene.fades) {
    fade.onComplete();
  }
  assert.ok(scene.ribbons.slice(0, 2).every(ribbon => !ribbon.active));
  unit.x -= 1;
  unit.preUpdate(64, 16);
  assert.ok(scene.clips[1].isPlaying);
  assert.ok(scene.emitters[1].active);
  unit.destroy();
  fx.destroy();
});

test('колея САУ начинается там, где гусеница касается земли', () => {
  const sole = howitzerSole();
  assert.equal(Howitzer.trackBand.x, sole.left);
  assert.equal(Howitzer.trackBand.x + Howitzer.trackBand.w, sole.right + 1);
});

function stagedHowitzer(x, extra = {}) {
  return Object.assign(Object.create(Howitzer.prototype), {
    x,
    y: Howitzer.lanes[1],
    scaleX: Howitzer.placed.scale,
    scaleY: Howitzer.placed.scale,
    active: true,
    outOfCombat: false,
    ...extra,
  });
}

test('мотор САУ слышен только пока картинка на сцене', () => {
  const spawn = stagedHowitzer(Howitzer.offscreenX);
  assert.equal(spawn.onStage(), false);

  const entered = stagedHowitzer(Howitzer.offscreenX - 1);
  assert.equal(entered.onStage(), true);

  const hold = stagedHowitzer(Howitzer.holdX);
  assert.equal(hold.onStage(), true);

  const wreck = stagedHowitzer(Howitzer.holdX, { outOfCombat: true });
  assert.equal(wreck.onStage(), false);
});

function exhaustScene() {
  const keys = new Set();
  const emitters = [];
  return {
    textures: { exists: (key) => keys.has(key) },
    add: {
      graphics() {
        return {
          fillStyle() {},
          fillCircle() {},
          generateTexture(key) {
            keys.add(key);
          },
          destroy() {},
        };
      },
      particles(x, y, key, config) {
        const emitter = {
          active: true,
          scene: {},
          explode() {},
          x,
          y,
          key,
          config,
          setDepth() {
            return emitter;
          },
          setPosition(nx, ny) {
            emitter.x = nx;
            emitter.y = ny;
          },
          destroy() {
            emitter.active = false;
          },
        };
        emitters.push(emitter);
        return emitter;
      },
    },
    emitters,
  };
}

test('выхлоп САУ идёт с кормы, пока машина на сцене', () => {
  const scene = effectsScene();
  const unit = runningHowitzer(scene);
  unit.preUpdate(0, 16);
  assert.equal(scene.emitters.length, 1);
  const fit = Howitzer.placed;
  assert.equal(
    scene.emitters[0].x,
    Howitzer.holdX + (Howitzer.exhaustPort.x - fit.originX * Howitzer.frame.w) * fit.scale,
  );
  assert.equal(
    scene.emitters[0].y,
    Howitzer.lanes[1] + (Howitzer.exhaustPort.y - fit.originY * Howitzer.frame.h) * fit.scale,
  );
  assert.equal(scene.emitters[0].config.angle.min, 20);
  assert.equal(scene.emitters[0].config.angle.max, 70);
  assert.deepEqual(scene.emitters[0].config.color, [0xe6e2da, 0xb4aea6, 0x7c766e]);
  assert.equal(scene.emitters[0].config.alpha.start, 0.72);

  unit.x = Howitzer.holdX - 12;
  unit.preUpdate(16, 16);
  assert.equal(scene.emitters.length, 1);
  assert.equal(
    scene.emitters[0].x,
    Howitzer.holdX - 12 + (Howitzer.exhaustPort.x - fit.originX * Howitzer.frame.w) * fit.scale,
  );

  unit.x = Howitzer.offscreenX;
  unit.preUpdate(16, 16);
  assert.equal(scene.emitters[0].active, false);

  unit.x = Howitzer.holdX;
  unit.outOfCombat = true;
  unit.preUpdate(32, 16);
  assert.equal(scene.emitters.length, 1);
});

test('точка выхлопа САУ лежит на корме кадра', () => {
  const { width, height, data } = howitzerFrame();
  assert.equal(width, Howitzer.frame.w);
  assert.equal(height, Howitzer.frame.h);
  assert.equal(Howitzer.exhaustPort.x, 205);
  assert.equal(Howitzer.exhaustPort.y, 89);
  const i = (Howitzer.exhaustPort.y * width + Howitzer.exhaustPort.x) * 4;
  assert.ok(data[i + 3] > 32);
  assert.equal(data[i] > 180 && data[i + 1] < 80 && data[i + 2] < 80, false);
});

test('выстрел САУ выпускает гильзу с кормы рубки', () => {
  const images = [];
  const scene = {
    events: new EventEmitter(),
    time: { paused: false },
    textures: { exists: () => true, get: () => ({ getSourceImage: () => ({ width: 8 }) }) },
    add: {
      image(x, y, key) {
        const image = {
          x, y, key, active: true,
          setDepth() { return this; },
          setScale() {},
          setRotation() {},
          setAlpha() {},
          destroy() { this.active = false; },
        };
        images.push(image);
        return image;
      },
    },
  };
  const unit = stagedHowitzer(Howitzer.holdX, { scene, depth: 12 });
  unit.dropCasing();
  assert.equal(images.length, 1);
  assert.equal(images[0].key, 'spent-casing');
  const fit = Howitzer.placed;
  assert.equal(
    images[0].x,
    Howitzer.holdX + (Howitzer.casingPort.x - fit.originX * Howitzer.frame.w) * fit.scale,
  );
  assert.equal(
    images[0].y,
    Howitzer.lanes[1] + (Howitzer.casingPort.y - fit.originY * Howitzer.frame.h) * fit.scale,
  );
});

test('при гибели САУ колеи держатся пока виден остов и гаснут после него', () => {
  const scene = effectsScene();
  const unit = runningHowitzer(scene);
  unit.preUpdate(0, 16);
  unit.hp = 0;
  unit.kill();
  unit.destroy();
  assert.ok(scene.ribbons.every(r => r.active));
  assert.ok(!scene.fades.some(f => scene.ribbons.includes(f.targets)));
  scene.fades.length = 0;
  scene.holds.find(timer => timer.delay === Howitzer.wreckMs).fire();
  assert.equal(scene.fades.length, 2);
  assert.equal(scene.fades[0].duration, 500);
  for (const fade of scene.fades) {
    fade.onComplete();
  }
  assert.equal(scene.ribbons.every((ribbon) => ribbon.active === false), true);
});

function howitzerScene() {
  const bar = () => {
    const item = {
      active: true,
      setOrigin() { return item; },
      setSize() {},
      setPosition() {},
      setDepth() { return item; },
      setVisible() {},
      setText() {},
      destroy() {},
    };
    return item;
  };
  return {
    add: { existing() {}, rectangle: bar, text: bar },
    textures: { exists: () => false },
    events: new EventEmitter(),
    registry: new Map(),
    physics: { add: { existing() {} } },
    time: { delayedCall() {} },
    tweens: { add() {} },
  };
}

test('гусеница и катки САУ движутся вместе, стоят при выстреле и крутятся обратно на отходе', () => {
  const scene = howitzerScene();
  const wheels = [];
  let track;
  scene.textures.exists = () => true;
  scene.add.image = (x, y, key) => {
    const wheel = {
      active: true, rotation: 0,
      setFrame(frame) { this.frame = frame; },
      setPosition(x, y) { Object.assign(this, { x, y }); },
      setVisible(visible) { this.visible = visible; },
      setScale() {}, setDepth() {}, setOrigin() {}, setAlpha() {}, clearTint() {}, setTint() {},
      destroy() { this.active = false; },
    };
    if (key === 'howitzer-track') track = wheel;
    else wheels.push(wheel);
    return wheel;
  };
  const unit = new Howitzer(scene, Howitzer.holdX + 9.45, 292, 500, {}, Tank.aimPoint());
  unit.scaleX = unit.scaleY = Howitzer.placed.scale;
  unit.displayOriginX = 132;
  unit.displayOriginY = 117;
  unit.tintTopLeft = 0xffffff;
  const update = () => scene.events.emit('postupdate');
  update();
  assert.equal(wheels.length, 8);
  assert.equal(track.frame, 0);
  const start = wheels.map(w => w.x);
  assert.equal(start[1], unit.x - 44 * Howitzer.placed.scale);
  unit.x = Howitzer.holdX;
  update();
  const angles = wheels.map(w => w.rotation);
  assert.equal(track.frame, 1);
  assert.equal(track.x, unit.x);
  assert.ok(angles.every(angle => angle < 0));
  assert.ok(Math.abs(angles[1] + 1) < 1e-9);
  update();
  assert.deepEqual(wheels.map(w => w.rotation), angles);
  assert.equal(track.frame, 1);
  unit.x += 9.45;
  update();
  assert.deepEqual(wheels.map(w => w.x), start);
  assert.equal(track.frame, 0);
  assert.ok(wheels.every(w => Math.abs(w.rotation) < 1e-9));
  unit.outOfCombat = true;
  update();
  assert.ok(wheels.every(w => !w.visible));
  assert.equal(track.visible, false);
  unit.emit('destroy');
  assert.equal(scene.events.listenerCount('postupdate'), 0);
  assert.ok(wheels.every(w => !w.active));
  assert.equal(track.active, false);
});

function howitzerSave(x, y) {
  return {
    scene: howitzerScene(),
    wave: 50,
    x,
    y,
    shots: {},
    fireTarget: { x: 80, y: 400 },
  };
}

function cyclingHowitzer(phase, pauseLeft = 0) {
  const velocity = { x: 0 };
  const unit = Object.assign(Object.create(Howitzer.prototype), {
    x: Howitzer.holdX + 40,
    y: Howitzer.lanes[1],
    phase,
    pauseLeft,
    outOfCombat: false,
    scene: { registry: new Map() },
    body: {
      enable: true,
      setVelocityX(x) {
        velocity.x = x;
      },
      stop() {
        velocity.x = 0;
      },
    },
    held() {
      return false;
    },
  });
  return { unit, velocity };
}

test('после загрузки САУ продолжает отход, а не едет вперёд', () => {
  const leaving = cyclingHowitzer('out');
  const leavingSave = leaving.unit.stanceSave();
  assert.deepEqual(leavingSave, { shift: 'out' });
  leaving.unit.march();
  assert.equal(leaving.unit.phase, 'in');
  assert.ok(leaving.velocity.x < 0);
  leaving.unit.restoreStance(leavingSave);
  assert.equal(leaving.unit.phase, 'out');
  assert.ok(leaving.velocity.x > 0);

  const waiting = cyclingHowitzer('pause', 400);
  const waitingSave = waiting.unit.stanceSave();
  assert.deepEqual(waitingSave, { shift: 'pause', pause: 400 });
  waiting.unit.march();
  waiting.unit.restoreStance(waitingSave);
  assert.equal(waiting.unit.phase, 'pause');
  assert.equal(waiting.unit.pauseLeft, 400);
  assert.equal(waiting.velocity.x, 0);

  const old = cyclingHowitzer('out');
  old.unit.march();
  old.unit.restoreStance({});
  assert.equal(old.unit.phase, 'in');
  assert.ok(old.velocity.x < 0);
});

test('после загрузки САУ остаётся на сохранённом месте, как тяжёлый танк', () => {
  const x = Howitzer.holdX;
  const y = Howitzer.lanes[1];
  const ctx = howitzerSave(x, y);

  const spawned = EnemyFactory.create(0, { ...ctx, wave: 50 });
  assert.equal(spawned.x, Howitzer.offscreenX);

  const restored = EnemyFactory.restore('howitzer', ctx, 400, 1);
  assert.equal(restored.x, x);
  assert.equal(restored.y, y);
  assert.equal(restored.hp, 400);

  const debug = DebugEnemyFactory.restore('howitzer', howitzerSave(x, y), 350, 1);
  assert.equal(debug.x, x);
  assert.equal(debug.y, y);
  assert.equal(debug.hp, 350);
});

function effectsScene() {
  const scene = howitzerScene();
  const ruts = rutScene();
  const smoke = exhaustScene();
  const shape = () => ({
    setDepth() { return this; }, setBlendMode() { return this; }, setStrokeStyle() { return this; },
  });
  Object.assign(scene.add, ruts.add, smoke.add, { circle: shape, ellipse: shape });
  Object.assign(scene, {
    time: ruts.time, tweens: ruts.tweens, ribbons: ruts.ribbons, holds: ruts.holds,
    fades: ruts.fades, emitters: smoke.emitters, clips: [],
  });
  scene.textures.exists = key => !key.startsWith('howitzer');
  scene.registry.remove = key => scene.registry.delete(key);
  scene.sound = { add() {
    const clip = {
      play() { this.isPlaying = true; },
      pause() { this.isPaused = true; this.isPlaying = false; },
      resume() { this.isPaused = false; this.play(); },
      stop() { this.isPlaying = false; },
      destroy() { this.destroyed = true; },
    };
    scene.clips.push(clip);
    return clip;
  } };
  return scene;
}

function runningHowitzer(scene, x = Howitzer.holdX) {
  const unit = new Howitzer(scene, x, 292, 500, {}, Tank.aimPoint());
  unit.scaleX = unit.scaleY = Howitzer.placed.scale;
  unit.getBounds = () => ({ x, y: 192, width: 300, height: 100, bottom: 292 });
  unit.destroy = () => { unit.active = false; unit.emit('destroy'); };
  unit.restoreStance({ shift: 'pause', pause: 800 });
  return unit;
}

test('САУ на паузе сохраняет колеи, выхлоп и тот же клип мотора', t => {
  const scene = effectsScene();
  const fx = new HowitzerSounds(scene, { volume: 1, follow: () => () => {} });
  const unit = runningHowitzer(scene);
  unit.preUpdate(0, 16);
  const sizes = scene.ribbons.map(r => t.mock.method(r, 'setSize'));
  const engine = t.mock.method(fx, 'setEngine');
  scene.time.paused = true;
  fx.setPaused(true);
  for (let i = 1; i <= 60; i++) unit.preUpdate(i * 16, 16);
  assert.equal(scene.clips[0].isPaused, true);
  assert.equal(scene.emitters.length, 1);
  assert.equal(scene.ribbons.length, 2);
  assert.equal(unit.stanceSave().pause, 784);
  assert.equal(sizes.reduce((n, f) => n + f.mock.callCount(), 0), 0);
  assert.equal(engine.mock.callCount(), 0);
  scene.time.paused = false;
  fx.setPaused(false);
  assert.equal(scene.clips[0].isPlaying, true);
  unit.destroy();
  assert.ok(scene.clips[0].destroyed);
  assert.ok(scene.ribbons.every(r => !r.active));
  assert.equal(scene.emitters[0].active, false);
  fx.destroy();
});

test('гибель САУ оставляет колеи до конца горения остова', () => {
  const scene = effectsScene();
  const fx = new HowitzerSounds(scene, { volume: 1, follow: () => () => {} });
  const unit = runningHowitzer(scene);
  unit.preUpdate(0, 16);
  unit.hp = 0;
  unit.kill();
  assert.ok(scene.clips[0].destroyed);
  fx.destroy();
  assert.equal(scene.emitters[0].active, false);
  const fires = scene.emitters.filter(e => e.key !== 'spark').slice(1);
  assert.equal(fires.length, 6);
  assert.ok(fires.every(e => e.active));
  assert.ok(scene.ribbons.every(r => r.active));
  for (const timer of scene.holds.filter(h => h.delay === 5000)) timer.fire();
  assert.ok(fires.every(e => !e.active));
  const fades = scene.fades.filter(f => scene.ribbons.includes(f.targets));
  assert.equal(fades.length, 2);
  for (const fade of fades) fade.onComplete();
  assert.ok(scene.ribbons.every(r => !r.active));
});

test('перезапуск САУ снимает мотор, таймер остова и незавершённые твины колей', t => {
  const scene = effectsScene();
  const volume = { volume: 1, follow: () => () => {} };
  const cancel = t.mock.method(scene.tweens, 'killTweensOf');
  for (const stage of ['drive', 'burn', 'fade']) {
    const fx = new HowitzerSounds(scene, volume);
    const unit = runningHowitzer(scene);
    scene.events.once('shutdown', () => unit.destroy());
    scene.events.once('shutdown', () => fx.destroy());
    unit.preUpdate(0, 16);
    const clip = scene.clips.at(-1);
    assert.ok(clip.isPlaying);
    const start = scene.holds.length;
    if (stage !== 'drive') {
      unit.hp = 0;
      unit.kill();
    }
    const timer = scene.holds.slice(start).find(h => h.delay === Howitzer.wreckMs);
    if (stage === 'fade') timer.fire();
    scene.events.emit('shutdown');
    if (stage === 'burn') assert.ok(timer.removed);
    assert.ok(clip.destroyed);
    assert.equal(scene.registry.has('howitzerSounds'), false);
    assert.ok(scene.emitters.every(e => e.key === 'spark' || !e.active));
    assert.ok(scene.ribbons.every(r => !r.active));
    assert.equal(scene.events.listenerCount('postupdate'), 0);
    assert.equal(scene.events.listenerCount('shutdown'), 0);
  }
  assert.deepEqual(cancel.mock.calls.map(call => call.arguments[0]), scene.ribbons.slice(-2));
});
