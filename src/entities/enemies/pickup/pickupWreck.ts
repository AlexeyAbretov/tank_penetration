// Разрез остова пикапа и текстуры обломков для одной машины.

import Phaser from 'phaser';

type ApartPixel = { x: number; y: number };

type PixelPad = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  image: ImageData;
};

// Шов за кабиной. Шины спущены и сидят ниже арки. Пулемёт лежит под днищем.
const spec = {
  splitX: 77,
  wheels: [
    { x0: 14, y0: 59, x1: 36, y1: 67 },
    { x0: 88, y0: 59, x1: 118, y1: 68 },
  ],
  gun: { x0: 38, x1: 87, y0: 60, y1: 68, topX: 57 },
};
let apartSeq = 0;

// Режет сгоревший кадр: нос, корма, две спущенные шины и пулемёт под днищем.
// Чужой размер кадра не режется: на поле остаётся целый остов.
export function cutPickupWreck(scene: Phaser.Scene, key: string, frame: { w: number; h: number }) {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const source = scene.textures.get(key).getSourceImage();
  if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) {
    return null;
  }
  const { w, h } = frame;
  if (source.width !== w || source.height !== h) {
    return null;
  }
  const full = document.createElement('canvas');
  full.width = w;
  full.height = h;
  const fullCtx = full.getContext('2d', { willReadFrequently: true });
  if (!fullCtx) {
    return null;
  }
  fullCtx.imageSmoothingEnabled = false;
  fullCtx.drawImage(source, 0, 0);
  const src = fullCtx.getImageData(0, 0, w, h).data;
  const front = blank(spec.splitX, h);
  const rear = blank(w, h);
  const lay = blank(w, h);
  if (!front || !rear || !lay) {
    return null;
  }
  const pads: PixelPad[] = [];
  for (const wheel of spec.wheels) {
    const pad = blank(wheel.x1 - wheel.x0 + 1, wheel.y1 - wheel.y0 + 1);
    if (!pad) {
      return null;
    }
    pads.push(pad);
  }

  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const from = (y * w + x) * 4;
      if (src[from + 3] === 0) {
        continue;
      }
      const wheel = wheelSlot(x, y);
      if (wheel >= 0) {
        const pad = pads[wheel];
        const wheelSpec = spec.wheels[wheel];
        if (!pad || !wheelSpec) {
          continue;
        }
        const wx = x - wheelSpec.x0;
        const wy = y - wheelSpec.y0;
        stamp(src, from, pad.image.data, (wy * pad.canvas.width + wx) * 4);
        continue;
      }
      if (isLaidGun(x, y)) {
        stamp(src, from, lay.image.data, from);
        continue;
      }
      if (x >= spec.splitX) {
        stamp(src, from, rear.image.data, from);
        mask[y * w + x] = 2;
      } else {
        stamp(src, from, front.image.data, (y * spec.splitX + x) * 4);
        mask[y * w + x] = 1;
      }
    }
  }

  const frontEdge: ApartPixel[] = [];
  const rearEdge: ApartPixel[] = [];
  const kindAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) {
      return 0;
    }
    return mask[y * w + x] ?? 0;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const kind = mask[y * w + x] ?? 0;
      if (kind !== 1 && kind !== 2) {
        continue;
      }
      const edge = kindAt(x - 1, y) !== kind
        || kindAt(x + 1, y) !== kind
        || kindAt(x, y - 1) !== kind
        || kindAt(x, y + 1) !== kind;
      if (!edge) {
        continue;
      }
      (kind === 1 ? frontEdge : rearEdge).push({ x, y });
    }
  }

  front.ctx.putImageData(front.image, 0, 0);
  rear.ctx.putImageData(rear.image, 0, 0);
  lay.ctx.putImageData(lay.image, 0, 0);
  for (const pad of pads) {
    pad.ctx.putImageData(pad.image, 0, 0);
  }

  apartSeq += 1;
  const seq = apartSeq;
  const frontKey = `pickup-apart-${seq}-front`;
  const rearKey = `pickup-apart-${seq}-rear`;
  const layKey = `pickup-apart-${seq}-gun`;
  const wheelKeys = pads.map((_, index) => `pickup-apart-${seq}-wheel-${index}`);
  const keys = [frontKey, rearKey, layKey, ...wheelKeys];
  const canvases = [front.canvas, rear.canvas, lay.canvas, ...pads.map((pad) => pad.canvas)];
  for (let i = 0; i < keys.length; i += 1) {
    const name = keys[i];
    const canvas = canvases[i];
    if (!name || !canvas || !publish(scene, name, canvas)) {
      for (const made of keys) {
        if (scene.textures.exists(made)) {
          scene.textures.remove(made);
        }
      }
      return null;
    }
  }

  return {
    splitX: spec.splitX,
    wheels: spec.wheels,
    frontKey,
    rearKey,
    layKey,
    wheelKeys,
    keys,
    frontHull: hull(frontEdge),
    rearHull: hull(rearEdge),
  };
}

function wheelSlot(x: number, y: number): number {
  const wheels = spec.wheels;
  for (let i = 0; i < wheels.length; i += 1) {
    const wheel = wheels[i];
    if (!wheel) {
      continue;
    }
    if (x >= wheel.x0 && x <= wheel.x1 && y >= wheel.y0 && y <= wheel.y1) {
      return i;
    }
  }
  return -1;
}

// Верхняя кромка y0 слева ещё днище. Ствол начинается правее topX.
function isLaidGun(x: number, y: number): boolean {
  const gun = spec.gun;
  if (x < gun.x0 || x > gun.x1 || y < gun.y0 || y > gun.y1) {
    return false;
  }
  return y > gun.y0 || x >= gun.topX;
}

function blank(width: number, height: number): PixelPad | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx, image: ctx.getImageData(0, 0, width, height) };
}

function stamp(
  src: Uint8ClampedArray,
  from: number,
  dst: Uint8ClampedArray,
  to: number,
): void {
  dst[to] = src[from] ?? 0;
  dst[to + 1] = src[from + 1] ?? 0;
  dst[to + 2] = src[from + 2] ?? 0;
  dst[to + 3] = src[from + 3] ?? 0;
}

function publish(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): boolean {
  const added = scene.textures.addCanvas(key, canvas);
  if (!added) {
    return false;
  }
  added.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return true;
}

// Оболочка куска. По ней половина понимает, какой край уже на земле.
function hull(points: readonly ApartPixel[]): ApartPixel[] {
  if (points.length < 3) {
    return points.map((point) => ({ x: point.x, y: point.y }));
  }
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const unique: ApartPixel[] = [];
  for (const point of sorted) {
    const prev = unique[unique.length - 1];
    if (prev && prev.x === point.x && prev.y === point.y) {
      continue;
    }
    unique.push(point);
  }
  if (unique.length < 3) {
    return unique;
  }
  const cross = (o: ApartPixel, a: ApartPixel, b: ApartPixel) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const chain = (from: readonly ApartPixel[]) => {
    const edge: ApartPixel[] = [];
    for (const point of from) {
      while (edge.length >= 2) {
        const a = edge[edge.length - 2];
        const b = edge[edge.length - 1];
        if (!a || !b || cross(a, b, point) > 0) {
          break;
        }
        edge.pop();
      }
      edge.push(point);
    }
    return edge;
  };
  const lower = chain(unique);
  const upper = chain([...unique].reverse());
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}
