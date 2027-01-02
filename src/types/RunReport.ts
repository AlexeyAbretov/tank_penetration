// Общие счётчики партии и данные отчёта для боя, статистики и сохранений.

import type { AbilityId } from '@/abilities/abilityIds';
import type { SpecializationId } from '@/specializations/specializationIds';
import type { EnemySaveKind } from './EnemySave';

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

export type DefeatReport = RunStatsSave & {
  victory: boolean;
  forfeit: boolean;
  difficulty: string;
  wave: number;
  score: number;
  coins: number;
  hp: number;
  recordWave: number;
  bestScore: number;
  beatWaveRecord: boolean;
  beatScoreRecord: boolean;
  ownedAbilities: AbilityId[];
  laserOwned: boolean;
  build: RunBuildSlot[];
  previous: PreviousRunSave | null;
};
