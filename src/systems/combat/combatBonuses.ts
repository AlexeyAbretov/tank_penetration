// Постоянные прибавки одной партии. Покупки за очки изменят только следующий снимок.

import { ArtilleryStrikeAbilityConfig } from '@/abilities/ArtilleryStrikeAbility/ArtilleryStrikeAbilityConfig';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/entities/Mines';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { Tank } from '@/entities/Tank/Tank';
import type { SavedProgress } from '@/saves/ProgressSave';

export type CombatBonuses = ReturnType<typeof combatBonuses>;

export function combatBonuses(progress: Readonly<SavedProgress>) {
  return Object.freeze({
    coins: progress.coins,
    points: progress.points,
    damage: progress.damage,
    blast: progress.blast,
    knockback: progress.knockback,
    pierce: progress.pierce,
    absorbChance: Tank.absorbChanceFor(progress.absorb),
    speedLevel: progress.speed,
    flightLevel: progress.flight,
    mgDamage: progress.mgDamage,
    mgBullets: MachineGun.bulletCount(progress.bullets),
    mgSpeedLevel: progress.mgSpeed,
    mgFlightLevel: progress.mgFlight,
    laserShots: LaserDefense.shotCount(progress.laserShots),
    laserIntervalMs: LaserDefense.fireIntervalFor(progress.laserCooldown),
    wireDamage: progress.wireDamage,
    flameDamage: progress.flameDamage,
    salvoDamage: progress.salvoDamage,
    salvoRockets: RocketSalvo.rocketCount(progress.salvoRockets),
    artilleryDamage: progress.artilleryDamage,
    artilleryShells: ArtilleryStrikeAbilityConfig.shellCount(progress.artilleryShells),
    artilleryCooldownLevel: progress.artilleryCooldown,
    minesDamage: progress.minesDamage,
    mineCount: Mines.mineCount(progress.minesCount),
    minesCooldownLevel: progress.minesCooldown,
    nuclearCooldownLevel: progress.nuclearCooldown,
    ionDamage: progress.ionDamage,
    ionCooldownLevel: progress.ionCooldown,
    ionSweepLevel: progress.ionSweep,
    ionWidthLevel: progress.ionWidth,
    wallDurationLevel: progress.wallDuration,
    wallCooldownLevel: progress.wallCooldown,
    bomberDamage: progress.bomberDamage,
    bomberCooldownLevel: progress.bomberCooldown,
    empCooldownLevel: progress.empCooldown,
    empStunLevel: progress.empStun,
  });
}
