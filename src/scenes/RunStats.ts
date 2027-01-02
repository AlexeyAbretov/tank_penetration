// Учёт одной партии. Бой сообщает события, снимок пишет те же числа,
// RunResultController запрашивает отчёт для просмотра или записи. Окно эти формулы не считает.

import type { AbilityId } from '@/abilities/abilityIds';
import { emptyRunStats, readRunStats } from '@/saves/runStatsSave';
import type { SpecializationId } from '@/specializations/specializationIds';
import type { CombatStats, AirTarget } from '@/systems/combat/CombatStats';
import type { EnemySaveKind } from '@/types/EnemySave';
import type {
  AbilityStatSave,
  BaseHitKind,
  DamageSource,
  DefeatReport,
  LastHitSave,
  PreviousRunSave,
  RunBuildSlot,
  RunStatsSave,
} from '@/types/RunReport';

const ABILITY_SOURCE: Partial<Record<DamageSource, AbilityId>> = {
  artillery: 'artillery',
  ion: 'ion',
  mines: 'mines',
  nuclear: 'nuclear',
  bomber: 'bomber',
  napalm: 'napalm',
};

export class RunStats implements CombatStats {
  private data: RunStatsSave = emptyRunStats();

  restore(saved: unknown): void {
    this.data = readRunStats(saved);
  }

  capture(): RunStatsSave {
    return structuredClone(this.data);
  }

  addFightMs(delta: number): void {
    if (delta > 0) {
      this.data.fightMs += delta;
    }
  }

  noteWaveCleared(): void {
    this.data.clearedWaves += 1;
  }

  // Сброс слотов меняет сборку, но не историю партии.
  noteSpecialization(id: SpecializationId): void {
    switch (id) {
      case 'incendiary': this.data.hadIncendiary = true; break;
      case 'crit': this.data.hadCrit = true; break;
      case 'armorPiercing': this.data.hadPierce = true; break;
      case 'doubleShot': this.data.hadDouble = true; break;
      case 'cassette': this.data.hadCassette = true; break;
    }
  }

  noteMachineGun(): void {
    this.data.mgOwned = true;
  }

  noteDamage(source: DamageSource, dealt: number, killed: boolean, kind: EnemySaveKind | null): void {
    if (!(dealt > 0) && !killed) {
      return;
    }
    if (dealt > 0) {
      this.data.damageBySource[source] += dealt;
    }
    const ability = ABILITY_SOURCE[source];
    if (ability) {
      const row = this.data.abilities[ability];
      if (dealt > 0) {
        row.damage += dealt;
      }
      if (killed) {
        row.kills += 1;
      }
    }
    if (killed) {
      this.noteKill(kind);
    }
  }

  noteKill(kind: EnemySaveKind | null): void {
    this.data.kills += 1;
    if (kind) {
      this.data.killsByKind[kind] += 1;
    }
  }

  noteTankShot(flags: { second: boolean; crit: boolean; pierce: boolean }): void {
    this.data.tank.shots += 1;
    if (flags.second) {
      this.data.tank.seconds += 1;
    }
    if (flags.crit) {
      this.data.tank.crits += 1;
    }
    if (flags.pierce) {
      this.data.tank.pierces += 1;
    }
  }

  noteTankHit(): void {
    this.data.tank.hits += 1;
  }

  noteTankMiss(): void {
    this.data.tank.misses += 1;
  }

  noteCassetteSplit(): void {
    this.data.tank.splits += 1;
  }

  noteMgShot(): void {
    this.data.mgShots += 1;
  }

  noteMgHit(): void {
    this.data.mgHits += 1;
  }

  noteBaseHit(kind: BaseHitKind, amount: number): void {
    if (!(amount > 0)) {
      return;
    }
    const row = this.data.baseHits[kind];
    row.damage += amount;
    row.hits += 1;
    this.data.lastHit = { source: kind, amount };
  }

  noteAbsorb(amount: number): void {
    if (amount > 0) {
      this.data.absorbed += amount;
    }
  }

  noteRicochet(): void {
    this.data.ricocheted += 1;
  }

  noteWallBlock(): void {
    this.data.wallBlocked += 1;
    this.data.abilities.wall.blocked += 1;
  }

  noteAirDown(target: AirTarget): void {
    if (target === 'rocket') {
      this.data.airRockets += 1;
    } else {
      this.data.airDrones += 1;
    }
  }

  noteAbilityLaunch(id: AbilityId): void {
    this.data.abilities[id].launches += 1;
  }

  noteEmp(stunned: number, rockets: number, drones: number): void {
    const row = this.data.abilities.emp;
    row.stunned += Math.max(0, stunned);
    row.rockets += Math.max(0, rockets);
    row.drones += Math.max(0, drones);
  }

  notePush(count: number): void {
    this.data.abilities.push.pushed += Math.max(0, count);
  }

  noteWallRaise(): void {
    this.data.abilities.wall.launches += 1;
  }

  noteLaserBurst(): void {
    this.data.laserBursts += 1;
  }

  noteLaserDown(target: AirTarget): void {
    if (target === 'rocket') {
      this.data.laserRockets += 1;
    } else {
      this.data.laserDrones += 1;
    }
    this.noteAirDown(target);
  }

  snapshot(): RunStatsSave {
    return this.capture();
  }

  buildReport(input: {
    victory: boolean;
    forfeit: boolean;
    difficulty: string;
    wave: number;
    score: number;
    coins: number;
    hp: number;
    recordWave: number;
    bestScore: number;
    build: RunBuildSlot[];
    ownedAbilities: AbilityId[];
    laserOwned: boolean;
    previous: PreviousRunSave | null;
  }): DefeatReport {
    const stats = this.capture();
    const clearedWaves = input.victory ? input.wave : stats.clearedWaves;
    const beatWaveRecord = input.wave > input.recordWave;
    const beatScoreRecord = input.score > input.bestScore;
    const lastHit: LastHitSave | null =
      input.victory || input.forfeit ? null : stats.lastHit;
    return {
      victory: input.victory,
      forfeit: input.forfeit,
      difficulty: input.difficulty,
      wave: input.wave,
      clearedWaves,
      fightMs: stats.fightMs,
      kills: stats.kills,
      score: input.score,
      coins: input.coins,
      hp: input.hp,
      recordWave: Math.max(input.recordWave, input.wave),
      bestScore: Math.max(input.bestScore, input.score),
      beatWaveRecord,
      beatScoreRecord,
      lastHit,
      killsByKind: stats.killsByKind,
      damageBySource: stats.damageBySource,
      tank: stats.tank,
      mgShots: stats.mgShots,
      mgHits: stats.mgHits,
      mgOwned: stats.mgOwned,
      baseHits: stats.baseHits,
      absorbed: stats.absorbed,
      ricocheted: stats.ricocheted,
      wallBlocked: stats.wallBlocked,
      airRockets: stats.airRockets,
      airDrones: stats.airDrones,
      abilities: stats.abilities,
      ownedAbilities: [...input.ownedAbilities],
      laserOwned: input.laserOwned,
      laserBursts: stats.laserBursts,
      laserRockets: stats.laserRockets,
      laserDrones: stats.laserDrones,
      build: input.build.map((slot) => ({ ...slot })),
      previous: input.previous ? { ...input.previous } : null,
      hadIncendiary: stats.hadIncendiary,
      hadCrit: stats.hadCrit,
      hadPierce: stats.hadPierce,
      hadDouble: stats.hadDouble,
      hadCassette: stats.hadCassette,
    };
  }
}

export function abilityRow(stats: RunStatsSave, id: AbilityId): AbilityStatSave {
  return stats.abilities[id];
}
