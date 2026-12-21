// Имена входят в сохранение. Координаты задают основание на исходной поляне.
import { GAME } from '@/gameConfig';

export const woodpile = { id: 'woodpile', x: 290, y: 482, radius: 36, wood: true, max: 1 } as const;
export const bricks = [
  { id: 'bricks', x: 620, y: 520, radius: 36, wood: false, max: 2 },
  { id: 'bricks2', x: 1200, y: 570, radius: 36, wood: false, max: 2 }
] as const;
export const shrub = [
  { id: 'shrub', x: 666, y: 502, radius: 18, wood: true, max: 1 },
  { id: 'shrub2', x: 400, y: 542, radius: 18, wood: true, max: 1 },
  { id: 'shrub3', x: 800, y: 480, radius: 18, wood: true, max: 1 },
  { id: 'shrub4', x: 1000, y: 520, radius: 18, wood: true, max: 1 },
] as const;
export const stones = [
  { id: 'stones', x: 286, y: 598, radius: 28, wood: false, max: 1 },
  { id: 'stones2', x: 538, y: 586, radius: 26, wood: false, max: 1 },
  { id: 'stones3', x: 908, y: 596, radius: 26, wood: false, max: 1 },
] as const;
export const cart = { id: 'cart', x: 1120, y: 450, radius: 46, wood: true, max: 2 } as const;
export const barrels = { id: 'barrels', x: 850, y: 500, radius: 30, wood: true, max: 1 } as const;
export const sandbags = { id: 'sandbags', x: 1010, y: 526, radius: 34, wood: false, max: 2 } as const;

const sites = [
  woodpile, ...bricks, ...shrub, ...stones, cart, barrels, sandbags,
  { id: 'tree', x: 716, y: 132, radius: 22, wood: true, max: 2 },
  { id: 'bush', x: 950, y: 84, radius: 22, wood: true, max: 1 },
  { id: 'rock', x: 346, y: 104, radius: 16, wood: false, max: 1 },
  { id: 'fence', x: 256, y: 96, radius: 32, wood: true, max: 1 },
  { id: 'wall', x: 496, y: 96, radius: 36, wood: false, max: 1 },
  { id: 'signpost', x: 1080, y: 132, radius: 18, wood: true, max: 1 },
  { id: 'crates', x: 1188, y: 110, radius: 32, wood: true, max: 2 },
] as const;

export type LandmarkState = Partial<Record<typeof sites[number]['id'], number>>;
export type FieldImpact =
  | { kind: 'blast' | 'fire'; x: number; y: number; radius: number }
  | { kind: 'napalm'; center: number; width: number }
  | { kind: 'nuclear' };

export function readLandmarks(value: unknown): LandmarkState | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const saved: LandmarkState = {};
  for (const { id, max } of sites) {
    const level = (value as LandmarkState)[id];
    if (level === 1 || level === max) saved[id] = level;
  }
  return saved;
}

export class Landmarks {
  private state: LandmarkState = {};

  constructor(private readonly paint: (state: LandmarkState) => void) { }

  capture(): LandmarkState { return { ...this.state }; }

  restore(saved: LandmarkState): void {
    this.state = { ...saved };
    this.paint(this.state);
  }

  impact = (hit: FieldImpact): void => {
    if ('x' in hit && (hit.x < 0 || hit.x >= GAME.width || hit.y < 0 || hit.y >= GAME.bannerY)) return;
    let changed = false;
    for (const { id, x, y, radius, max, wood } of sites) {
      const level = this.state[id] ?? 0;
      if (level >= max || (!wood && (hit.kind === 'fire' || hit.kind === 'napalm'))) continue;
      if (hit.kind === 'napalm' && Math.abs(x - hit.center) > hit.width / 2 + radius) continue;
      if ('x' in hit && Math.hypot(x - hit.x, y - hit.y) > hit.radius + radius) continue;
      this.state[id] = level + 1;
      changed = true;
    }
    if (changed) this.paint(this.state);
  };
}
