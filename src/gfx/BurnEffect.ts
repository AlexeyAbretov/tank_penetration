// Огонь на юните — уменьшенные костры по контуру.
// У пехоты они идут по задней части, у машины — по капоту, у САУ — по башне и корпусу.
// Над ними поднимается дым.

import type Phaser from 'phaser';
import { campfire, ensureCampfire } from './flame';
import { smokePuffKey } from './smokePuff';

type Point = { x: number; y: number };

type Body = Phaser.GameObjects.Sprite & {
  // Машина помечает капот. САУ помечает башню и корпус: капот взял бы конец ствола.
  // У пехоты поля нет: огонь садится на задний контур.
  flameSeat?: 'hood' | 'hull';
};

type FramePixels = { data: Uint8ClampedArray; width: number; height: number };
type FlameSeat = 'back' | 'hood' | 'hull';

export class BurnEffect {
  private readonly tongues: Phaser.GameObjects.Sprite[];
  private readonly smoke: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: Phaser.Scene, private readonly unit: Body) {
    const roof = vehicleRoof(unit);
    this.tongues = tonguesAt(scene, tongueCount(unit));
    this.smoke = burnSmokeAt(scene, unit.x, unit.y, roof);
  }

  // Языки едут вместе с юнитом: основание на контуре, верх клонится наружу.
  follow(leftMs: number): void {
    const roof = vehicleRoof(this.unit);
    const seats = pick(contour(this.unit, this.unit.flameSeat ?? 'back'), Math.max(1, this.tongues.length));
    this.tongues.forEach((tongue, index) => {
      const seat = seats[Math.min(index, seats.length - 1)];
      const scale = (roof ? 0.58 : 0.46) + (index % 3) * 0.08 + Math.sin(leftMs * 0.02 + index * 1.7) * 0.04;
      tongue.setPosition(seat.x, seat.y);
      tongue.setRotation(roof ? -0.12 : 0.4);
      tongue.setScale(scale);
    });
    const smokeAt = this.unit.flameSeat === 'hull' ? 0 : roof ? 1 : 0;
    const anchor = seats[Math.min(smokeAt, seats.length - 1)];
    this.smoke.setPosition(anchor.x + (roof ? 0 : 8), anchor.y - (roof ? 16 : 6));
  }

  destroy(): void {
    for (const tongue of this.tongues) {
      tongue.destroy();
    }
    this.smoke.destroy();
  }
}

// Костры по числу языков. Соседи начинают с разных кадров, чтобы пламя не мигало разом.
function tonguesAt(scene: Phaser.Scene, count: number): Phaser.GameObjects.Sprite[] {
  ensureCampfire(scene);
  if (!scene.textures.exists(campfire.sheetKey)) {
    return [];
  }
  const tongues: Phaser.GameObjects.Sprite[] = [];
  for (let index = 0; index < count; index += 1) {
    const tongue = scene.add.sprite(0, 0, campfire.sheetKey, 0).setOrigin(0.5, 1).setDepth(14);
    tongue.play({ key: campfire.animKey, startFrame: index % campfire.frames });
    tongues.push(tongue);
  }
  return tongues;
}

function burnSmokeAt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  hood: boolean,
): Phaser.GameObjects.Particles.ParticleEmitter {
  const smoke = scene.add.particles(x, y, smokePuffKey(scene), {
    lifespan: { min: 700, max: 1400 },
    frequency: 80,
    quantity: 1,
    speed: { min: 12, max: 28 },
    angle: hood ? { min: -100, max: -80 } : { min: -80, max: -45 },
    scale: { start: 0.28, end: 1.15 },
    alpha: { start: 0.62, end: 0 },
    color: [0x6e6862, 0x4a453f, 0x2c2926],
    gravityY: -36,
  });
  smoke.setDepth(15);
  return smoke;
}

function pick(points: Point[], count: number): Point[] {
  if (points.length === 0 || count < 1) {
    return points;
  }
  if (points.length <= count) {
    return points;
  }
  const chosen: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const at = Math.round(((points.length - 1) * index) / (count - 1));
    chosen.push(points[at]);
  }
  return chosen;
}

const contourCache = new Map<string, Point[]>();
const imageCache = new Map<string, ImageData>();

function vehicleRoof(unit: Body): boolean {
  return unit.flameSeat === 'hood' || unit.flameSeat === 'hull';
}

function tongueCount(unit: Body): number {
  if (unit.flameSeat === 'hood') {
    return 3;
  }
  return 4;
}

// Точки контура кадра. Спина — правый край, капот — верх переда, корпус — башня и палуба.
export function burnContour(pixels: FramePixels, seat: FlameSeat): Point[] {
  if (seat === 'hood') {
    return hoodEdge(pixels);
  }
  if (seat === 'hull') {
    return hullEdge(pixels);
  }
  return backEdge(pixels);
}

// Точки контура в мире. Спина — правый край фигуры, капот — верх переда, корпус — крыша.
function contour(unit: Body, seat: FlameSeat): Point[] {
  const key = `${unit.texture.key}:${unit.frame.name}:${seat}`;
  let local = contourCache.get(key);
  if (!local) {
    const pixels = framePixels(unit);
    local = pixels ? burnContour(pixels, seat) : [];
    contourCache.set(key, local);
  }
  if (local.length === 0) {
    return [{ x: unit.x, y: unit.y - unit.displayHeight * 0.55 }];
  }
  const roof = seat !== 'back';
  const outward = roof ? 0 : 4;
  const lift = roof ? 3 : 0;
  return local.map((point) => ({
    x: worldX(unit, point.x) + outward,
    y: worldY(unit, point.y) - lift,
  }));
}

function backEdge(pixels: FramePixels): Point[] {
  const { data, width, height } = pixels;
  let minY = height;
  let maxY = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 32) {
        if (y < minY) {
          minY = y;
        }
        if (y > maxY) {
          maxY = y;
        }
      }
    }
  }
  if (maxY <= minY) {
    return [];
  }
  const rows = 7;
  const edge: Point[] = [];
  for (let index = 0; index < rows; index += 1) {
    const y = Math.round(minY + (maxY - minY) * (0.04 + (0.82 * index) / (rows - 1)));
    let right = -1;
    for (let x = width - 1; x >= 0; x -= 1) {
      if (data[(y * width + x) * 4 + 3] > 32) {
        right = x;
        break;
      }
    }
    if (right >= 0) {
      edge.push({ x: right, y });
    }
  }
  return edge;
}

function hoodEdge(pixels: FramePixels): Point[] {
  const { data, width, height } = pixels;
  let minX = width;
  let maxX = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 32) {
        if (x < minX) {
          minX = x;
        }
        if (x > maxX) {
          maxX = x;
        }
      }
    }
  }
  if (maxX <= minX) {
    return [];
  }
  const front = minX + (maxX - minX) * 0.3;
  const tops: Point[] = [];
  for (let x = minX; x <= front; x += 1) {
    for (let y = 0; y < height; y += 1) {
      if (data[(y * width + x) * 4 + 3] > 32) {
        tops.push({ x, y });
        break;
      }
    }
  }
  if (tops.length === 0) {
    return [];
  }
  const crown = Math.min(...tops.map((point) => point.y));
  const hood = tops.filter((point) => point.y <= crown + 8);
  const picks = 4;
  const edge: Point[] = [];
  for (let index = 0; index < picks; index += 1) {
    const at = Math.round(((hood.length - 1) * index) / (picks - 1));
    edge.push(hood[at]);
  }
  return edge;
}

// Башня — сплошной верх задней половины. Корпус — палуба под стволом, вторая непрозрачная полоса.
function hullEdge(pixels: FramePixels): Point[] {
  const { data, width, height } = pixels;
  const turret: Point[] = [];
  const deck: Point[] = [];
  for (let x = 0; x < width; x += 1) {
    const spans = opaqueRuns(data, width, height, x);
    const upper = spans[0];
    const lower = spans[1];
    if (upper && upper.bottom - upper.top >= 40 && upper.top >= height * 0.4 && upper.top <= height * 0.55) {
      turret.push({ x, y: upper.top });
    }
    if (lower && lower.bottom - lower.top >= 12 && lower.top < height * 0.75) {
      deck.push({ x, y: lower.top });
    }
  }
  const roof = sample(turret, 2);
  const hull = sample(deck, 2);
  const edge: Point[] = [];
  const count = Math.max(roof.length, hull.length);
  for (let index = 0; index < count; index += 1) {
    if (roof[index]) {
      edge.push(roof[index]);
    }
    if (hull[index]) {
      edge.push(hull[index]);
    }
  }
  return edge;
}

function opaqueRuns(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
): { top: number; bottom: number }[] {
  const runs: { top: number; bottom: number }[] = [];
  let top = -1;
  for (let y = 0; y < height; y += 1) {
    const solid = data[(y * width + x) * 4 + 3] > 32;
    if (solid && top < 0) {
      top = y;
    }
    if (!solid && top >= 0) {
      runs.push({ top, bottom: y - 1 });
      top = -1;
    }
  }
  if (top >= 0) {
    runs.push({ top, bottom: height - 1 });
  }
  return runs;
}

function sample(points: Point[], count: number): Point[] {
  if (points.length === 0 || count < 1) {
    return [];
  }
  if (points.length <= count) {
    return points;
  }
  const chosen: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const at = Math.round(((points.length - 1) * index) / (count - 1));
    chosen.push(points[at]);
  }
  return chosen;
}

function framePixels(unit: Body): FramePixels | null {
  const image = sourceImage(unit.texture);
  if (!image) {
    return null;
  }
  const frame = unit.frame;
  const width = frame.cutWidth;
  const height = frame.cutHeight;
  if (width < 1 || height < 1) {
    return null;
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const from = ((frame.cutY + y) * image.width + frame.cutX) * 4;
    data.set(image.data.subarray(from, from + width * 4), y * width * 4);
  }
  return { data, width, height };
}

function sourceImage(texture: Phaser.Textures.Texture): ImageData | null {
  const cached = imageCache.get(texture.key);
  if (cached) {
    return cached;
  }
  const source = texture.getSourceImage() as CanvasImageSource & { width?: number; height?: number };
  if (!source || !source.width || !source.height) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  imageCache.set(texture.key, image);
  return image;
}

function worldX(unit: Body, pixel: number): number {
  return unit.x + (pixel - unit.originX * unit.frame.width) * unit.scaleX;
}

function worldY(unit: Body, pixel: number): number {
  return unit.y + (pixel - unit.originY * unit.frame.height) * unit.scaleY;
}
