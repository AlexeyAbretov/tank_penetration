// Позиция кампании. После покупки и загрузки рисунок собирается из установленных машин.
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
    for (let y = 74; y < 628; y += 4) {
      const inset = (y * 37 % 17);
      rect('#76603866', 166 + inset, y, 67 - inset, 4);
      rect('#4d432e66', 184 - inset, y, 36 + inset, 4);
      rect('#ae905455', 226 - inset, y, 9, 3);
    }
  }
  if (gear.salvoOwned) {
    // Только следы под колёсами, чтобы не загромождать направляющие.
    for (let x = 4; x < 166; x += 10) {
      rect(shadow, x, 163, 7, 9);
      rect('#6c533d80', x + 3, 172, 7, 3);
    }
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
