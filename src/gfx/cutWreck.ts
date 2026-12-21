// Разрез остова по шву и маскам съёмных деталей одной машины.

import Phaser from 'phaser';
import { setTextureFilter } from './textureFilter';

type ApartPixel = { x: number; y: number };

type PixelPad = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  image: ImageData;
};

type WheelBounds = { x0: number; y0: number; x1: number; y1: number };

type WreckSpec = {
  splitX: number;
  wheels: readonly WheelBounds[];
  wheelSlot: (x: number, y: number) => number;
  loosePart?: (x: number, y: number) => boolean;
};

export type WreckCut = NonNullable<ReturnType<typeof cutWreck>>;

let apartSeq = 0;

export function cutWreck(
  scene: Phaser.Scene,
  key: string,
  frame: { w: number; h: number },
  spec: WreckSpec,
) {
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
  const lay = spec.loosePart ? blank(w, h) : null;
  if (!front || !rear || (spec.loosePart && !lay)) {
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
      const wheel = spec.wheelSlot(x, y);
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
      if (lay && spec.loosePart?.(x, y)) {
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

  const prefix = `${key}-apart-${++apartSeq}`;
  const frontKey = `${prefix}-front`;
  const rearKey = `${prefix}-rear`;
  const layKey = lay ? `${prefix}-loose` : undefined;
  const parts = new Map([[frontKey, front], [rearKey, rear]]);
  if (lay && layKey) {
    parts.set(layKey, lay);
  }
  const wheelKeys = pads.map((pad, index) => {
    const wheelKey = `${prefix}-wheel-${index}`;
    parts.set(wheelKey, pad);
    return wheelKey;
  });

  // При отказе Phaser снимаем только текстуры, которые успели добавить для этого остова.
  const keys: string[] = [];
  for (const [name, pad] of parts) {
    pad.ctx.putImageData(pad.image, 0, 0);
    if (!publish(scene, name, pad.canvas)) {
      for (const made of keys) {
        scene.textures.remove(made);
      }
      return null;
    }
    keys.push(name);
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
  setTextureFilter(added, Phaser.Textures.FilterMode.NEAREST);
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
