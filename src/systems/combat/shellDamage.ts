// Враг и снаряд САУ получают урон по одной формуле для каждого вида попадания.
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { specializationDamage } from '@/specializations/specializationRules';
import { fragmentHitRaw, shellHitRaw, type SpecializationShot } from '@/specializations/specializationShot';

export type ShellHitKind = 'direct' | 'pierce' | 'blast' | 'fragment';

export function shellHitDamage(
  baseDamage: number,
  shot: SpecializationShot,
  target: EnemyUnit | 'howitzerShell',
  kind: ShellHitKind,
  crit: boolean,
): number {
  // На снаряд САУ действуют те же бонусы, что и на технику босса.
  const hit = {
    vehicle: target === 'howitzerShell' || target.mechanical(),
    boss: target === 'howitzerShell' || target.bossPhase !== undefined,
    crit,
  };
  const raw = kind === 'fragment'
    ? fragmentHitRaw(baseDamage, shot, hit)
    : shellHitRaw(baseDamage, shot, { ...hit, direct: kind === 'direct' });
  return specializationDamage(raw);
}
