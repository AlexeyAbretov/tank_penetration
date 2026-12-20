// Загрузка текстур и создание иконок используют один список в игровом порядке.
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { Mines } from '@/abilities/mines/Mines';
import { NuclearStrike } from '@/abilities/nuclear/NuclearStrike';
import { artilleryRules } from '@/abilities/artillery/artilleryRules';
import { empRules } from '@/abilities/emp/empRules';
import { pushRules } from '@/abilities/push/pushRules';
import { napalmRules } from '@/abilities/napalm/napalmRules';
import { ABILITY_IDS, type AbilityId } from '@/abilities/abilityIds';
import { ArtilleryIcon } from './icons/ArtilleryIcon';
import { EmpIcon } from './icons/EmpIcon';
import { PushIcon } from './icons/PushIcon';
import { NapalmIcon } from './icons/NapalmIcon';

export type AbilityIconSpec = Readonly<{
  id: AbilityId;
  texture: string;
  cooldownMs: number;
  iconRadius: number;
  path: string;
}>;

const icons = {
  artillery: {
    texture: ArtilleryIcon.iconKey,
    cooldownMs: artilleryRules.cooldownMs,
    iconRadius: ArtilleryIcon.iconRadius,
    path: ArtilleryIcon.iconPath,
  },
  mines: {
    texture: Mines.iconKey,
    cooldownMs: Mines.shop.cooldownMs,
    iconRadius: Mines.iconRadius,
    path: Mines.iconPath,
  },
  nuclear: {
    texture: NuclearStrike.iconKey,
    cooldownMs: NuclearStrike.shop.cooldownMs,
    iconRadius: NuclearStrike.iconRadius,
    path: NuclearStrike.iconPath,
  },
  ion: {
    texture: IonCannon.iconKey,
    cooldownMs: IonCannon.shop.cooldownMs,
    iconRadius: IonCannon.iconRadius,
    path: IonCannon.iconPath,
  },
  wall: {
    texture: EnergyWall.iconKey,
    cooldownMs: EnergyWall.shop.cooldownMs,
    iconRadius: EnergyWall.iconRadius,
    path: EnergyWall.iconPath,
  },
  bomber: {
    texture: BomberStrike.iconKey,
    cooldownMs: BomberStrike.shop.cooldownMs,
    iconRadius: BomberStrike.iconRadius,
    path: BomberStrike.iconPath,
  },
  emp: {
    texture: EmpIcon.iconKey,
    cooldownMs: empRules.cooldownMs,
    iconRadius: EmpIcon.iconRadius,
    path: EmpIcon.iconPath,
  },
  push: {
    texture: PushIcon.iconKey,
    cooldownMs: pushRules.cooldownMs,
    iconRadius: PushIcon.iconRadius,
    path: PushIcon.iconPath,
  },
  napalm: {
    texture: NapalmIcon.iconKey,
    cooldownMs: napalmRules.cooldownMs,
    iconRadius: NapalmIcon.iconRadius,
    path: NapalmIcon.iconPath,
  },
} satisfies Record<AbilityId, Omit<AbilityIconSpec, 'id'>>;

export const abilityList: readonly AbilityIconSpec[] = ABILITY_IDS.map((id) => ({ id, ...icons[id] }));
