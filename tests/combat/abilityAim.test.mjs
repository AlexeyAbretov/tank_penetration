// Выбор целей способностей и пороги автопуска без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const {
  AbilityAim, Tank, Mines, BarbedWire, ArtilleryAbility, AirShot, PickupTruck, craterReach,
} = await load('./tests/combat/abilityAimLoad.mjs');

function unit({
  x = 500,
  y = 300,
  hp = 10,
  takesOther = true,
  bossPhase,
  active = true,
  outOfCombat = false,
} = {}) {
  return {
    x, y, hp, active, outOfCombat, bossPhase,
    displayWidth: 30, displayHeight: 40, originX: 0.5, originY: 1,
    scaleX: 1, displayOriginX: 15,
    body: { offset: { x: 0 }, sourceWidth: 30 },
    takes: (kind) => (kind === 'other' ? takesOther : true),
    hitCenter() { return { x: this.x, y: this.y - 16 }; },
    hitRect() { return null; },
    ionSole: () => null,
  };
}

function aim({
  units = [],
  shots = [],
  wire = false,
  health = 1,
  falling = false,
  tankX = 80,
} = {}) {
  return new AbilityAim(
    { x: tankX },
    { getChildren: () => units },
    { getChildren: () => shots },
    { wire, wireOwned: wire },
    { ionWidthLevel: 0 },
    { baseHealthRatio: () => health },
    () => falling,
  );
}

test('мина не садится на корпус танка, проволока закрывает свою полосу только после покупки', () => {
  const tankX = 80;
  const bare = aim({ tankX }).mineKeepOut();
  const hull = Tank.hullBox();
  const pad = Mines.footprint;
  const left = tankX + hull.x;
  assert.equal(bare.length, 1);
  assert.deepEqual(bare[0], {
    minX: left - pad,
    maxX: left + hull.w + pad,
    minY: Mines.field.minY,
    maxY: Mines.field.maxY,
  });

  const wired = aim({ tankX, wire: true }).mineKeepOut();
  assert.equal(wired.length, 2);
  assert.deepEqual(wired[1], {
    minX: BarbedWire.bounds.x - pad,
    maxX: Math.ceil(BarbedWire.bounds.face + craterReach()),
    minY: BarbedWire.bounds.top - pad,
    maxY: BarbedWire.bounds.bottom + pad,
  });
});

test('мина считает касание по ширине корпуса, выбывший враг заряд не подрывает', () => {
  const standing = unit({ x: 400, y: 300 });
  const gone = unit({ x: 400, y: 300, outOfCombat: true });
  const far = unit({ x: 700, y: 300 });
  assert.equal(aim({ units: [standing] }).stepsOn({ x: 400, y: 300 }), true);
  assert.equal(aim({ units: [gone] }).stepsOn({ x: 400, y: 300 }), false);
  assert.equal(aim({ units: [far] }).stepsOn({ x: 400, y: 300 }), false);
});

test('автобомба ждёт двадцатерых, при низком здоровье базы — пятерых или босса', () => {
  const crowd = Array.from({ length: 19 }, (_, i) => unit({ x: 400 + i }));
  assert.equal(aim({ units: crowd }).shouldDropNuclear(), false);
  crowd.push(unit({ x: 500 }));
  assert.equal(aim({ units: crowd }).shouldDropNuclear(), true);

  const few = Array.from({ length: 4 }, (_, i) => unit({ x: 400 + i }));
  assert.equal(aim({ units: few, health: 0.29 }).shouldDropNuclear(), false);
  few.push(unit({ x: 500 }));
  assert.equal(aim({ units: few, health: 0.29 }).shouldDropNuclear(), true);
  assert.equal(aim({ units: [unit({ bossPhase: 'idle' })], health: 0.29 }).shouldDropNuclear(), true);
});

test('авто-ЭМИ ждёт десятерых, атаку босса или три летящих выстрела и молчит пока падает бомба', () => {
  const nine = Array.from({ length: 9 }, (_, i) => unit({ x: 400 + i }));
  assert.equal(aim({ units: nine }).shouldPulseEmp(), false);
  nine.push(unit({ x: 500 }));
  assert.equal(aim({ units: nine }).shouldPulseEmp(), true);
  assert.equal(aim({ units: nine, falling: true }).shouldPulseEmp(), false);
  assert.equal(aim({ units: [unit({ bossPhase: 'attack' })] }).shouldPulseEmp(), true);

  const flying = (bounced) => Object.assign(Object.create(AirShot.prototype), {
    active: true,
    hasBounced: () => bounced,
  });
  assert.equal(aim({ shots: [flying(false), flying(false)] }).shouldPulseEmp(), false);
  assert.equal(aim({ shots: [flying(false), flying(false), flying(true)] }).shouldPulseEmp(), false);
  assert.equal(aim({ shots: [flying(false), flying(false), flying(false)] }).shouldPulseEmp(), true);
});

test('автоартиллерия считает наземных в полосе удара и не берёт воздух', () => {
  const minX = Math.ceil(BarbedWire.bounds.face + craterReach());
  const y = (ArtilleryAbility.field.minY + ArtilleryAbility.field.maxY) / 2;
  const two = [unit({ x: minX + 10, y }), unit({ x: minX + 40, y })];
  assert.equal(aim({ units: two }).shouldFireArtillery(), false);
  two.push(unit({ x: minX + 70, y }));
  assert.equal(aim({ units: two }).shouldFireArtillery(), true);
  assert.equal(aim({
    units: [unit({ x: minX + 10, y, takesOther: false }), unit({ x: minX + 40, y, takesOther: false }), unit({ x: minX + 70, y, takesOther: false })],
  }).shouldFireArtillery(), false);
  assert.equal(aim({ units: two, falling: true }).shouldFireArtillery(), false);
});

test('автолуч ждёт двоих живых или тяжёлую машину', () => {
  assert.equal(aim({ units: [unit()] }).shouldFireIon(), false);
  assert.equal(aim({ units: [unit({ x: 400 }), unit({ x: 500 })] }).shouldFireIon(), true);
  const truck = Object.assign(Object.create(PickupTruck.prototype), unit());
  assert.equal(aim({ units: [truck] }).shouldFireIon(), true);
});

test('автопролёт ждёт плотную наземную линию и не считает воздух', () => {
  const line = [unit({ y: 300 }), unit({ x: 520, y: 300 }), unit({ x: 540, y: 300 })];
  assert.equal(aim({ units: line }).shouldFlyBomber(), true);
  assert.equal(aim({
    units: [
      unit({ y: 300, takesOther: false }),
      unit({ x: 520, y: 300, takesOther: false }),
      unit({ x: 540, y: 300, takesOther: false }),
    ],
  }).shouldFlyBomber(), false);
});
