// Отладочный круг показывает каждый вид отдельно, затем всю группу вместе.
import type { EnemySaveKind } from '@/types/EnemySave';
import { bossGroupSize } from './planWave';

const REGULAR = ['assault', 'gunner', 'truck', 'rocket', 'buggy', 'heli'] as const;
const BOSSES = ['super', 'tank', 'carrier', 'btr', 'howitzer'] as const;
const CYCLE = REGULAR.length + 1 + BOSSES.length + 1;

export const LAST_DEBUG_INTRO = CYCLE - 1;

// Одиночные боссы и общая волна завершают каждый отладочный круг.
export function debugBossesBefore(wave: number): number {
  const previous = Math.max(0, wave - 1);
  const full = Math.floor(previous / CYCLE);
  return full * (BOSSES.length + 1) + Math.max(0, previous % CYCLE - REGULAR.length - 1);
}

export function debugAppearance(wave: number): number {
  return Math.max(1, Math.ceil(wave / CYCLE));
}

export function debugBoss(wave: number) {
  if (wave < 1) {
    return null;
  }
  const slot = (wave - 1) % CYCLE;
  if (slot <= REGULAR.length) {
    return null;
  }
  return slot === CYCLE - 1 ? 'all' : BOSSES[slot - REGULAR.length - 1];
}

export function planDebugWave(wave: number, regularCount: number, carrierLimit: number): EnemySaveKind[] {
  if (wave < 1) {
    return [];
  }
  const boss = debugBoss(wave);
  if (boss === 'all') {
    return [...BOSSES];
  }
  if (boss === 'super' || boss === 'carrier') {
    const count = bossGroupSize(debugAppearance(wave), boss === 'carrier' ? carrierLimit : undefined);
    return Array(count).fill(boss);
  }
  if (boss) {
    return [boss];
  }
  // Настройка меняет только одиночные виды. Смешанная волна берёт каждого один раз.
  const kind = REGULAR[(wave - 1) % CYCLE];
  return kind ? Array(regularCount).fill(kind) : [...REGULAR];
}
