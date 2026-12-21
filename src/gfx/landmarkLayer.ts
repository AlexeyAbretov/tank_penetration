// Повреждения закрывают только нужный участок фона. Все координаты в пикселях исходной поляны.
import type Phaser from 'phaser';
import { bricks, Landmarks, shrub, stones, type LandmarkState } from '@/systems/combat/Landmarks';
import { groundDepth } from './groundDepth';
import { drawBareBush } from './bareBush';
import { drawBricks, drawShrub, drawStones } from './lowerLandmarks';

export function createLandmarkLayer(scene: Phaser.Scene, sandbox: boolean) {
  // Песочница оставляет исходную поляну: указатель, ящики, камни и нижние стенки туда не кладут.
  if (sandbox) return;
  const texture = scene.textures.createCanvas('field-landmarks', 1024, 152);
  if (!texture) return;
  const ground = scene.textures.createCanvas('landmark-ground', 768, 168);
  if (!ground) {
    scene.textures.remove(texture.key);
    return;
  }
  const field = scene.textures.get('battlefield').getSourceImage() as CanvasImageSource;
  const lower = [
    // lowerObject(scene, woodpile, drawWoodpile),
    ...bricks.map((brick) => lowerObject(scene, brick, drawBricks)),
    ...shrub.map((shrub) => lowerObject(scene, shrub, drawShrub)),
    ...stones.map((group, variant) => lowerObject(scene, group,
      (ctx, stage) => drawStones(ctx, stage, variant))),
    // lowerObject(scene, cart, drawCart),
    // lowerObject(scene, barrels, drawBarrels),
    // lowerObject(scene, sandbags, drawSandbags),
  ];
  // Трава закрывает прежнюю крону на фоне, но пропускает поверх себя следы и напалм.
  scene.add.image(220, 0, ground.key).setOrigin(0).setDepth(-0.4);
  // Ориентиры должны перекрывать огонь на земле, но оставаться под техникой.
  scene.add.image(220, 0, texture.key).setOrigin(0).setDepth(0.3);
  const ctx = texture.getContext();
  const turf = ground.getContext();
  turf.translate(-220, 0);
  ctx.translate(-220, 0);
  const paint = (state: LandmarkState) => {
    for (const object of lower) object?.paint(state);
    turf.clearRect(220, 0, 768, 168);
    ctx.clearRect(220, 0, 1024, 152);
    drawGround(turf, field, state);
    draw(ctx, field, state);
    ground.refresh();
    texture.refresh();
  };
  paint({});
  return {
    landmarks: new Landmarks(paint),
    destroy() {
      for (const object of lower) object?.destroy();
      scene.textures.remove(ground.key);
      scene.textures.remove(texture.key);
    },
  };
}

function lowerObject(scene: Phaser.Scene, site: { id: keyof LandmarkState; x: number; y: number; max: number },
  drawObject: (ctx: CanvasRenderingContext2D, stage: number) => void) {
  const texture = scene.textures.createCanvas('landmark-' + site.id, 128, 64);
  if (!texture) return;
  const scale = 1.35;
  const image = scene.add.image(site.x - 64, site.y - 48, texture.key)
    .setOrigin(0);
  const ctx = texture.getContext();
  let previous = -1;
  return {
    paint(state: LandmarkState) {
      const stage = state[site.id] ?? 0;
      if (stage === previous) return;
      previous = stage;
      // Передняя кромка чуть ниже основания. Полностью разрушенный объект лежит под ногами.
      image.setDepth(stage === site.max ? 0.3 : groundDepth(site.y + 4));
      ctx.clearRect(0, 0, 128, 64);
      const canScale = typeof ctx.scale === 'function';
      if (canScale) {
        ctx.save();
        ctx.translate(64, 48);
        ctx.scale(scale, scale);
        ctx.translate(-64, -48);
      }
      drawObject(ctx, stage);
      if (canScale) ctx.restore();
      texture.refresh();
    },
    destroy() { scene.textures.remove(texture.key); },
  };
}

// Левая и правая границы кроны, ствола и старой тени по высоте исходного поля.
// У ограды край проходит между ветвями и кустом.
const treeOutline = [
  [0, 666, 750], [20, 648, 762], [42, 644, 776], [64, 626, 782],
  [76, 626, 772], [86, 641, 766], [94, 654, 760], [100, 660, 760],
  [108, 678, 762], [114, 676, 794], [122, 664, 814], [132, 662, 818],
  [140, 672, 810], [148, 704, 782], [162, 730, 754],
];

function grassRow(ctx: CanvasRenderingContext2D, field: CanvasImageSource,
  x: number, y: number, width: number, sourceX: number, sourceY: number, alpha: number) {
  ctx.globalAlpha = alpha;
  ctx.drawImage(field, sourceX, sourceY, width, 2, x, y, width, 2);
  for (let d = 0; d < 10; d += 2) {
    ctx.globalAlpha = alpha * (10 - d) / 12;
    for (const offset of [-d - 2, width + d]) {
      ctx.drawImage(field, sourceX + offset, sourceY, 2, 2, x + offset, y, 2, 2);
    }
  }
  ctx.globalAlpha = 1;
}

function drawTreeGround(ctx: CanvasRenderingContext2D, field: CanvasImageSource, stump: boolean) {
  // На этом участке луга оттенки идут от светлого к тёмному в обратном порядке.
  // Каждая строка ложится один раз, без стыков между кроной, стволом и тенью.
  for (let i = 1; i < treeOutline.length; i++) {
    const [top, left, right] = treeOutline[i - 1];
    const [bottom, endLeft, endRight] = treeOutline[i];
    for (let y = top; y < bottom; y += 2) {
      const t = (y - top) / (bottom - top);
      const x = Math.round(left + (endLeft - left) * t);
      const width = Math.round(right + (endRight - right) * t) - x;
      const alpha = Math.min(1, (162 - y) / 14);
      grassRow(ctx, field, x, y, width, x + 120, 538 - y, alpha);
    }
  }
  ctx.fillStyle = '#2119114d';
  const radius = stump ? 24 : 42;
  for (let dy = -6; dy <= 6; dy += 2) {
    const half = Math.round(radius * Math.sqrt(1 - (dy / 7) ** 2));
    ctx.fillRect(694 + radius - half, 134 + dy, half * 2, 2);
  }
}

function drawGround(ctx: CanvasRenderingContext2D, field: CanvasImageSource, state: LandmarkState) {
  // Край травы плавно сходит на нет за пределами старого силуэта.
  function grass(x: number, y: number, w: number, h: number) {
    for (let row = -8; row < h + 8; row += 2) {
      const alpha = Math.min(1, (row + 10) / 10, (h + 8 - row) / 10);
      const top = y + row;
      grassRow(ctx, field, x, top, w, x - 174, top + 180, alpha);
    }
  }
  if (state.tree) drawTreeGround(ctx, field, state.tree === 2);
  if (state.bush) grass(924, 56, 48, 36);
  if (state.wall) grass(464, 62, 66, 44);
}

function draw(ctx: CanvasRenderingContext2D, field: CanvasImageSource, state: LandmarkState) {
  const char = '#332d24';
  const bark = '#67492c';
  const light = '#af8851';
  const shade = '#21191166';
  function box(color: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function branch(x: number, y: number, dx: number, dy: number, steps: number, size: number) {
    for (let i = 0; i < steps; i++) {
      box(char, x, y, size, size);
      box(bark, x, y, 2, size - 2);
      x += dx;
      y += dy;
    }
  }
  // Указатель и ящики стоят на чистой траве. Вместе с досками исчезают их тени.
  if (state.signpost) {
    box(shade, 1076, 130, 16, 5);
    box(char, 1076, 120, 8, 13);
    box(bark, 1077, 118, 4, 13);
    box(light, 1077, 118, 3, 3);
    for (const [x, y, w] of [[1058, 134, 15], [1086, 138, 22], [1092, 128, 8]]) {
      box(char, x, y + 2, w, 4);
      box(bark, x, y, w, 4);
      box(light, x, y, w - 3, 1);
    }
  } else {
    box(shade, 1075, 130, 34, 5);
    box(char, 1076, 84, 8, 49);
    box(bark, 1077, 84, 5, 46);
    box(light, 1077, 84, 2, 44);
    for (let row = 0; row < 7; row++) {
      const inset = Math.abs(row - 3) * 2;
      box(char, 1056 + inset, 90 + row * 2, 44 - inset, 2);
      if (row > 0 && row < 6) box('#926d40', 1058 + inset, 90 + row * 2, 40 - inset, 2);
    }
    box(light, 1063, 90, 36, 2);
    box(char, 1079, 96, 2, 2);
    box('#805e36', 1068, 107, 30, 7);
    box(light, 1068, 107, 30, 1);
    box(char, 1068, 113, 30, 2);
  }

  function crate(x: number, y: number) {
    box(char, x, y, 30, 21);
    box('#87683e', x + 2, y + 2, 26, 16);
    box('#59442b', x + 23, y + 2, 5, 17);
    for (const dy of [6, 12]) box(bark, x + 2, y + dy, 21, 2);
    for (let i = 0; i < 7; i++) box(light, x + 4 + i * 2, y + 15 - i * 2, 4, 3);
    box('#b2925a', x + 1, y, 26, 3);
    box('#483b29', x + 20, y + 3, 2, 16);
  }
  if (state.crates !== 2) {
    box(shade, 1158, 106, 74, 8);
    crate(1158, 89);
    crate(1190, 91);
    if (!state.crates) crate(1174, 69);
  }
  if (state.crates) {
    for (const [x, y, w] of [[1150, 113, 18], [1176, 117, 10], [1206, 114, 22]]) {
      box(char, x, y, w, 4);
      box('#987248', x, y, w - 4, 2);
    }
    if (state.crates === 2) {
      box(shade, 1158, 105, 60, 7);
      box(char, 1160, 102, 24, 7);
      box(bark, 1162, 100, 18, 5);
      box(light, 1162, 100, 14, 1);
      branch(1188, 108, 4, -2, 6, 5);
      branch(1194, 102, 3, 2, 5, 4);
    }
  }
  // Из исходного рисунка над огнём остаётся только силуэт дерева без земли и тени.
  function silhouette(points: number[][]) {
    ctx.save();
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.clip();
    ctx.drawImage(field, 0, 0);
    ctx.restore();
  }
  if (!state.tree) {
    silhouette([[631, 73], [644, 56], [658, 54], [651, 28], [678, 4], [704, 0],
      [741, 7], [777, 61], [751, 90], [708, 99], [654, 89]]);
  }
  if (state.tree !== 2) {
    silhouette([[706, 94], [721, 97], [723, 115], [753, 92], [755, 97],
      [724, 123], [724, 129], [709, 129], [708, 123], [681, 116], [681, 110], [708, 117]]);
  }
  silhouette([[709, 123], [724, 123], [735, 137], [731, 141], [723, 135],
    [709, 135], [698, 141], [698, 137]]);
  if (state.tree) {
    if (state.tree === 1) {
      branch(710, 98, -1, -4, 14, 12);
      branch(708, 86, -4, -2, 10, 7);
      branch(684, 72, -1, -4, 5, 5);
      branch(708, 76, 4, -3, 10, 7);
      branch(728, 60, 1, -4, 6, 5);
      branch(700, 52, -3, -3, 5, 6);
      box(light, 698, 46, 8, 2);
      box(light, 744, 49, 5, 2);
    } else {
      box(char, 706, 116, 18, 12);
      box(bark, 709, 118, 8, 13);
      box(light, 708, 116, 13, 4);
      box(bark, 712, 117, 6, 2);
      box(char, 706, 110, 4, 8);
      box(char, 720, 113, 3, 6);
    }
  }
  if (state.bush) {
    drawBareBush(ctx, 926, 52, 48, 32);
  }
  if (state.rock) {
    for (const [x, y] of [[346, 92], [344, 96], [348, 100], [346, 104], [344, 108]]) {
      box('#b4aa80', x - 2, y, 2, 4);
      box('#39382c', x, y, 4, 4);
    }
    box('#585844', 331, 112, 10, 5);
    box('#9b936f', 333, 111, 6, 3);
  }
  if (state.wall) {
    for (const [x, y, w] of [[462, 90, 18], [480, 98, 12], [500, 94, 20],
      [516, 91, 12], [472, 105, 10], [493, 109, 8], [510, 104, 14]]) {
      box(shade, x + 3, y + 5, w + 4, 6);
      box('#53503a', x, y, w, 9);
      box('#898361', x, y, w, 5);
      box('#b4aa80', x + 2, y, w - 4, 2);
    }
  }

  for (const x of [226, 254, 282]) {
    const top = state.fence ? 86 + x % 5 : 68;
    box(shade, x, 94, 14, 5);
    box(char, x, top, 7, 97 - top);
    box(bark, x, top, 5, 95 - top);
    box(light, x, top, 5, 2);
  }
  if (state.fence) {
    for (const [x, y, w] of [[232, 98, 16], [242, 89, 8], [262, 102, 22], [270, 92, 6]]) {
      box(bark, x, y, w, 4);
      box(light, x, y, w - 3, 1);
    }
  } else {
    for (const y of [74, 85]) {
      box(char, 224, y, 66, 6);
      box(bark, 224, y, 65, 4);
      box(light, 224, y, 65, 1);
    }
  }
}
