// Картинки поля, врагов и вооружения загружаются до начала первой партии.

import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { BarbedWire } from '@/entities/BarbedWire';
import { FlameTank } from '@/entities/FlameTank';
import { LaserDefense } from '@/entities/LaserDefense';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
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
import { Tank } from '@/entities/tank/Tank';
import { EmpFlash } from '@/abilities/emp/EmpFlash';
import { preloadAirBurst } from '@/gfx/airBurst';
import { preloadBattlefield } from '@/gfx/battlefield';
import { preloadCampfire, preloadFlameStream, preloadScorchedEarth } from '@/gfx/flame';
import { preloadBombBoom } from '@/gfx/bombBoom';
import { preloadBoom } from '@/gfx/boom';
import { preloadShellBurst } from '@/gfx/shellBurst';
import { preloadCraters } from '@/gfx/craters';
import { preloadNuke } from '@/gfx/nuke';
import { preloadCoinMark } from '@/gfx/coinMark';
import { preloadScoreMark } from '@/gfx/scoreMark';
import { preloadSpecializationIcons } from '@/gfx/specializationIcons';
import { preloadTankBoom } from '@/gfx/tankBoom';

// Картинки живут у сущностей и способностей. Здесь только собираем их в один вызов для GameScene.
export const preloadImages = (scene: Phaser.Scene) => {
  preloadBattlefield(scene);
  scene.load.image('menuBackdrop', 'assets/field/menu-backdrop.png');
  
  Tank.preload(scene);
  BarbedWire.preload(scene);
  preloadCraters(scene);
  MachineGun.preload(scene);
  LaserDefense.preload(scene);
  FlameTank.preload(scene);
  RocketSalvo.preload(scene);

  NuclearStrike.preload(scene);
  Mines.preload(scene);
  BomberStrike.preload(scene);
  IonCannon.preload(scene);
  EnergyWall.preload(scene);
  EmpFlash.preload(scene);
  
  AssaultInfantry.preload(scene);
  GunnerInfantry.preload(scene);
  PickupTruck.preload(scene);
  RocketBuggy.preload(scene);
  Helicopter.preload(scene);
  DroneCarrier.preload(scene);
  RocketInfantry.preload(scene);
  SuperSoldier.preload(scene);
  HeavyTank.preload(scene);
  Btr.preload(scene);
  Howitzer.preload(scene);
  preloadTankBoom(scene);
  preloadNuke(scene);
  preloadBoom(scene);
  preloadShellBurst(scene);
  preloadBombBoom(scene);
  preloadCampfire(scene);
  preloadFlameStream(scene);
  preloadScorchedEarth(scene);
  preloadAirBurst(scene);
  preloadCoinMark(scene);
  preloadScoreMark(scene);
  preloadSpecializationIcons(scene);
};
