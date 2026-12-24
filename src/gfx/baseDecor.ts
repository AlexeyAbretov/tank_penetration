// Позиция кампании. До покупки на местах техники лежит лагерный хлам, после покупок рисунок собирается из установленных машин.
import type Phaser from 'phaser';

type Equipment = {
  machineGunOwned: boolean;
  wireOwned: boolean;
  flameOwned: boolean;
  laserOwned: boolean;
  salvoOwned: boolean;
};

const brass = [
  [18, 428, -16], [43, 435, 22], [11, 447, 10], [64, 425, -10],
  [32, 450, -26], [53, 448, 8], [27, 437, 24], [8, 434, -12],
];
export const maxBaseCasings = brass.length;

export function createBaseDecor(scene: Phaser.Scene, sandbox: boolean, gear: Equipment) {
  if (sandbox) return;
  const texture = scene.textures.createCanvas('base-decor', 248, 638);
  if (!texture) return;
  scene.add.image(0, 0, texture.key).setOrigin(0).setDepth(-0.05);
  let casings = 0;
  let ruined = false;
  let previous = '';

  const sync = (): void => {
    // Улучшения уже стоящей техники не требуют повторной загрузки текстуры.
    const state = [gear.machineGunOwned, gear.wireOwned, gear.flameOwned, gear.laserOwned,
      gear.salvoOwned, casings, ruined].join();
    if (state === previous) return;
    previous = state;
    paintBase(texture.getContext(), gear, casings, ruined);
    texture.refresh();
  };
  // Новая партия иначе оставляет холст пустым до первого выстрела или покупки.
  sync();

  return {
    sync,
    capture: () => casings,
    restore(count: number) {
      casings = count;
      sync();
    },
    shot() {
      if (ruined || casings >= maxBaseCasings) return;
      casings++;
      sync();
    },
    ruin() {
      ruined = true;
      sync();
    },
    destroy() { scene.textures.remove(texture.key); },
  };
}

// Эскизы и бой используют одни координаты. Все детали лежат ниже стволов и снарядов.
export function paintBase(ctx: CanvasRenderingContext2D, gear: Equipment, count: number, ruined = false): void {
  ctx.clearRect(0, 0, 248, 638);
  function rect(color: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function scorch(lobes: readonly (readonly [number, number, number, number])[], twist: number): void {
    let minX = 248;
    let minY = 638;
    let maxX = 0;
    let maxY = 0;
    for (const [cx, cy, rx, ry] of lobes) {
      minX = Math.min(minX, cx - rx - 8);
      minY = Math.min(minY, cy - ry - 8);
      maxX = Math.max(maxX, cx + rx + 8);
      maxY = Math.max(maxY, cy + ry + 8);
    }
    const x0 = Math.max(0, Math.floor(minX / 2) * 2);
    const y0 = Math.max(0, Math.floor(minY / 2) * 2);
    const x1 = Math.min(248, Math.ceil(maxX));
    const y1 = Math.min(638, Math.ceil(maxY));
    let seed = Math.imul(Math.round(twist * 10) + 3, 7919) + y0;
    for (let y = y0; y < y1; y += 2) {
      for (let x = x0; x < x1; x += 2) {
        seed = Math.imul(seed, 1664525) + 1013904223;
        const grain = (seed >>> 24) / 256;
        let d = Infinity;
        for (const [cx, cy, rx, ry] of lobes) {
          const nx = (x + 1 - cx) / rx;
          const ny = (y + 1 - cy) / ry;
          const ang = Math.atan2(ny, nx);
          // Край гуляет по углу, иначе доли снова складываются в ровный овал.
          const wobble = 1 + 0.2 * Math.sin(ang * 3 + twist) + 0.12 * Math.cos(ang * 5 - twist);
          d = Math.min(d, Math.hypot(nx, ny) / wobble);
        }
        if (d > 0.9 + grain * 0.16) continue;
        if (d > 0.72 && grain < 0.3) continue;
        rect(d < 0.42 ? '#1a1614d4' : d < 0.72 ? '#211c19b8' : '#2a2420a0', x, y, 2, 2);
      }
    }
  }
  const shadow = '#211b1880';
  const edge = '#292820';
  // Рваная кромка примятой травы привязана к месту, без случайных чисел боя.
  if (gear.wireOwned) {
    const paintStrip = (y: number, height: number, from = 166, to = 235): void => {
      const inset = (y * 37 % 17);
      const clip = (x: number, w: number, color: string, h = height): void => {
        const left = Math.max(x, from);
        const right = Math.min(x + w, to);
        if (right > left) rect(color, left, y, right - left, h);
      };
      clip(166 + inset, 67 - inset, '#76603866');
      clip(184 - inset, 36 + inset, '#4d432e66');
      clip(226 - inset, 9, '#ae905455', Math.min(3, height));
    };
    // Верх не идёт одной линией: иначе над спиралями остаётся ровный срез травы.
    for (let x = 166; x < 235; x += 4) {
      const top = 74 + (x * 29 % 7) + (x * 13 % 6);
      paintStrip(top, 90 - top, x, x + 4);
    }
    for (let y = 90; y < 628; y += 4) {
      paintStrip(y, 4);
    }
  } else {
    // Узкая тропа, колья и мотки лежат на месте будущей полосы и не держат пехоту.
    for (let y = 76; y < 626; y += 4) {
      const wobble = y * 13 % 7;
      rect('#6a5a3844', 188 + wobble % 3, y, 20, 3);
      rect('#8a734844', 194, y + 1, 8, 2);
    }
    for (const y of [92, 172, 252, 332, 412, 492, 572]) {
      rect(shadow, 197, y + 8, 6, 3);
      rect('#382f22', 196, y, 5, 10);
      rect('#69492e', 197, y, 3, 9);
      rect('#bc945d', 197, y, 3, 2);
    }
    for (const [cx, cy] of [[186, 208], [208, 368], [184, 528]]) {
      rect(shadow, cx - 11, cy + 5, 24, 4);
      for (const [dx, dy] of [[-8, -2], [-6, -5], [-2, -6], [3, -6], [7, -4], [9, 0],
        [7, 4], [3, 6], [-2, 6], [-6, 4], [-9, 0]]) {
        rect('#3d3c34', cx + dx, cy + dy, 3, 2);
      }
      rect('#6a5a40', cx - 2, cy - 1, 5, 2);
    }
  }
  function crate(x: number, y: number): void {
    rect(shadow, x + 2, y + 14, 28, 6);
    rect(edge, x, y, 26, 16);
    rect('#7a5430', x + 2, y + 2, 22, 12);
    rect('#a67c48', x + 2, y + 2, 22, 3);
    rect('#5a3c22', x + 12, y + 2, 2, 12);
  }
  function drum(x: number, y: number): void {
    rect(shadow, x + 2, y + 16, 16, 5);
    rect('#3a3428', x, y, 16, 18);
    rect('#6b5a38', x + 2, y + 2, 12, 14);
    rect('#c4a15a', x + 2, y + 2, 12, 3);
    rect('#3a3428', x + 2, y + 8, 12, 2);
  }
  if (gear.salvoOwned) {
    // Только следы под колёсами, чтобы не загромождать направляющие.
    for (let x = 4; x < 166; x += 10) {
      rect(shadow, x, 163, 7, 9);
      rect('#6c533d80', x + 3, 172, 7, 3);
    }
  } else {
    // Ящики и свёрнутый брезент лежат на месте будущей РСЗО и не закрывают ствол.
    rect('#6a5a3844', 10, 118, 142, 50);
    crate(16, 128);
    crate(48, 122);
    crate(80, 130);
    rect(shadow, 118, 142, 36, 8);
    rect('#4d5a3a', 116, 128, 38, 16);
    rect('#6d7a52', 118, 130, 34, 5);
    rect('#3a4430', 118, 138, 34, 4);
  }
  if (gear.flameOwned) {
    rect(shadow, 3, 291, 164, 23);
    for (let i = 0; i < 9; i++) {
      const x = 3 + i * 18;
      const y = 287 + i % 3;
      rect('#463321', x, y, 17, 22);
      rect(i % 2 ? '#906744' : '#a77d4e', x, y, 17, 17);
      rect('#ceab72', x, y + 15, 17, 2);
      rect('#67472f', x + 3, y + 5, 2, 8);
      rect(edge, x + 12, y + 11, 2, 2);
    }
  } else {
    // Бочки и запасные траки занимают площадку огнемёта, пока машины нет.
    drum(14, 258);
    drum(36, 252);
    drum(58, 260);
    for (let i = 0; i < 4; i++) {
      rect(shadow, 98, 276 + i * 5, 46, 4);
      rect('#3d3c34', 96, 272 + i * 5, 44, 4);
      rect('#6a6554', 98, 272 + i * 5, 40, 2);
    }
  }
  if (gear.machineGunOwned) {
    // Один ящик между гусеницами танка и башней лазера.
    rect(shadow, 103, 433, 54, 26);
    rect(edge, 100, 424, 52, 30);
    rect('#757340', 103, 429, 46, 21);
    rect('#494d30', 103, 443, 46, 7);
    rect('#b0a464', 102, 426, 48, 4);
    rect(edge, 101, 432, 50, 2);
    for (const x of [108, 139]) {
      rect('#343a2b', x, 425, 6, 27);
      rect('#999575', x, 432, 6, 5);
    }
    for (const x of [119, 125, 131]) rect('#efd182', x, 437, 3, 7);
  } else {
    // Деревянные ящики снабжения стоят там, где потом ляжет патронный ящик.
    crate(104, 430);
    crate(132, 434);
  }
  if (gear.laserOwned) {
    // Петля кабеля уходит под заднюю часть установки.
    for (const [color, width] of [[shadow, 10], ['#222222', 6], ['#80664a', 2]] as const) {
      ctx.beginPath();
      ctx.moveTo(56, 540);
      ctx.bezierCurveTo(4, 540, 7, 593, 57, 590);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    rect(shadow, 52, 583, 71, 31);
    rect(edge, 48, 573, 68, 36);
    rect('#727667', 51, 576, 62, 29);
    rect('#a5a28a', 52, 576, 60, 4);
    rect('#393e38', 55, 583, 33, 18);
    for (let y = 585; y < 601; y += 4) rect('#686a59', 57, y, 29, 2);
    rect(edge, 92, 583, 17, 18);
    rect(ruined ? '#49332a' : '#62e5cc', 95, 586, 11, 5);
    rect('#bf8545', 95, 595, 5, 3);
  } else {
    // Катушка и запасное колесо лежат ниже танка, пока нет лазера и генератора.
    rect(shadow, 18, 556, 28, 6);
    rect('#3a3428', 16, 536, 26, 22);
    rect('#6a5a40', 20, 540, 18, 14);
    rect('#3d3c34', 24, 544, 10, 6);
    rect('#8a7348', 27, 532, 4, 8);
    rect(shadow, 78, 568, 28, 6);
    rect('#2f2e28', 74, 546, 30, 24);
    rect('#5a584c', 80, 552, 18, 12);
    rect('#8c896c', 86, 556, 6, 4);
  }
  for (let i = 0; i < count; i++) {
    const [x, y, angle] = brass[i];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * Math.PI / 180);
    rect(shadow, -7, -2, 16, 8);
    rect('#553619', -8, -3, 16, 7);
    rect('#b47d31', -7, -2, 13, 5);
    rect('#f5ce77', -7, -2, 11, 2);
    rect('#88501e', 5, -4, 2, 9);
    ctx.restore();
  }
  if (ruined) {
    // У каждой машины свой след: гусеницы, настил, кабель и колёса оставляют разную сажу.
    scorch([[26, 418, 20, 9], [56, 420, 24, 10], [88, 418, 26, 9], [120, 416, 24, 10],
      [148, 414, 16, 8], [64, 408, 46, 7], [38, 426, 18, 8]], 0.4);
    if (gear.flameOwned) {
      scorch([[22, 308, 18, 9], [58, 310, 20, 11], [94, 308, 20, 9], [130, 310, 20, 11],
        [156, 306, 14, 9], [48, 324, 14, 12], [106, 328, 16, 13], [138, 322, 12, 10]], 1.8);
    }
    if (gear.laserOwned) {
      scorch([[90, 548, 26, 11], [70, 556, 16, 10], [48, 546, 14, 13], [38, 568, 11, 16]], 2.7);
    }
    if (gear.salvoOwned) {
      scorch([[28, 174, 13, 11], [62, 176, 13, 11], [108, 174, 15, 11], [142, 170, 15, 13],
        [48, 168, 28, 6], [100, 166, 30, 6]], 3.5);
    }
  }
}
