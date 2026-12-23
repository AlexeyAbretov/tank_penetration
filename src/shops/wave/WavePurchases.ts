// Покупки одной партии. Магазин меняет их на месте, бой видит новые уровни и постройки сразу.

import { ownedAbilityOrder, type AbilityId } from '@/abilities/abilityIds';
import type { BarbedWire } from '@/entities/BarbedWire';
import type { FlameTank } from '@/entities/FlameTank';
import type { LaserDefense } from '@/entities/LaserDefense';
import type { MachineGun } from '@/entities/MachineGun';
import type { RocketSalvo } from '@/entities/RocketSalvo';

export class WavePurchases {
  blastLevel = 0;
  damageLevel = 0;
  fireRateLevel = 0;
  flightLevel = 0;
  knockbackLevel = 0;
  aimSpeedLevel = 0;
  get wireOwned(): boolean { return this.wire !== undefined; }
  wire: BarbedWire | undefined = undefined;
  get machineGunOwned(): boolean { return this.machineGun !== undefined; }
  machineGun: MachineGun | undefined = undefined;
  get laserOwned(): boolean { return this.laser !== undefined; }
  laser: LaserDefense | undefined = undefined;
  get flameOwned(): boolean { return this.flame !== undefined; }
  flame: FlameTank | undefined = undefined;
  get salvoOwned(): boolean { return this.salvo !== undefined; }
  salvo: RocketSalvo | undefined = undefined;
  artilleryOwned = false;
  artilleryCooldownLevel = 0;
  ionOwned = false;
  ionCooldownLevel = 0;
  ionSweepLevel = 0;
  minesOwned = false;
  minesCooldownLevel = 0;
  nuclearOwned = false;
  nuclearCooldownLevel = 0;
  wallOwned = false;
  wallDurationLevel = 0;
  wallCooldownLevel = 0;
  mgDamageLevel = 0;
  mgFireRateLevel = 0;
  mgFlightLevel = 0;
  wireDamageLevel = 0;
  flameDamageLevel = 0;
  salvoDamageLevel = 0;
  artilleryDamageLevel = 0;
  ionDamageLevel = 0;
  minesDamageLevel = 0;
  bomberOwned = false;
  bomberCooldownLevel = 0;
  bomberDamageLevel = 0;
  empOwned = false;
  empCooldownLevel = 0;
  empStunLevel = 0;
  pushOwned = false;
  pushCooldownLevel = 0;
  napalmOwned = false;
  napalmCooldownLevel = 0;
  napalmDurationLevel = 0;
  napalmDamageLevel = 0;
  // Порядок первой покупки. Клавиши и ряд иконок читают его, а не ABILITY_IDS.
  abilityOrder: AbilityId[] = [];

  rememberAbility(id: AbilityId): void {
    if (!this.abilityOrder.includes(id)) {
      this.abilityOrder.push(id);
    }
  }

  ownedAbilities(): AbilityId[] {
    return ownedAbilityOrder((id) => this[`${id}Owned`], this.abilityOrder);
  }
}
