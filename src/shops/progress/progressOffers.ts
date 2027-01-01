// Предложения за очки. Каждый уровень и каждый авторежим покупаются независимо от монет партии.

import { cooldownFor } from '@/abilities/cooldown';
import { artilleryRules as artillery } from '@/abilities/artillery/artilleryRules';
import { empRules as emp } from '@/abilities/emp/empRules';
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
import { pushRules } from '@/abilities/push/pushRules';
import { napalmRules } from '@/abilities/napalm/napalmRules';
import { RocketSalvo } from '@/entities/RocketSalvo';
import {
  absorbChanceFor,
  aimSpeedFor,
  blastRadiusFor,
  fireDelayFor,
  flightMsFor,
  knockbackPxFor,
  maxAbsorbChance,
  maxProgressAimSpeedLevel,
  maxProgressBlastLevel,
  maxProgressFlightLevel,
  maxProgressKnockbackLevel,
  maxProgressSpeedLevel,
  shellDamageFor,
} from '@/entities/tank/tankUpgrades';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import { GAME } from '@/gameConfig';
import type { SavedProgress } from '@/saves/ProgressSave';
import type { WavePurchases } from '../wave/WavePurchases';
import { levelOffer, onceOffer, type LevelOffer } from '../offer';

export type ProgressLevel = {
  [K in keyof SavedProgress]: SavedProgress[K] extends number ? K : never;
}[keyof SavedProgress] & Exclude<keyof SavedProgress, 'version' | 'score' | 'recordWave' | 'bestScore'>;

export type AutoMode = Exclude<Extract<keyof SavedProgress, `auto${string}`>, `${string}On`>;

const autoPrices = {
  autoFire: 5_000,
  autoAim: 50_000,
  autoShop: 50_000,
  autoArtillery: 20_000,
  autoMines: 20_000,
  autoIon: 20_000,
  autoWall: 20_000,
  autoBomber: 20_000,
  autoNuclear: 20_000,
  autoEmp: 20_000,
  autoPush: 20_000,
  autoNapalm: 20_000,
} satisfies Record<AutoMode, number>;

export function autoOffer(key: AutoMode, progress: Readonly<SavedProgress>) {
  return onceOffer(progress[key], autoPrices[key], progress.score);
}

// Карточки после поражения учитывают уровни прошедшей партии. Постройки вместе с ними не сохраняем.
export function defeatLevels(purchases: Readonly<WavePurchases>) {
  return {
    ionCooldownLevel: purchases.ionCooldownLevel,
    ionSweepLevel: purchases.ionSweepLevel,
    wallCooldownLevel: purchases.wallCooldownLevel,
    wallDurationLevel: purchases.wallDurationLevel,
    nuclearCooldownLevel: purchases.nuclearCooldownLevel,
    pushCooldownLevel: purchases.pushCooldownLevel,
    minesCooldownLevel: purchases.minesCooldownLevel,
    bomberCooldownLevel: purchases.bomberCooldownLevel,
  };
}

export type DefeatLevels = Readonly<ReturnType<typeof defeatLevels>>;

// Шаг кнопки берём с нулевого уровня: на потолке next уже равен current.
export function progressLevelStep(
  key: ProgressLevel,
  progress: Readonly<SavedProgress>,
  wave: DefeatLevels,
): number {
  const offer = progressUpgrade(key, { ...progress, [key]: 0 }, wave);
  return Math.abs(offer.next - offer.current);
}

export function progressUpgrade(
  key: ProgressLevel,
  progress: Readonly<SavedProgress>,
  wave: DefeatLevels,
): LevelOffer {
  const level = progress[key];
  function upgrade(first: number, effect: (n: number) => number, limit = Infinity) {
    const cost = first + Math.max(0, level) * first;
    return levelOffer(level, cost, progress.score, effect, limit);
  }

  switch (key) {
    case 'coins':
    case 'points':
      return upgrade(500, n => n);
    case 'damage':
      return upgrade(500, n => shellDamageFor(EnemyUnit.shellDamage, 0, n));
    case 'blast':
      return upgrade(500, n => blastRadiusFor(0, n), maxProgressBlastLevel);
    case 'speed':
      return upgrade(500, n => fireDelayFor(0, n), maxProgressSpeedLevel);
    case 'aimSpeed':
      return upgrade(500, n => aimSpeedFor(0, n), maxProgressAimSpeedLevel);
    case 'flight':
      return upgrade(500, n => flightMsFor(0, n), maxProgressFlightLevel);
    case 'knockback':
      return upgrade(300, n => knockbackPxFor(0, n), maxProgressKnockbackLevel);
    case 'absorb':
      return upgrade(1000, absorbChanceFor, maxAbsorbChance);
    case 'hp':
      return upgrade(1000, n => TankBaseHp.hpForLevel(n), TankBaseHp.maxLevel);
    case 'bullets':
      return upgrade(100, n => MachineGun.bulletCount(n), MachineGun.maxBulletLevel);
    case 'mgDamage':
      return upgrade(300, n => MachineGun.shop.damage + n);
    case 'mgSpeed':
      return upgrade(500, n => MachineGun.fireDelayFor(0, n), MachineGun.maxProgressSpeedLevel);
    case 'mgFlight':
      return upgrade(500, n => MachineGun.flightMsFor(0, n), MachineGun.maxProgressFlightLevel);
    case 'wireDamage':
      return upgrade(300, n => BarbedWire.shop.damage + n);
    case 'flameDamage':
      return upgrade(300, n => FlameTank.shop.streamDamage + n);
    case 'laserShots':
      return upgrade(500, n => LaserDefense.shotCount(n), LaserDefense.maxShotLevel);
    case 'laserCooldown':
      // У лазера две отдельные цены вместо обычного линейного роста.
      return levelOffer(level, level < 1 ? 5_000 : 50_000, progress.score, n => LaserDefense.fireIntervalFor(n));
    case 'salvoRockets':
      return upgrade(1000, n => RocketSalvo.rocketCount(n), RocketSalvo.maxRocketLevel);
    case 'salvoDamage':
      return upgrade(300, n => RocketSalvo.shop.damage + n);
    case 'artilleryShells':
      return upgrade(1000, n => artillery.shellCount(n), artillery.maxShellLevel());
    case 'artilleryDamage':
      return upgrade(300, n => artillery.shop.damage + n);
    case 'artilleryCooldown':
      // Артиллерия, напалм и ЭМИ показывают откат на старте следующей партии.
      return upgrade(500, n => cooldownFor(0, n, artillery));
    case 'ionDamage':
      return upgrade(300, n => IonCannon.shop.damage + n);
    case 'ionCooldown':
      return upgrade(500, n => IonCannon.cooldownFor(wave.ionCooldownLevel, n));
    case 'ionSweep':
      return upgrade(500, n => IonCannon.sweepFor(wave.ionSweepLevel, n));
    case 'ionWidth':
      return upgrade(3000, n => IonCannon.widthScale(n), IonCannon.maxProgressWidthLevel);
    case 'minesCount':
      return upgrade(1000, n => Mines.mineCount(n), Mines.maxMineLevel);
    case 'minesDamage':
      return upgrade(300, n => Mines.shop.damage + n);
    case 'minesCooldown':
      return upgrade(500, n => Mines.cooldownFor(wave.minesCooldownLevel, n));
    case 'napalmDamage':
      return upgrade(300, n => napalmRules.shop.damage + n);
    case 'napalmDuration':
      return upgrade(500, n => napalmRules.durationFor(0, n), napalmRules.maxProgressDurationLevel);
    case 'napalmWidth':
      return upgrade(500, n => napalmRules.columnsFor(GAME.width, n), napalmRules.maxProgressWidthLevel);
    case 'napalmCooldown':
      return upgrade(500, n => cooldownFor(0, n, napalmRules));
    case 'pushCooldown':
      return upgrade(500, n => cooldownFor(wave.pushCooldownLevel, n, pushRules));
    case 'nuclearCooldown':
      return upgrade(500, n => NuclearStrike.cooldownFor(wave.nuclearCooldownLevel, n));
    case 'wallDuration':
      return upgrade(2000, n => EnergyWall.durationFor(wave.wallDurationLevel, n));
    case 'wallCooldown':
      return upgrade(3000, n => EnergyWall.cooldownFor(wave.wallCooldownLevel, n));
    case 'bomberDamage':
      return upgrade(300, n => BomberStrike.shop.damage + n);
    case 'bomberCooldown':
      return upgrade(500, n => BomberStrike.cooldownFor(wave.bomberCooldownLevel, n));
    case 'empCooldown':
      return upgrade(500, n => cooldownFor(0, n, emp));
    case 'empStun':
      return upgrade(500, n => emp.stunFor(0, n), emp.maxProgressStunLevel());
  }
}
