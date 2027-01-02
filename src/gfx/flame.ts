// Струя — лист из восьми кадров: выбросы с просветами, кладётся от среза и повторяется по лучу.
// Костёр на конце струи — свой лист. Под дугой костров фотографическая выжженная полоса.

import Phaser from 'phaser';
import { setTextureFilter } from './textureFilter';

type Point = { x: number; y: number };

// Полуширина струи у среза и у дальнего конца.
const STREAM_MUZZLE = 16;
const STREAM_TIP = 34;
// Насколько далеко от дуги конца костёр ещё задевает.
export const PATCH_REACH = 40;

// Лист public/assets/fx/flame-patch.png: 8 кадров 48×76 в ряд. Основание у нижнего края.
export const campfire = {
  frame: { w: 48, h: 76 },
  frames: 8,
  holdMs: 130,
  animKey: 'flame-patch',
  sheetKey: 'flame-patch',
};

// Путь буквальный: singlefile-сборка подменяет его на data:.
export const campfireSheetPath = 'assets/fx/flame-patch.png';

// Лист public/assets/fx/flame-stream.png: 8 кадров 192×48 в ряд.
// inset — где начинается огонь. span — длина языка до следующего кадра:
// у части кадров язык короче холста, шаг берётся по ним, чтобы на стыке не было дыры.
export const flameStream = {
  frame: { w: 192, h: 48 },
  inset: 9,
  span: 158,
  frames: 8,
  holdMs: 80,
  animKey: 'flame-stream',
  sheetKey: 'flame-stream',
};

// Путь буквальный: singlefile-сборка подменяет его на data:.
export const flameStreamSheetPath = 'assets/fx/flame-stream.png';

export function preloadFlameStream(scene: Phaser.Scene): void {
  if (scene.textures.exists(flameStream.sheetKey)) {
    return;
  }
  scene.load.spritesheet(flameStream.sheetKey, flameStreamSheetPath, {
    frameWidth: flameStream.frame.w,
    frameHeight: flameStream.frame.h,
  });
}

function ensureFlameStream(scene: Phaser.Scene): void {
  if (!scene.textures.exists(flameStream.sheetKey)) {
    return;
  }
  setTextureFilter(scene.textures.get(flameStream.sheetKey), Phaser.Textures.FilterMode.NEAREST);
  if (scene.anims.exists(flameStream.animKey)) {
    return;
  }
  scene.anims.create({
    key: flameStream.animKey,
    frames: scene.anims.generateFrameNumbers(flameStream.sheetKey, {
      start: 0,
      end: flameStream.frames - 1,
    }).map((frame) => ({
      ...frame,
      duration: flameStream.holdMs,
    })),
    repeat: -1,
  });
}

// Целые кадры от среза вдоль луча. Хвост не режется: лишний кусок остаётся целиком.
export function syncFlameStream(
  scene: Phaser.Scene,
  jets: Phaser.GameObjects.Sprite[],
  from: Point,
  angle: number,
  length: number,
): Phaser.GameObjects.Sprite[] {
  ensureFlameStream(scene);
  if (!scene.textures.exists(flameStream.sheetKey)) {
    jets.forEach((jet) => jet.destroy());
    return [];
  }
  const step = flameStream.span;
  const count = Math.max(1, Math.round(length / step));
  while (jets.length < count) {
    const sprite = scene.add
      .sprite(0, 0, flameStream.sheetKey, 0)
      .setOrigin(flameStream.inset / flameStream.frame.w, 0.5)
      .setDepth(27);
    sprite.play(flameStream.animKey);
    jets.push(sprite);
  }
  while (jets.length > count) {
    jets.pop()?.destroy();
  }
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  jets.forEach((sprite, index) => {
    const dist = index * step;
    sprite.setPosition(from.x + cos * dist, from.y + sin * dist);
    sprite.setRotation(angle);
    if (sprite.isCropped) {
      sprite.setCrop();
    }
  });
  return jets;
}

export function preloadCampfire(scene: Phaser.Scene): void {
  if (scene.textures.exists(campfire.sheetKey)) {
    return;
  }
  scene.load.spritesheet(campfire.sheetKey, campfireSheetPath, {
    frameWidth: campfire.frame.w,
    frameHeight: campfire.frame.h,
  });
}

export function ensureCampfire(scene: Phaser.Scene): void {
  if (!scene.textures.exists(campfire.sheetKey)) {
    return;
  }
  setTextureFilter(scene.textures.get(campfire.sheetKey), Phaser.Textures.FilterMode.NEAREST);
  if (scene.anims.exists(campfire.animKey)) {
    return;
  }
  scene.anims.create({
    key: campfire.animKey,
    frames: scene.anims.generateFrameNumbers(campfire.sheetKey, {
      start: 0,
      end: campfire.frames - 1,
    }).map((frame) => ({
      ...frame,
      duration: campfire.holdMs,
    })),
    repeat: -1,
  });
}

// Костры стоят основанием на точках дуги. Пламя растёт вверх, цикл крутится, пока бой их не снимет.
export function placeCampfires(
  scene: Phaser.Scene,
  points: Point[],
  startIndex = 0,
): Phaser.GameObjects.Sprite[] {
  ensureCampfire(scene);
  if (!scene.textures.exists(campfire.sheetKey)) {
    return [];
  }
  return points.map((point, index) => {
    const sprite = scene.add
      .sprite(point.x, point.y, campfire.sheetKey, 0)
      .setOrigin(0.5, 1)
      .setDepth(26);
    // Соседние костры начинают с разных кадров, иначе вся дуга мигает разом.
    sprite.play({ key: campfire.animKey, startFrame: (startIndex + index) % campfire.frames });
    return sprite;
  });
}

// Лист public/assets/fx/flame-scorch.png: 4 кадра 460×230. Уголь в середине, край прозрачный.
export const scorchedEarth = {
  frame: { w: 460, h: 230 },
  frames: 4,
  // Высота кадра на поле. Видимый ожог уже: сверху и снизу кадра пусто.
  thick: 108,
  // Доля ширины между центрами кусков. Стык попадает в прозрачный край.
  along: 0.48,
  sheetKey: 'flame-scorch',
};

// Путь буквальный: singlefile-сборка подменяет его на data:.
export const scorchedEarthPath = 'assets/fx/flame-scorch.png';

export function preloadScorchedEarth(scene: Phaser.Scene): void {
  if (scene.textures.exists(scorchedEarth.sheetKey)) {
    return;
  }
  scene.load.spritesheet(scorchedEarth.sheetKey, scorchedEarthPath, {
    frameWidth: scorchedEarth.frame.w,
    frameHeight: scorchedEarth.frame.h,
  });
}

function ensureScorchedEarth(scene: Phaser.Scene): boolean {
  if (!scene.textures.exists(scorchedEarth.sheetKey)) {
    return false;
  }
  setTextureFilter(scene.textures.get(scorchedEarth.sheetKey), Phaser.Textures.FilterMode.LINEAR);
  return true;
}

// Куски фотографии по дуге костров. Дуга уже вся на поле, поэтому куски ставятся заново.
export function syncScorchedEarth(
  scene: Phaser.Scene,
  earth: Phaser.GameObjects.Container,
  points: Point[],
): void {
  const samples = scorchSamples(points);
  if (!ensureScorchedEarth(scene)) {
    earth.removeAll(true);
    return;
  }
  const scale = scorchedEarth.thick / scorchedEarth.frame.h;
  while (earth.length < samples.length) {
    const sprite = scene.add
      .sprite(0, 0, scorchedEarth.sheetKey, earth.length % scorchedEarth.frames)
      .setOrigin(0.5);
    earth.add(sprite);
  }
  while (earth.length > samples.length) {
    earth.getAt(earth.length - 1)?.destroy();
  }
  samples.forEach((sample, index) => {
    const sprite = earth.getAt(index) as Phaser.GameObjects.Sprite;
    sprite.setFrame(index % scorchedEarth.frames);
    sprite.setPosition(sample.x, sample.y);
    sprite.setRotation(sample.angle);
    sprite.setScale(scale);
  });
}

function scorchSamples(points: Point[]): Array<Point & { angle: number }> {
  if (points.length < 2) {
    return [];
  }
  const span = scorchedEarth.frame.w * (scorchedEarth.thick / scorchedEarth.frame.h) * scorchedEarth.along;
  const samples: Array<Point & { angle: number }> = [];
  const firstAngle = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
  samples.push({ x: points[0].x, y: points[0].y, angle: firstAngle });
  let cursor = 0;
  let traveled = 0;
  for (let index = 1; index < points.length; index += 1) {
    const prev = points[index - 1];
    const next = points[index];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const seg = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    while (cursor + span <= traveled + seg) {
      cursor += span;
      const t = seg < 1 ? 1 : (cursor - traveled) / seg;
      samples.push({ x: prev.x + dx * t, y: prev.y + dy * t, angle });
    }
    traveled += seg;
  }
  const last = points[points.length - 1];
  const tail = samples[samples.length - 1];
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > span * 0.4) {
    const prev = points[points.length - 2];
    samples.push({
      x: last.x,
      y: last.y,
      angle: Math.atan2(last.y - prev.y, last.x - prev.x),
    });
  }
  return samples;
}

let scorchPathSeq = 0;

type ScorchStrip = {
  src: Uint8ClampedArray;
  frame: ImageData;
  width: number;
  height: number;
  texture: Phaser.Textures.CanvasTexture;
};

// Прямая полоса на весь ход. На экран попадает только пройденная часть, передний край рваный.
export function layScorchedPath(
  scene: Phaser.Scene,
  earth: Phaser.GameObjects.Container,
  from: Point,
  to: Point,
): void {
  if (!ensureScorchedEarth(scene)) {
    return;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const pathLength = Math.hypot(dx, dy);
  if (pathLength < 1) {
    return;
  }
  const source = scene.textures.get(scorchedEarth.sheetKey).getSourceImage() as CanvasImageSource;
  const width = Math.ceil(pathLength);
  const height = scorchedEarth.thick;
  const baked = document.createElement('canvas');
  baked.width = width;
  baked.height = height;
  const bakedCtx = baked.getContext('2d', { willReadFrequently: true });
  if (!bakedCtx) {
    return;
  }
  const scale = height / scorchedEarth.frame.h;
  const drawW = scorchedEarth.frame.w * scale;
  const step = drawW * scorchedEarth.along;
  bakedCtx.imageSmoothingEnabled = true;
  let x = 0;
  let frame = 0;
  while (x < width) {
    const sx = (frame % scorchedEarth.frames) * scorchedEarth.frame.w;
    bakedCtx.drawImage(
      source,
      sx,
      0,
      scorchedEarth.frame.w,
      scorchedEarth.frame.h,
      x,
      0,
      drawW,
      height,
    );
    x += step;
    frame += 1;
  }
  const key = `scorch-path-${scorchPathSeq}`;
  scorchPathSeq += 1;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) {
    return;
  }
  setTextureFilter(texture, Phaser.Textures.FilterMode.LINEAR);
  const strip: ScorchStrip = {
    src: bakedCtx.getImageData(0, 0, width, height).data,
    frame: texture.context.createImageData(width, height),
    width,
    height,
    texture,
  };
  earth.setData('strip', strip);
  const image = scene.add.image(from.x, from.y, key).setOrigin(0, 0.5);
  image.setRotation(Math.atan2(dy, dx));
  earth.add(image);
  earth.once(Phaser.GameObjects.Events.DESTROY, () => {
    if (scene.textures.exists(key)) {
      scene.textures.remove(key);
    }
  });
}

// Открывает полосу до пятна. Кромка короче у краёв полосы и гуляет по ширине, уже открытое не сдвигается.
export function revealScorchedPath(earth: Phaser.GameObjects.Container, traveled: number): void {
  const strip = earth.getData('strip') as ScorchStrip | undefined;
  if (!strip || traveled < 1) {
    return;
  }
  const src = strip.src;
  const dst = strip.frame.data;
  const width = strip.width;
  const height = strip.height;
  const fade = 14;
  const limit = Math.min(width, traveled);
  for (let y = 0; y < height; y += 1) {
    const reach = limit - scorchFront(y, height);
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const index = (row + x) * 4;
      const srcAlpha = src[index + 3] ?? 0;
      if (srcAlpha === 0 || x >= reach) {
        dst[index + 3] = 0;
        continue;
      }
      const remain = reach - x;
      const keep = remain >= fade ? 1 : remain / fade;
      dst[index] = src[index] ?? 0;
      dst[index + 1] = src[index + 1] ?? 0;
      dst[index + 2] = src[index + 2] ?? 0;
      dst[index + 3] = srcAlpha * keep;
    }
  }
  strip.texture.context.putImageData(strip.frame, 0, 0);
  strip.texture.refresh();
}

// Насколько эта строка отстаёт от пятна. Середина почти доходит, края и отдельные зубцы отстают.
function scorchFront(y: number, height: number): number {
  const mid = (height - 1) * 0.5;
  const side = Math.abs(y - mid) / Math.max(1, mid);
  const lobe = Math.sin(y * 0.23) * 0.6 + Math.sin(y * 0.71 + 1.7) * 0.4;
  const grain = Math.sin(y * 12.9898) * 43758.5453;
  const tear = grain - Math.floor(grain);
  return side * side * 34 + (lobe * 0.5 + 0.5) * 20 + tear * 14;
}

export function inStream(px: number, py: number, from: Point, to: Point): boolean {
  const abx = to.x - from.x;
  const aby = to.y - from.y;
  const ab2 = abx * abx + aby * aby;
  if (ab2 < 1) {
    return false;
  }
  const t = Phaser.Math.Clamp(((px - from.x) * abx + (py - from.y) * aby) / ab2, 0, 1);
  const x = from.x + abx * t;
  const y = from.y + aby * t;
  const reach = Phaser.Math.Linear(STREAM_MUZZLE, STREAM_TIP, t);
  const dx = px - x;
  const dy = py - y;
  return dx * dx + dy * dy <= reach * reach;
}

export function inPatch(px: number, py: number, points: Point[]): boolean {
  for (let i = 1; i < points.length; i += 1) {
    if (near(px, py, points[i - 1], points[i], PATCH_REACH)) {
      return true;
    }
  }
  return false;
}

export type FlameRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function gapToRect(px: number, py: number, rect: FlameRect): number {
  const x = Phaser.Math.Clamp(px, rect.left, rect.right);
  const y = Phaser.Math.Clamp(py, rect.top, rect.bottom);
  return Math.hypot(px - x, py - y);
}

// Отрезок с радиусом: у струи он растёт к концу, у дуги костров держится постоянным.
function sweepHitsRect(
  from: Point,
  to: Point,
  rect: FlameRect,
  reachAt: (t: number) => number,
): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < 1) {
    return gapToRect(from.x, from.y, rect) <= reachAt(0);
  }
  const steps = Math.max(1, Math.ceil(length / 4));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    if (gapToRect(x, y, rect) <= reachAt(t)) {
      return true;
    }
  }
  return false;
}

// Длинный корпус: нос уже в струе, пока середина ещё вне её.
export function streamHitsRect(from: Point, to: Point, rect: FlameRect): boolean {
  return sweepHitsRect(from, to, rect, (t) => Phaser.Math.Linear(STREAM_MUZZLE, STREAM_TIP, t));
}

export function patchHitsRect(rect: FlameRect, points: Point[]): boolean {
  for (let i = 1; i < points.length; i += 1) {
    if (sweepHitsRect(points[i - 1], points[i], rect, () => PATCH_REACH)) {
      return true;
    }
  }
  return false;
}

function near(px: number, py: number, from: Point, to: Point, reach: number): boolean {
  const abx = to.x - from.x;
  const aby = to.y - from.y;
  const ab2 = abx * abx + aby * aby;
  const t = ab2 < 1 ? 0 : Phaser.Math.Clamp(((px - from.x) * abx + (py - from.y) * aby) / ab2, 0, 1);
  const dx = px - (from.x + abx * t);
  const dy = py - (from.y + aby * t);
  return dx * dx + dy * dy <= reach * reach;
}
