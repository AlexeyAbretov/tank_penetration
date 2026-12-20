// У атомного взрыва и импульса у магазина волны до 60 уровней отката, у прогресса — до 30.
export const cooldownCases = [
  { id: 'artillery', base: 60_000, step: 1_000, waveMax: 20, progressMax: 20 },
  { id: 'mines', base: 60_000, step: 1_000, waveMax: 20, progressMax: 20 },
  { id: 'nuclear', base: 180_000, step: 1_000, waveMax: 60, progressMax: 30 },
  { id: 'push', base: 180_000, step: 1_000, waveMax: 60, progressMax: 30 },
  { id: 'napalm', base: 90_000, step: 1_000, waveMax: 30, progressMax: 30 },
  { id: 'ion', base: 60_000, step: 1_000, waveMax: 20, progressMax: 20 },
  { id: 'wall', base: 180_000, step: 100, waveMax: 5, progressMax: 5 },
  { id: 'bomber', base: 180_000, step: 6_000, waveMax: 10, progressMax: 10 },
  { id: 'emp', base: 180_000, step: 1_000, waveMax: 60, progressMax: 60 },
];

export function* cooldownLevels({ id, base, step, waveMax, progressMax }) {
  for (const progress of [0, 1, progressMax - 1, progressMax, progressMax + 1]) {
    const permanent = Math.min(progress, progressMax);
    const limit = id === 'nuclear' || id === 'push' ? waveMax - permanent : waveMax;
    for (const wave of [0, 1, limit - 1, limit, limit + 1]) {
      const current = base - (permanent + Math.min(wave, limit)) * step;
      yield { progress, wave, limit, current };
    }
  }
}
