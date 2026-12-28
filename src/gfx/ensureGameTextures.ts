// Прогрев текстур перед боем. Только здесь в gfx собраны вызовы классов сущностей.

import type Phaser from 'phaser';
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { BarbedWire } from '@/entities/BarbedWire';
import { FlameTank } from '@/entities/FlameTank';
import { LaserDefense } from '@/entities/LaserDefense';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { NuclearStrike } from '@/abilities/nuclear/NuclearStrike';
import { AssaultInfantry } from '@/entities/enemies/AssaultInfantry';
import { GunnerInfantry } from '@/entities/enemies/GunnerInfantry';
import { PickupTruck } from '@/entities/enemies/pickup/PickupTruck';
import { HeavyTank } from '@/entities/enemies/HeavyTank';
import { Btr } from '@/entities/enemies/Btr';
import { Howitzer } from '@/entities/enemies/Howitzer';
import { Helicopter } from '@/entities/enemies/Helicopter';
import { DroneCarrier } from '@/entities/enemies/DroneCarrier';
import { RocketBuggy } from '@/entities/enemies/RocketBuggy';
import { RocketInfantry } from '@/entities/enemies/RocketInfantry';
import { SuperSoldier } from '@/entities/enemies/SuperSoldier';
import { Rocket } from '@/entities/projectiles/Rocket';
import { ensureCoinMark } from './coinMark';
import { ensureScoreMark } from './scoreMark';
import { ensureCraters } from './craters';
import { createTextures } from './textures';
import { Muzzle } from './muzzle';

export function ensureGameTextures(scene: Phaser.Scene): void {
  createTextures(scene);
  ensureCraters(scene);
  ensureCoinMark(scene);
  ensureScoreMark(scene);

  Muzzle.ensureTextures(scene);
  MachineGun.ensureTextures(scene);
  LaserDefense.ensureTextures(scene);
  FlameTank.ensureTextures(scene);
  RocketSalvo.ensureTextures(scene);
  BarbedWire.ensureTextures(scene);
  BomberStrike.ensureTextures(scene);
  IonCannon.ensureTextures(scene);
  Mines.ensureTextures(scene);
  NuclearStrike.ensureTextures(scene);
  EnergyWall.ensureTextures(scene);
  AssaultInfantry.ensureTextures(scene);
  GunnerInfantry.ensureTextures(scene);
  RocketInfantry.ensureTextures(scene);
  SuperSoldier.ensureTextures(scene);
  Rocket.ensureTextures(scene);
  PickupTruck.ensureTextures(scene);
  RocketBuggy.ensureTextures(scene);
  Helicopter.ensureTextures(scene);
  DroneCarrier.ensureTextures(scene);
  HeavyTank.ensureTextures(scene);
  Btr.ensureTextures(scene);
  Howitzer.ensureTextures(scene);
}
