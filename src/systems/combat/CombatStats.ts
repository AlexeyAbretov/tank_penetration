// Бой сообщает уже случившиеся события. Сводку и окно этот контракт не рисует.

import type { AbilityId } from '@/abilities/abilityIds';
import type { EnemySaveKind } from '@/types/EnemySave';
import type { BaseHitKind, DamageSource } from '@/saves/runStatsSave';

export type AirTarget = 'rocket' | 'drone';

export type CombatStats = {
  noteDamage(source: DamageSource, dealt: number, killed: boolean, kind: EnemySaveKind | null): void;
  noteKill(kind: EnemySaveKind | null): void;
  noteTankShot(flags: { second: boolean; crit: boolean; pierce: boolean }): void;
  noteTankHit(): void;
  noteTankMiss(): void;
  noteCassetteSplit(): void;
  noteMgShot(): void;
  noteMgHit(): void;
  noteBaseHit(kind: BaseHitKind, amount: number): void;
  noteAbsorb(amount: number): void;
  noteRicochet(): void;
  noteWallBlock(): void;
  noteAirDown(target: AirTarget): void;
  noteAbilityLaunch(id: AbilityId): void;
  noteEmp(stunned: number, rockets: number, drones: number): void;
  notePush(count: number): void;
  noteWallRaise(): void;
  noteLaserBurst(): void;
  noteLaserDown(target: AirTarget): void;
};
