// За монеты растёт только уровень партии. Бонусы меняют эффект и оставшийся до предела запас.

import { cooldownFor } from '@/abilities/cooldown';
import { artilleryRules as artillery } from '@/abilities/artillery/artilleryRules';
import { empRules as emp } from '@/abilities/emp/empRules';
import { pushRules } from '@/abilities/push/pushRules';
import { napalmRules } from '@/abilities/napalm/napalmRules';
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { BarbedWire } from '@/entities/BarbedWire';
import { FlameTank } from '@/entities/FlameTank';
import { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
import { NuclearStrike } from '@/abilities/nuclear/NuclearStrike';
import { RocketSalvo } from '@/entities/RocketSalvo';
import {
  aimSpeedFor,
  blastRadiusFor,
  fireDelayFor,
  flightMsFor,
  knockbackPxFor,
  maxFireRateLevel,
  maxShopAimSpeedLevel,
  maxShopBlastLevel,
  maxShopFlightLevel,
  maxShopKnockbackLevel,
  shellDamageFor,
} from '@/entities/tank/tankUpgrades';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { WavePurchases } from './WavePurchases';
import { levelOffer, onceOffer, type LevelOffer } from '../offer';

export type WaveLevel = Extract<keyof WavePurchases, `${string}Level`>;
export type Gear = Extract<keyof WavePurchases, `${string}Owned`>;

// Шаг кнопки берём с нулевого уровня: на потолке next уже равен current.
export function waveLevelStep(key: WaveLevel, bonus: CombatBonuses): number {
  const offer = waveUpgrade(key, new WavePurchases(), bonus, Number.POSITIVE_INFINITY);
  return Math.abs(offer.next - offer.current);
}

export function waveUpgrade(
  key: WaveLevel,
  shop: Readonly<WavePurchases>,
  bonus: CombatBonuses,
  coins: number,
): LevelOffer {
  const level = shop[key];
  function upgrade(first: number, effect: (n: number) => number, limit = Infinity, owned = true) {
    // Округление до множителя сложности. Третья цена при старте с 1000 равна 1322.
    const cost = Math.round(first * 1.15 ** Math.max(0, level));
    return levelOffer(level, cost, coins, effect, limit, !owned);
  }

  function damage(owned: boolean, base: number) {
    return upgrade(3, n => base + n, Infinity, owned);
  }

  switch (key) {
    case 'damageLevel':
      return upgrade(3, n => shellDamageFor(EnemyUnit.shellDamage, n, bonus.damage));
    case 'blastLevel':
      return upgrade(3, n => blastRadiusFor(n, bonus.blast), maxShopBlastLevel(bonus.blast));
    case 'fireRateLevel':
      return upgrade(3, n => fireDelayFor(n, bonus.speedLevel), maxFireRateLevel(bonus.speedLevel));
    case 'aimSpeedLevel':
      return upgrade(3, n => aimSpeedFor(n, bonus.aimSpeedLevel), maxShopAimSpeedLevel(bonus.aimSpeedLevel));
    case 'flightLevel':
      return upgrade(300, n => flightMsFor(n, bonus.flightLevel), maxShopFlightLevel(bonus.flightLevel));
    case 'knockbackLevel':
      return upgrade(100, n => knockbackPxFor(n, bonus.knockback), maxShopKnockbackLevel(bonus.knockback));
    case 'mgDamageLevel':
      return damage(shop.machineGunOwned, MachineGun.shop.damage + bonus.mgDamage);
    case 'mgFireRateLevel':
      return upgrade(3, n => MachineGun.fireDelayFor(n, bonus.mgSpeedLevel),
        MachineGun.maxFireRateLevel(bonus.mgSpeedLevel), shop.machineGunOwned);
    case 'mgFlightLevel':
      return upgrade(300, n => MachineGun.flightMsFor(n, bonus.mgFlightLevel),
        MachineGun.maxShopFlightLevel(bonus.mgFlightLevel), shop.machineGunOwned);
    case 'wireDamageLevel':
      return damage(shop.wireOwned, BarbedWire.shop.damage + bonus.wireDamage);
    case 'flameDamageLevel':
      return damage(shop.flameOwned, FlameTank.shop.streamDamage + bonus.flameDamage);
    case 'salvoDamageLevel':
      return damage(shop.salvoOwned, RocketSalvo.shop.damage + bonus.salvoDamage);
    case 'artilleryDamageLevel':
      return damage(shop.artilleryOwned, artillery.shop.damage + bonus.artilleryDamage);
    case 'ionDamageLevel':
      return damage(shop.ionOwned, IonCannon.shop.damage + bonus.ionDamage);
    case 'minesDamageLevel':
      return damage(shop.minesOwned, Mines.shop.damage + bonus.minesDamage);
    case 'bomberDamageLevel':
      return damage(shop.bomberOwned, BomberStrike.shop.damage + bonus.bomberDamage);
    case 'artilleryCooldownLevel':
      return upgrade(1000, n => cooldownFor(n, bonus.artilleryCooldownLevel, artillery),
        artillery.maxShopCooldownLevel(), shop.artilleryOwned);
    case 'ionCooldownLevel':
      return upgrade(1000, n => IonCannon.cooldownFor(n, bonus.ionCooldownLevel),
        IonCannon.maxShopCooldownLevel, shop.ionOwned);
    case 'ionSweepLevel':
      return upgrade(500, n => IonCannon.sweepFor(n, bonus.ionSweepLevel), IonCannon.maxShopSweepLevel, shop.ionOwned);
    case 'minesCooldownLevel':
      return upgrade(1000, n => Mines.cooldownFor(n, bonus.minesCooldownLevel),
        Mines.maxShopCooldownLevel, shop.minesOwned);
    case 'napalmDamageLevel':
      return damage(shop.napalmOwned, napalmRules.shop.damage + bonus.napalmDamage);
    case 'napalmDurationLevel':
      return upgrade(1000, n => napalmRules.durationFor(n, bonus.napalmDurationLevel),
        napalmRules.maxShopDurationLevel, shop.napalmOwned);
    case 'napalmCooldownLevel':
      return upgrade(1000, n => cooldownFor(n, bonus.napalmCooldownLevel, napalmRules),
        napalmRules.maxShopCooldownLevel(), shop.napalmOwned);
    case 'pushCooldownLevel':
      return upgrade(1000, n => cooldownFor(n, bonus.pushCooldownLevel, pushRules),
        pushRules.maxShopCooldownLevel(bonus.pushCooldownLevel), shop.pushOwned);
    case 'nuclearCooldownLevel':
      return upgrade(1000, n => NuclearStrike.cooldownFor(n, bonus.nuclearCooldownLevel),
        NuclearStrike.maxShopCooldownLevel(bonus.nuclearCooldownLevel), shop.nuclearOwned);
    case 'wallDurationLevel':
      return upgrade(500, n => EnergyWall.durationFor(n, bonus.wallDurationLevel),
        EnergyWall.maxShopDurationLevel, shop.wallOwned);
    case 'wallCooldownLevel':
      return upgrade(1000, n => EnergyWall.cooldownFor(n, bonus.wallCooldownLevel),
        EnergyWall.maxShopCooldownLevel, shop.wallOwned);
    case 'bomberCooldownLevel':
      return upgrade(1000, n => BomberStrike.cooldownFor(n, bonus.bomberCooldownLevel),
        BomberStrike.maxShopCooldownLevel, shop.bomberOwned);
    case 'empCooldownLevel':
      return upgrade(1000, n => cooldownFor(n, bonus.empCooldownLevel, emp), emp.maxShopCooldownLevel(), shop.empOwned);
    case 'empStunLevel':
      return upgrade(1000, n => emp.stunFor(n, bonus.empStunLevel), emp.maxShopStunLevel(), shop.empOwned);
  }
}

const equipment = {
  wireOwned: BarbedWire.shop,
  machineGunOwned: MachineGun.shop,
  laserOwned: LaserDefense.shop,
  flameOwned: FlameTank.shop,
  salvoOwned: RocketSalvo.shop,
  artilleryOwned: artillery.shop,
  ionOwned: IonCannon.shop,
  minesOwned: Mines.shop,
  nuclearOwned: NuclearStrike.shop,
  wallOwned: EnergyWall.shop,
  bomberOwned: BomberStrike.shop,
  empOwned: emp.shop,
  pushOwned: pushRules.shop,
  napalmOwned: napalmRules.shop,
} satisfies Record<Gear, { cost: number }>;

export function gearOffer(key: Gear, shop: Readonly<WavePurchases>, coins: number) {
  return onceOffer(shop[key], equipment[key].cost, coins);
}

// Разовая покупка показывает базовый урон с постоянной прибавкой. Уровни партии видны на соседних карточках.
export function gearStats(bonus: CombatBonuses) {
  const pastX = EnergyWall.outerFace(BarbedWire.bounds.face + EnergyWall.ahead);
  return {
    laserIntervalMs: bonus.laserIntervalMs,
    flameIntervalMs: FlameTank.shop.fireIntervalMs,
    rockets: bonus.salvoRockets,
    salvoSeconds: RocketSalvo.shop.fireIntervalMs / 1000,
    shells: bonus.artilleryShells,
    artilleryDamage: artillery.shop.damage + bonus.artilleryDamage,
    ionDamage: IonCannon.shop.damage + bonus.ionDamage,
    mines: bonus.mineCount,
    minesDamage: Mines.shop.damage + bonus.minesDamage,
    bombs: BomberStrike.impacts(pastX, 0).length,
    bomberDamage: BomberStrike.shop.damage + bonus.bomberDamage,
  };
}
