// Остов босса садится в размер живого корпуса: иначе сгоревшая машина крупнее той, что ехала.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { HeavyTank } = await load('./src/entities/enemies/HeavyTank.ts');
const { Btr } = await load('./src/entities/enemies/Btr.ts');
const { DroneCarrier } = await load('./src/entities/enemies/DroneCarrier.ts');

function seat(Unit) {
  const unit = Object.create(Unit.prototype);
  unit.setOrigin = function setOrigin(x, y) {
    this.originX = x;
    this.originY = y;
    return this;
  };
  unit.setScale = function setScale(scale) {
    this.scaleX = scale;
    this.scaleY = scale;
    return this;
  };
  unit.seatWreck();
  return unit;
}

test('остов тяжёлого танка садится в длину живого корпуса и на ту же гусеницу', () => {
  const unit = seat(HeavyTank);
  assert.equal(unit.originX, HeavyTank.wreckFit.originX);
  assert.equal(unit.originY, HeavyTank.wreckFit.originY);
  assert.equal(unit.scaleX, HeavyTank.placed.scale * HeavyTank.wreckFit.scale);
  assert.equal(HeavyTank.wreckFit.scale, 193 / 202);
});

test('остов БТР садится в длину живого корпуса и на те же шины', () => {
  const unit = seat(Btr);
  assert.equal(unit.originX, Btr.wreckFit.originX);
  assert.equal(unit.originY, Btr.wreckFit.originY);
  assert.equal(unit.scaleX, Btr.scale * Btr.wreckFit.scale);
  assert.equal(Btr.wreckFit.scale, 194 / 224);
});

test('остов дрономатки садится в длину живого корпуса на ту же тень', () => {
  const unit = seat(DroneCarrier);
  assert.equal(unit.originX, DroneCarrier.wreckFit.originX);
  assert.equal(unit.originY, DroneCarrier.wreckFit.originY);
  assert.equal(unit.scaleX, DroneCarrier.placed.scale * DroneCarrier.wreckFit.scale);
  assert.equal(DroneCarrier.wreckFit.scale, 199 / 237);
});
