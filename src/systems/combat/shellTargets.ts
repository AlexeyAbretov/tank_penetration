// Предыдущий снаряд мог сдвинуть или уничтожить цель, поэтому фигуры собираем для каждого полёта заново.
import type Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { HowitzerShell } from '@/entities/projectiles/HowitzerShell';
import { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
import type { ShellHitbox } from './resolveShellHits';
import { unitHitbox } from './unitHit';

export type ShellTarget = EnemyUnit | HowitzerShell;

export function shellTargets(
  units: readonly EnemyUnit[],
  shots: readonly Phaser.GameObjects.GameObject[],
  excluded: (target: ShellTarget) => boolean,
): ShellHitbox<ShellTarget | StrikeDrone>[] {
  // При равном входе враги идут первыми, внутри обеих групп важен порядок появления.
  const hitboxes: ShellHitbox<ShellTarget | StrikeDrone>[] = [];
  for (const unit of units) {
    if (unit.active && !unit.outOfCombat && !excluded(unit)) {
      hitboxes.push(unitHitbox(unit));
    }
  }
  for (const shot of shots) {
    if (shot instanceof StrikeDrone && shot.active) {
      hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: StrikeDrone.reach });
    }
    if (shot instanceof HowitzerShell && shot.active && !excluded(shot)) {
      hitboxes.push({ target: shot, x: shot.x, y: shot.y, radius: HowitzerShell.reach });
    }
  }
  return hitboxes;
}
