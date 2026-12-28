// Счётчики одной партии и готовый отчёт после гибели. Сохранения читают эти поля,
// бой только прибавляет уже случившиеся события.

import { ABILITY_IDS, type AbilityId } from '@/abilities/abilityIds';
import { ENEMY_KINDS, type EnemySaveKind } from '@/types/EnemySave';
import { SPECIALIZATION_IDS, type SpecializationId } from '@/specializations/specializationIds';
import { requiredInt, requiredNumber } from './requiredInt';

export const DAMAGE_SOURCES = [
  'tank',
  'incendiary',
  'mg',
  'flame',
  'salvo',
  'wire',
  'ricochet',
  'artillery',
  'ion',
  'mines',
  'nuclear',
  'bomber',
  'napalm',
] as const;
export type DamageSource = (typeof DAMAGE_SOURCES)[number];

export const BASE_HIT_KINDS = ['assault', 'bullet', 'rocket', 'heavy', 'howitzer', 'drone'] as const;
export type BaseHitKind = (typeof BASE_HIT_KINDS)[number];

export type BaseHitSave = {
  damage: number;
  hits: number;
};

export type TankShotSave = {
  shots: number;
  hits: number;
  misses: number;
  crits: number;
  pierces: number;
  seconds: number;
  splits: number;
};

export type AbilityStatSave = {
  launches: number;
  damage: number;
  kills: number;
  stunned: number;
  rockets: number;
  drones: number;
  pushed: number;
  blocked: number;
};

export type LastHitSave = {
  source: BaseHitKind;
  amount: number;
};

export type RunStatsSave = {
  fightMs: number;
  clearedWaves: number;
  kills: number;
  killsByKind: Record<EnemySaveKind, number>;
  damageBySource: Record<DamageSource, number>;
  tank: TankShotSave;
  mgShots: number;
  mgHits: number;
  baseHits: Record<BaseHitKind, BaseHitSave>;
  absorbed: number;
  ricocheted: number;
  wallBlocked: number;
  airRockets: number;
  airDrones: number;
  abilities: Record<AbilityId, AbilityStatSave>;
  laserBursts: number;
  laserRockets: number;
  laserDrones: number;
  lastHit: LastHitSave | null;
  hadIncendiary: boolean;
  hadCrit: boolean;
  hadPierce: boolean;
  hadDouble: boolean;
  hadCassette: boolean;
  mgOwned: boolean;
};

export type RunBuildSlot = {
  id: SpecializationId;
  rank: number;
};

export type PreviousRunSave = {
  wave: number;
  fightMs: number;
  kills: number;
  score: number;
};

export type DefeatReport = {
  victory: boolean;
  forfeit: boolean;
  difficulty: string;
  wave: number;
  clearedWaves: number;
  fightMs: number;
  kills: number;
  score: number;
  coins: number;
  hp: number;
  recordWave: number;
  bestScore: number;
  beatWaveRecord: boolean;
  beatScoreRecord: boolean;
  lastHit: LastHitSave | null;
  killsByKind: Record<EnemySaveKind, number>;
  damageBySource: Record<DamageSource, number>;
  tank: TankShotSave;
  mgShots: number;
  mgHits: number;
  mgOwned: boolean;
  baseHits: Record<BaseHitKind, BaseHitSave>;
  absorbed: number;
  ricocheted: number;
  wallBlocked: number;
  airRockets: number;
  airDrones: number;
  abilities: Record<AbilityId, AbilityStatSave>;
  ownedAbilities: AbilityId[];
  laserOwned: boolean;
  laserBursts: number;
  laserRockets: number;
  laserDrones: number;
  build: RunBuildSlot[];
  previous: PreviousRunSave | null;
  hadIncendiary: boolean;
  hadCrit: boolean;
  hadPierce: boolean;
  hadDouble: boolean;
  hadCassette: boolean;
};

const COUNT_MAX = 1_000_000_000;
const TIME_MAX = 1_000_000_000;
const AMOUNT_MAX = 1_000_000_000;

export function emptyAbilityStat(): AbilityStatSave {
  return {
    launches: 0,
    damage: 0,
    kills: 0,
    stunned: 0,
    rockets: 0,
    drones: 0,
    pushed: 0,
    blocked: 0,
  };
}

export function emptyRunStats(): RunStatsSave {
  return {
    fightMs: 0,
    clearedWaves: 0,
    kills: 0,
    killsByKind: zeroKinds(),
    damageBySource: zeroSources(),
    tank: { shots: 0, hits: 0, misses: 0, crits: 0, pierces: 0, seconds: 0, splits: 0 },
    mgShots: 0,
    mgHits: 0,
    baseHits: zeroBaseHits(),
    absorbed: 0,
    ricocheted: 0,
    wallBlocked: 0,
    airRockets: 0,
    airDrones: 0,
    abilities: zeroAbilities(),
    laserBursts: 0,
    laserRockets: 0,
    laserDrones: 0,
    lastHit: null,
    hadIncendiary: false,
    hadCrit: false,
    hadPierce: false,
    hadDouble: false,
    hadCassette: false,
    mgOwned: false,
  };
}

export function readRunStats(value: unknown): RunStatsSave {
  const empty = emptyRunStats();
  if (!isRecord(value)) {
    return empty;
  }
  return {
    fightMs: count(value.fightMs, TIME_MAX),
    clearedWaves: count(value.clearedWaves, 10_000),
    kills: count(value.kills, COUNT_MAX),
    killsByKind: readKinds(value.killsByKind),
    damageBySource: readSources(value.damageBySource),
    tank: readTank(value.tank),
    mgShots: count(value.mgShots, COUNT_MAX),
    mgHits: count(value.mgHits, COUNT_MAX),
    baseHits: readBaseHits(value.baseHits),
    absorbed: amount(value.absorbed),
    ricocheted: count(value.ricocheted, COUNT_MAX),
    wallBlocked: count(value.wallBlocked, COUNT_MAX),
    airRockets: count(value.airRockets, COUNT_MAX),
    airDrones: count(value.airDrones, COUNT_MAX),
    abilities: readAbilities(value.abilities),
    laserBursts: count(value.laserBursts, COUNT_MAX),
    laserRockets: count(value.laserRockets, COUNT_MAX),
    laserDrones: count(value.laserDrones, COUNT_MAX),
    lastHit: readLastHit(value.lastHit),
    hadIncendiary: value.hadIncendiary === true,
    hadCrit: value.hadCrit === true,
    hadPierce: value.hadPierce === true,
    hadDouble: value.hadDouble === true,
    hadCassette: value.hadCassette === true,
    mgOwned: value.mgOwned === true,
  };
}

export function readDefeatReport(value: unknown): DefeatReport | null {
  if (!isRecord(value)) {
    return null;
  }
  const wave = requiredInt(value.wave, 1, 10_000);
  const score = requiredNumber(value.score, 0, AMOUNT_MAX);
  if (wave === null || score === null) {
    return null;
  }
  const stats = readRunStats(value);
  return {
    victory: value.victory === true,
    forfeit: value.forfeit === true,
    difficulty: typeof value.difficulty === 'string' ? value.difficulty : 'normal',
    wave,
    clearedWaves: stats.clearedWaves,
    fightMs: stats.fightMs,
    kills: stats.kills,
    score,
    coins: amount(value.coins),
    hp: amount(value.hp),
    recordWave: count(value.recordWave, 10_000),
    bestScore: amount(value.bestScore),
    beatWaveRecord: value.beatWaveRecord === true,
    beatScoreRecord: value.beatScoreRecord === true,
    lastHit: stats.lastHit,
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
    ownedAbilities: readOwnedAbilities(value.ownedAbilities),
    laserOwned: value.laserOwned === true,
    laserBursts: stats.laserBursts,
    laserRockets: stats.laserRockets,
    laserDrones: stats.laserDrones,
    build: readBuild(value.build),
    previous: readPrevious(value.previous),
    hadIncendiary: stats.hadIncendiary,
    hadCrit: stats.hadCrit,
    hadPierce: stats.hadPierce,
    hadDouble: stats.hadDouble,
    hadCassette: stats.hadCassette,
  };
}

export function readPreviousRun(value: unknown): PreviousRunSave | null {
  return readPrevious(value);
}

function readPrevious(value: unknown): PreviousRunSave | null {
  if (!isRecord(value)) {
    return null;
  }
  const wave = requiredInt(value.wave, 1, 10_000);
  const score = requiredNumber(value.score, 0, AMOUNT_MAX);
  if (wave === null || score === null) {
    return null;
  }
  return {
    wave,
    fightMs: count(value.fightMs, TIME_MAX),
    kills: count(value.kills, COUNT_MAX),
    score,
  };
}

function readBuild(value: unknown): RunBuildSlot[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const slots: RunBuildSlot[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || !isSpecializationId(entry.id)) {
      continue;
    }
    const rank = requiredInt(entry.rank, 1, 5);
    if (rank === null) {
      continue;
    }
    slots.push({ id: entry.id, rank });
  }
  return slots;
}

function readOwnedAbilities(value: unknown): AbilityId[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((id): id is AbilityId => typeof id === 'string' && (ABILITY_IDS as readonly string[]).includes(id));
}

function readLastHit(value: unknown): LastHitSave | null {
  if (!isRecord(value) || !isBaseHitKind(value.source)) {
    return null;
  }
  return { source: value.source, amount: amount(value.amount) };
}

function readTank(value: unknown): TankShotSave {
  const empty = emptyRunStats().tank;
  if (!isRecord(value)) {
    return empty;
  }
  return {
    shots: count(value.shots, COUNT_MAX),
    hits: count(value.hits, COUNT_MAX),
    misses: count(value.misses, COUNT_MAX),
    crits: count(value.crits, COUNT_MAX),
    pierces: count(value.pierces, COUNT_MAX),
    seconds: count(value.seconds, COUNT_MAX),
    splits: count(value.splits, COUNT_MAX),
  };
}

function readKinds(value: unknown): Record<EnemySaveKind, number> {
  const kinds = zeroKinds();
  if (!isRecord(value)) {
    return kinds;
  }
  for (const kind of ENEMY_KINDS) {
    kinds[kind] = count(value[kind], COUNT_MAX);
  }
  return kinds;
}

function readSources(value: unknown): Record<DamageSource, number> {
  const sources = zeroSources();
  if (!isRecord(value)) {
    return sources;
  }
  for (const source of DAMAGE_SOURCES) {
    sources[source] = amount(value[source]);
  }
  return sources;
}

function readBaseHits(value: unknown): Record<BaseHitKind, BaseHitSave> {
  const hits = zeroBaseHits();
  if (!isRecord(value)) {
    return hits;
  }
  for (const kind of BASE_HIT_KINDS) {
    const row = value[kind];
    if (!isRecord(row)) {
      continue;
    }
    hits[kind] = { damage: amount(row.damage), hits: count(row.hits, COUNT_MAX) };
  }
  return hits;
}

function readAbilities(value: unknown): Record<AbilityId, AbilityStatSave> {
  const abilities = zeroAbilities();
  if (!isRecord(value)) {
    return abilities;
  }
  for (const id of ABILITY_IDS) {
    const row = value[id];
    if (!isRecord(row)) {
      continue;
    }
    abilities[id] = {
      launches: count(row.launches, COUNT_MAX),
      damage: amount(row.damage),
      kills: count(row.kills, COUNT_MAX),
      stunned: count(row.stunned, COUNT_MAX),
      rockets: count(row.rockets, COUNT_MAX),
      drones: count(row.drones, COUNT_MAX),
      pushed: count(row.pushed, COUNT_MAX),
      blocked: count(row.blocked, COUNT_MAX),
    };
  }
  return abilities;
}

function zeroKinds(): Record<EnemySaveKind, number> {
  return Object.fromEntries(ENEMY_KINDS.map((kind) => [kind, 0])) as Record<EnemySaveKind, number>;
}

function zeroSources(): Record<DamageSource, number> {
  return Object.fromEntries(DAMAGE_SOURCES.map((source) => [source, 0])) as Record<DamageSource, number>;
}

function zeroBaseHits(): Record<BaseHitKind, BaseHitSave> {
  return Object.fromEntries(BASE_HIT_KINDS.map((kind) => [kind, { damage: 0, hits: 0 }])) as Record<
    BaseHitKind,
    BaseHitSave
  >;
}

function zeroAbilities(): Record<AbilityId, AbilityStatSave> {
  return Object.fromEntries(ABILITY_IDS.map((id) => [id, emptyAbilityStat()])) as Record<AbilityId, AbilityStatSave>;
}

function count(value: unknown, max: number): number {
  return requiredInt(value, 0, max) ?? 0;
}

function amount(value: unknown): number {
  return requiredNumber(value, 0, AMOUNT_MAX) ?? 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isBaseHitKind(value: unknown): value is BaseHitKind {
  return typeof value === 'string' && (BASE_HIT_KINDS as readonly string[]).includes(value);
}

function isSpecializationId(value: unknown): value is SpecializationId {
  return typeof value === 'string' && (SPECIALIZATION_IDS as readonly string[]).includes(value);
}
