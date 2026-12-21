// Старые следы лежат на полосах под техникой. Камера скрывает их при сужении поля.
import Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { cellSize, GroundDamage, shellRadius } from '@/systems/combat/GroundDamage';
import { craterImages } from './craters';

const stripWidth = 256;
const keys = Object.keys(craterImages);

export function createGroundMarks(scene: Phaser.Scene, sandbox: boolean) {
  if (sandbox) return;
  const strips = new Map<number, Phaser.Textures.CanvasTexture>();
  const dirty = new Set<Phaser.Textures.CanvasTexture>();
  const fresh = new Set<Phaser.GameObjects.Image>();

  function paint(x: number, y: number, dirt: number, ash: number, wear: number): void {
    const left = x - x % stripWidth;
    let strip = strips.get(left);
    if (!strip) {
      strip = scene.textures.createCanvas(`ground-${left}`, stripWidth, GAME.bannerY) ?? undefined;
      if (!strip) return;
      strips.set(left, strip);
      scene.add.image(left, 0, strip.key).setOrigin(0).setDepth(-0.25);
    }
    const ctx = strip.getContext();
    const level = Math.max(dirt, ash, wear);
    ctx.fillStyle = wear > Math.max(dirt, ash) ? '#626036' : ash >= dirt ? '#282524' : '#81532e';
    ctx.clearRect(x - left, y, cellSize, cellSize);
    // Зерно привязано к месту и не расходует случайные числа боя.
    let seed = (x + 1) * 7919 + y;
    for (let j = 0; j < cellSize; j += 2) {
      for (let i = 0; i < cellSize; i += 2) {
        seed = Math.imul(seed, 1664525) + 1013904223;
        const grain = (seed >>> 24) / 256;
        if (grain < 0.32 - level * 0.1) continue;
        ctx.globalAlpha = 0.12 + level * 0.12 + grain * 0.17;
        ctx.fillRect(x - left + i, y + j, 2, 2);
      }
    }
    dirty.add(strip);
  }

  function flush(): void {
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
  function mark(kind: 'shell' | 'fire', x: number, y: number): void {
    if (!ground.stamp(kind, x, y)) return;
    if (kind !== 'shell') return;
    for (const image of fresh) {
      if (Math.abs(image.x - x) < shellRadius.x && Math.abs(image.y - y) < shellRadius.y) remove(image);
    }
    if (fresh.size >= 16) {
      const oldest = fresh.values().next().value;
      if (oldest) remove(oldest);
    }
    const key = keys[Math.floor(x + y) % keys.length];
    const image = scene.add.image(x, y, key).setDepth(-0.1).setScale(0.32);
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
      // Список изображений и твины при SHUTDOWN снимает Phaser, текстуры общие для сцен.
      for (const strip of strips.values()) scene.textures.remove(strip.key);
      strips.clear();
      fresh.clear();
    },
  };
}
