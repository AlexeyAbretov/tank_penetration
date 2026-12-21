// Остаток куста: голые развилки и немного листвы у подошвы.
type Canvas = CanvasRenderingContext2D;

const bark = '#6b4428';
const barkDark = '#3c2816';
const leaf = '#465d24';
const leafLite = '#657c2e';
const leafDark = '#354821';

const limbs: [number, number, number, number][] = [
  [0.42, 0.92, 0.34, 0.68],
  [0.5, 0.94, 0.5, 0.58],
  [0.58, 0.92, 0.68, 0.66],
  [0.34, 0.68, 0.2, 0.48],
  [0.34, 0.68, 0.36, 0.36],
  [0.5, 0.58, 0.4, 0.3],
  [0.5, 0.58, 0.62, 0.28],
  [0.5, 0.66, 0.5, 0.2],
  [0.68, 0.66, 0.82, 0.46],
  [0.68, 0.66, 0.74, 0.34],
  [0.2, 0.48, 0.12, 0.38],
  [0.36, 0.36, 0.28, 0.24],
  [0.62, 0.28, 0.7, 0.18],
  [0.82, 0.46, 0.9, 0.36],
  [0.74, 0.34, 0.84, 0.24],
];

const clumps: [number, number, number, number][] = [
  [0.34, 0.9, 0.16, 0.08],
  [0.5, 0.94, 0.22, 0.1],
  [0.66, 0.9, 0.16, 0.08],
];

const bits: [number, number, number][] = [
  [0.22, 0.88, 0],
  [0.4, 0.96, 1],
  [0.5, 0.98, 2],
  [0.6, 0.95, 0],
  [0.78, 0.88, 1],
];

export function drawBareBush(ctx: Canvas, x: number, y: number, w: number, h: number) {
  for (const [x0, y0, x1, y1] of limbs) {
    twig(ctx, x + w * x0, y + h * y0, x + w * x1, y + h * y1);
  }
  // Листва ложится поверх корней, иначе ветки торчат прямо из земли.
  for (const [fx, fy, rx, ry] of clumps) {
    puff(ctx, x + w * fx, y + h * fy, w * rx, h * ry);
  }
  for (const [fx, fy, kind] of bits) {
    leafBit(ctx, Math.round(x + fx * (w - 1)), Math.round(y + fy * (h - 1)), kind);
  }
}

function twig(ctx: Canvas, x0: number, y0: number, x1: number, y1: number) {
  const steps = Math.max(1, Math.round(Math.abs(x1 - x0) + Math.abs(y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = Math.round(x0 + (x1 - x0) * t);
    const py = Math.round(y0 + (y1 - y0) * t);
    ctx.fillStyle = bark;
    ctx.fillRect(px, py, 1, 1);
    ctx.fillStyle = barkDark;
    ctx.fillRect(px + 1, py, 1, 1);
  }
}

function puff(ctx: Canvas, cx: number, cy: number, rx: number, ry: number) {
  if (rx < 1 || ry < 1) return;
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  for (let py = Math.floor(cy - ry); py <= Math.ceil(cy + ry); py++) {
    for (let px = Math.floor(cx - rx); px <= Math.ceil(cx + rx); px++) {
      const dx = px + 0.5 - cx;
      const dy = py + 0.5 - cy;
      const e = (dx * dx) / rx2 + (dy * dy) / ry2;
      if (e > 1) continue;
      let tint = leaf;
      if (dx < -rx * 0.15 && dy < 0) tint = leafLite;
      if (e > 0.78 || dy > ry * 0.35) tint = leafDark;
      ctx.fillStyle = tint;
      ctx.fillRect(px, py, 1, 1);
    }
  }
}

function leafBit(ctx: Canvas, x: number, y: number, kind: number) {
  if (kind === 0) {
    px(ctx, x, y, leaf);
    px(ctx, x + 1, y, leaf);
    px(ctx, x + 2, y, leafDark);
    px(ctx, x + 1, y - 1, leafLite);
  } else if (kind === 1) {
    px(ctx, x, y, leafDark);
    px(ctx, x + 1, y, leaf);
    px(ctx, x + 1, y - 1, leafLite);
    px(ctx, x + 2, y - 1, leaf);
  } else {
    px(ctx, x, y, leaf);
    px(ctx, x, y - 1, leaf);
    px(ctx, x, y - 2, leafDark);
    px(ctx, x + 1, y - 2, leafLite);
  }
  px(ctx, x + 1, y + 1, leafDark);
}

function px(ctx: Canvas, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}
