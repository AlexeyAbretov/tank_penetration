// Один граф модулей: иначе instanceof у AbilityAim не видит классы из отдельной загрузки.
export { AbilityAim } from '../../src/systems/combat/AbilityAim.ts';
export { Tank } from '../../src/entities/tank/Tank.ts';
export { Mines } from '../../src/abilities/mines/Mines.ts';
export { BarbedWire } from '../../src/entities/BarbedWire.ts';
export { ArtilleryAbility } from '../../src/abilities/artillery/ArtilleryAbility.ts';
export { AirShot } from '../../src/entities/projectiles/AirShot.ts';
export { PickupTruck } from '../../src/entities/enemies/pickup/PickupTruck.ts';
export { craterReach } from '../../src/gfx/craters.ts';
