// Старые следы лежат на полосах под техникой. Камера скрывает их при сужении поля.
import Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { cellSize, GroundDamage, shellCraterSize, shellRadius } from '@/systems/combat/GroundDamage';
import { craterImages } from './craters';

const stripWidth = 256;
const keys = Object.keys(craterImages);
const around = [-cellSize, 0, cellSize] as const;
type Shade = { dirt: number; ash: number; wear: number };

function cellKey(x: number, y: number): number {
  return x * 1024 + y;
}

export function createGroundMarks(scene: Phaser.Scene, sandbox: boolean) {
  if (sandbox) return;
  const strips = new Map<number, Phaser.Textures.CanvasTexture>();
  const dirty = new Set<Phaser.Textures.CanvasTexture>();
  const pending = new Set<number>();
  const shades = new Map<number, Shade>();
  const fresh = new Set<Phaser.GameObjects.Image>();

  function occupied(x: number, y: number): boolean {
    const shade = shades.get(cellKey(x, y));
    return !!shade && Math.max(shade.dirt, shade.ash, shade.wear) > 0;
  }

  // Соседние ячейки складываются в пятно: иначе контур повторяет прямые углы сетки.
  function cover(px: number, py: number): number {
    let sum = 0;
    const col = Math.floor(px / cellSize);
    const row = Math.floor(py / cellSize);
    for (let c = col - 1; c <= col + 1; c++) {
      for (let r = row - 1; r <= row + 1; r++) {
        if (c < 0 || r < 0 || !occupied(c * cellSize, r * cellSize)) continue;
        const dx = px + 0.5 - (c + 0.5) * cellSize;
        const dy = py + 0.5 - (r + 0.5) * cellSize;
        const t = Math.max(0, 1 - Math.hypot(dx, dy) / 7.6);
        sum += t * t;
      }
    }
    return sum;
  }

  function drawCell(x: number, y: number): void {
    const shade = shades.get(cellKey(x, y));
    if (!shade) return;
    const leftEdge = x - x % stripWidth;
    const strip = strips.get(leftEdge);
    if (!strip) return;
    const ctx = strip.getContext();
    const { dirt, ash, wear } = shade;
    const level = Math.max(dirt, ash, wear);
    ctx.fillStyle = wear > Math.max(dirt, ash) ? '#626036' : ash >= dirt ? '#282524' : '#81532e';
    ctx.clearRect(x - leftEdge, y, cellSize, cellSize);
    // Зерно привязано к месту и не расходует случайные числа боя.
    let seed = (x + 1) * 7919 + y;
    for (let j = 0; j < cellSize; j += 2) {
      for (let i = 0; i < cellSize; i += 2) {
        seed = Math.imul(seed, 1664525) + 1013904223;
        const grain = (seed >>> 24) / 256;
        if (grain < 0.32 - level * 0.1) continue;
        ctx.globalAlpha = 0.12 + level * 0.12 + grain * 0.17;
        for (let dj = 0; dj < 2; dj++) {
          for (let di = 0; di < 2; di++) {
            if (cover(x + i + di, y + j + dj) < 0.22 + (0.5 - grain) * 0.04) continue;
            ctx.fillRect(x - leftEdge + i + di, y + j + dj, 1, 1);
          }
        }
      }
    }
    dirty.add(strip);
  }

  function paint(x: number, y: number, dirt: number, ash: number, wear: number): void {
    const left = x - x % stripWidth;
    let strip = strips.get(left);
    if (!strip) {
      strip = scene.textures.createCanvas(`ground-${left}`, stripWidth, GAME.bannerY) ?? undefined;
      if (!strip) return;
      strips.set(left, strip);
      scene.add.image(left, 0, strip.key).setOrigin(0).setDepth(-0.25);
    }
    shades.set(cellKey(x, y), { dirt, ash, wear });
    // Край соседней ячейки зависит от новой занятости. Рисунок собирается один раз за кадр.
    for (const dx of around) {
      for (const dy of around) {
        if (occupied(x + dx, y + dy)) pending.add(cellKey(x + dx, y + dy));
      }
    }
  }

  function flush(): void {
    for (const key of pending) drawCell(Math.floor(key / 1024), key % 1024);
    pending.clear();
    for (const strip of dirty) strip.refresh();
    dirty.clear();
  }

  function remove(image: Phaser.GameObjects.Image): void {
    fresh.delete(image);
    scene.tweens.killTweensOf(image);
    image.destroy();
  }

  const ground = new GroundDamage(paint);
  // Снимок видит каждый удар сразу. На видеокарту полоса уходит один раз за кадр.
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, flush);
  function mark(kind: 'shell' | 'fire', x: number, y: number, radius?: number): void {
    if (!ground.stamp(kind, x, y, radius)) return;
    if (kind !== 'shell') return;
    const crater = shellCraterSize(radius);
    for (const image of fresh) {
      if (Math.abs(image.x - x) < crater.x && Math.abs(image.y - y) < crater.y) remove(image);
    }
    if (fresh.size >= 16) {
      const oldest = fresh.values().next().value;
      if (oldest) remove(oldest);
    }
    const key = keys[Math.floor(x + y) % keys.length];
    const image = scene.add.image(x, y, key).setDepth(-0.1).setScale(0.32 * (crater.x / shellRadius.x));
    fresh.add(image);
    scene.tweens.add({
      targets: image, alpha: 0, duration: 3000,
      onComplete: () => { fresh.delete(image); image.destroy(); },
    });
  }

  return {
    mark,
    capture: () => ground.capture(),
    restore(saved: number[]) {
      ground.restore(saved);
      flush();
    },
    destroy() {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, flush);
      dirty.clear();
      pending.clear();
      shades.clear();
      // Список изображений и твины при SHUTDOWN снимает Phaser, текстуры общие для сцен.
      for (const strip of strips.values()) scene.textures.remove(strip.key);
      strips.clear();
      fresh.clear();
    },
  };
}
