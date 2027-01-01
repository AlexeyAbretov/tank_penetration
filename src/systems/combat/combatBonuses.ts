// Постоянные прибавки одной партии. Покупки за очки изменят только следующий снимок.

import { artilleryRules } from '@/abilities/artillery/artilleryRules';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { absorbChanceFor } from '@/entities/tank/tankUpgrades';
import type { SavedProgress } from '@/saves/ProgressSave';

export type CombatBonuses = ReturnType<typeof combatBonuses>;

export function combatBonuses(progress: Readonly<SavedProgress>) {
  return Object.freeze({
    coins: progress.coins,
    points: progress.points,
    damage: progress.damage,
    blast: progress.blast,
    knockback: progress.knockback,
    absorbChance: absorbChanceFor(progress.absorb),
    speedLevel: progress.speed,
    flightLevel: progress.flight,
    // Старый снимок прогресса мог остаться без поля: башня тогда идёт с базовой скоростью.
    aimSpeedLevel: Number.isFinite(progress.aimSpeed) ? progress.aimSpeed : 0,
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
    artilleryShells: artilleryRules.shellCount(progress.artilleryShells),
    artilleryCooldownLevel: progress.artilleryCooldown,
    minesDamage: progress.minesDamage,
    mineCount: Mines.mineCount(progress.minesCount),
    minesCooldownLevel: progress.minesCooldown,
    nuclearCooldownLevel: progress.nuclearCooldown,
    pushCooldownLevel: progress.pushCooldown,
    napalmCooldownLevel: progress.napalmCooldown,
    napalmWidthLevel: progress.napalmWidth,
    napalmDurationLevel: progress.napalmDuration,
    napalmDamage: progress.napalmDamage,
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
