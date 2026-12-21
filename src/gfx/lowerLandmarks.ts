// Нижние ориентиры и их обломки. Основание каждого рисунка в точке (64, 48).
import { drawBareBush } from './bareBush';

type Canvas = CanvasRenderingContext2D;
const dark = '#382f22';
const bark = '#69492e';
const grain = '#916941';
const cut = '#bc945d';
const iron = '#47473a';
const shade = '#241d1966';

function box(ctx: Canvas, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function log(ctx: Canvas, x: number, y: number, length: number) {
  box(ctx, dark, x + 2, y, length, 10);
  box(ctx, bark, x + 6, y + 1, length - 5, 7);
  box(ctx, grain, x + 8, y + 1, length - 8, 2);
  box(ctx, dark, x, y + 2, 10, 6);
  box(ctx, cut, x + 2, y + 1, 6, 7);
  box(ctx, grain, x + 4, y + 3, 3, 3);
}

function wheel(ctx: Canvas, x: number, y: number) {
  for (let i = -8; i <= 8; i += 2) {
    const rim = Math.round(Math.sqrt(81 - i * i));
    for (const side of [-1, 1]) {
      box(ctx, dark, x + side * rim - 2, y + i, 4, 2);
      box(ctx, grain, x + side * rim - 1, y + i, 2, 2);
    }
  }
  for (const offset of [-9, 8]) box(ctx, dark, x - 5, y + offset, 10, 3);
  box(ctx, bark, x - 8, y, 17, 2);
  box(ctx, bark, x - 1, y - 8, 2, 17);
  box(ctx, iron, x - 3, y - 2, 6, 6);
  box(ctx, '#999276', x - 1, y, 2, 2);
}

export function drawWoodpile(ctx: Canvas, stage: number) {
  if (stage) {
    for (const [x, y, length] of [[22, 43, 20], [45, 50, 28], [66, 37, 16], [89, 46, 12]]) {
      box(ctx, shade, x + 2, y + 5, length + 5, 5);
      log(ctx, x, y, length);
      box(ctx, dark, x + length - 3, y, 6, 7);
    }
    return;
  }
  box(ctx, shade, 28, 45, 84, 8);
  log(ctx, 42, 19, 46);
  log(ctx, 34, 28, 56);
  log(ctx, 46, 30, 52);
  log(ctx, 26, 38, 58);
  log(ctx, 38, 40, 56);
  wheel(ctx, 88, 40);
}

function barrel(ctx: Canvas, x: number, y: number) {
  box(ctx, dark, x + 2, y, 16, 23);
  box(ctx, bark, x, y + 3, 20, 17);
  box(ctx, grain, x + 3, y + 2, 12, 19);
  box(ctx, cut, x + 4, y + 1, 11, 3);
  box(ctx, bark, x + 7, y + 4, 2, 17);
  for (const dy of [5, 16]) {
    box(ctx, iron, x, y + dy, 20, 3);
    box(ctx, '#8c896c', x + 2, y + dy, 10, 1);
  }
}

export function drawBricks(ctx: Canvas, stage: number) {
  function brick(x: number, y: number, width = 16) {
    box(ctx, '#493b30', x, y, width, 8);
    box(ctx, (x + y) % 3 ? '#885640' : '#99634a', x, y + 2, width - 2, 5);
    box(ctx, '#bd8964', x, y, width - 2, 2);
  }
  box(ctx, shade, 28, 45, 82, 7);
  if (stage < 2) {
    for (let x = 24; x < 104; x += 16) brick(x, 40);
    brick(30, 32);
    brick(46, 32);
    brick(26, 24);
    if (!stage) {
      brick(42, 24);
      brick(62, 32);
      brick(78, 32);
      brick(80, 24, 12);
    }
  } else {
    brick(26, 42, 12);
    brick(44, 46);
    brick(52, 38, 10);
    brick(86, 43);
    brick(16, 51, 8);
  }
  if (stage) {
    brick(68, 48, 12);
    brick(82, 52, 8);
    box(ctx, '#764632', 60, 55, 5, 3);
  }
}

export function drawShrub(ctx: Canvas, stage: number) {
  // Крона круглая, поэтому тень сходит к краям. Голые ветки тени не держат.
  if (stage) {
    drawBareBush(ctx, 40, 16, 48, 32);
    return;
  }
  ctx.fillStyle = shade;
  const radius = 20;
  for (let dy = -4; dy <= 4; dy += 2) {
    const half = Math.round(radius * Math.sqrt(1 - (dy / 5) ** 2));
    ctx.fillRect(66 - half, 47 + dy, half * 2, 2);
  }
  for (const [x, dx, height] of [[58, -2, 5], [62, 0, 8], [66, 2, 6], [70, 3, 3]]) {
    for (let i = 0; i < height; i++) box(ctx, dark, x + dx * i, 45 - i * 3, 4, 4);
  }
  for (const [x, y] of [[44, 30], [62, 28], [54, 21], [50, 33], [68, 34]]) {
    box(ctx, '#354821', x + 3, y + 2, 14, 12);
    box(ctx, '#465d24', x, y + 4, 19, 7);
    box(ctx, '#657c2e', x + 2, y + 1, 12, 7);
    box(ctx, '#8c993e', x + 4, y, 6, 3);
    box(ctx, '#879538', x, y + 5, 4, 2);
    box(ctx, '#34471e', x + 10, y + 8, 4, 3);
  }
}

export function drawCart(ctx: Canvas, stage: number) {
  if (stage === 2) {
    for (const [x, y, width] of [[10, 46, 33], [34, 39, 28], [49, 50, 40], [88, 42, 24]]) {
      box(ctx, shade, x + 3, y + 4, width, 5);
      box(ctx, dark, x, y, width, 6);
      box(ctx, grain, x + 2, y, width - 6, 2);
    }
    box(ctx, iron, 76, 37, 19, 3);
    box(ctx, iron, 78, 40, 3, 6);
    return;
  }
  box(ctx, shade, 22, 46, 89, 8);
  box(ctx, dark, 6, 37, 88, 5);
  box(ctx, grain, 6, 36, 32, 2);
  barrel(ctx, 40, 8);
  barrel(ctx, 64, 6);
  box(ctx, dark, 30, 23, 66, 17);
  for (const y of [24, 31]) {
    box(ctx, grain, 31, y, 62, 6);
    box(ctx, cut, 31, y, 62, 1);
    box(ctx, bark, 80, y, 13, 6);
  }
  for (const x of [34, 76, 89]) box(ctx, iron, x, 22, 4, 17);
  wheel(ctx, 46, 40);
  if (stage === 0) {
    wheel(ctx, 81, 40);
  } else {
    box(ctx, dark, 79, 38, 6, 10);
    box(ctx, iron, 92, 49, 22, 4);
    box(ctx, bark, 99, 46, 6, 10);
    box(ctx, grain, 89, 54, 14, 2);
  }
}

export function drawBarrels(ctx: Canvas, stage: number) {
  box(ctx, shade, 34, 46, 58, 7);
  if (stage) {
    log(ctx, 26, 43, 28);
    log(ctx, 55, 47, 34);
    box(ctx, iron, 70, 39, 4, 12);
    return;
  }
  barrel(ctx, 34, 19);
  barrel(ctx, 58, 25);
  box(ctx, dark, 30, 39, 52, 6);
  box(ctx, grain, 34, 39, 42, 2);
}

function pebble(ctx: Canvas, x: number, y: number, w: number, h: number) {
  box(ctx, shade, x + 2, y + h - 2, w, 4);
  box(ctx, '#39382c', x, y + 2, w, h - 2);
  box(ctx, '#585844', x + 1, y + 1, w - 2, h - 3);
  box(ctx, '#9b936f', x + 2, y, w - 5, 3);
  box(ctx, '#b4aa80', x + 3, y, Math.max(3, w - 10), 2);
}

export function drawStones(ctx: Canvas, stage: number, variant = 0) {
  // Группы разные, чтобы линия иконок не читалась как повтор одного валуна.
  const groups = [
    [[34, 28, 28, 18], [64, 36, 16, 10], [82, 32, 12, 8]],
    [[30, 34, 18, 12], [50, 26, 22, 14], [74, 36, 14, 9], [90, 30, 10, 7]],
    [[36, 32, 20, 13], [58, 28, 24, 15], [84, 36, 14, 9]],
  ] as const;
  const rocks = groups[variant] ?? groups[0];
  if (!stage) {
    for (const [x, y, w, h] of rocks) pebble(ctx, x, y, w, h);
    return;
  }
  const [x, y, w, h] = rocks[0];
  pebble(ctx, x - 4, y + 8, Math.round(w * 0.55), Math.max(6, h - 6));
  pebble(ctx, x + Math.round(w * 0.45), y + 10, Math.round(w * 0.5), Math.max(6, h - 7));
  for (const [px, py, pw, ph] of rocks.slice(1)) pebble(ctx, px + 2, py + 6, pw - 2, Math.max(5, ph - 3));
  box(ctx, '#39382c', x + 8, y + h + 4, 6, 3);
  box(ctx, '#9b936f', x + 18, y + h + 6, 5, 2);
}

export function drawSandbags(ctx: Canvas, stage: number) {
  box(ctx, shade, 22, 46, 78, 7);
  const bags = stage === 0
    ? [[28, 34], [48, 34], [68, 34], [38, 23], [58, 23], [48, 12]]
    : stage === 1
      ? [[28, 42], [48, 40], [68, 43], [40, 30], [60, 31]]
      : [[30, 48], [50, 45], [70, 49], [84, 46]];
  for (const [x, y] of bags) {
    box(ctx, '#756344', x, y, 18, 11);
    box(ctx, '#b09a6b', x + 2, y + 1, 13, 3);
    box(ctx, '#4e4634', x + 2, y + 9, 14, 2);
  }
}
