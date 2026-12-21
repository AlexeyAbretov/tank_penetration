// Бомбардировщик: пролёт над полем и очередь бомб на одной линии от завесы до края поля.
// Покупка в магазине открывает вызов по клавише 6 и по иконке на HUD.
// Высоту выбирает CombatSystem. Пролётом и разрывами управляет BomberAbility.

import Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { bombBoomAt } from '@/gfx/bombBoom';
import { setTextureFilter } from '@/gfx/textureFilter';
import { craterReach, placeCrater } from '@/gfx/craters';
import { playBoom } from '@/sounds/BoomSounds';
import { cooldownFor, maxProgressCooldownLevel, maxShopCooldownLevel } from '../cooldown';

export type BomberFlight = {
  cancel(): void;
};

export class BomberStrike {
  static readonly iconKey = 'bomber-icon';
  static readonly planeKey = 'bomber';
  static readonly bombKey = 'air-bomb';
  // Пути буквальные: singlefile-сборка подменяет каждый на data:.
  static readonly iconPath = 'assets/abilities/bomber-icon.png';
  static readonly planePath = 'assets/abilities/bomber.png';
  static readonly bombPath = 'assets/abilities/air-bomb.png';
  static readonly iconRadius = 30;
  // Холст самолёта. Нос смотрит вправо, поэтому пролёт идёт слева направо.
  static readonly frame = { w: 168, h: 72 };
  // Холст бомбы. Носик у нижнего края: origin спрайта стоит на острие.
  static readonly bombFrame = { w: 32, h: 64 };

  static readonly shop = {
    cost: 1000,
    damage: 100,
    cooldownMs: 3 * 60_000,
    craterMs: 5_000,
    // Пехота на этой линии в круге получает урон. Соседняя дорожка (72 px) уже вне круга.
    blastRadius: 40,
    // Самый широкий шаг вдоль линии. Меньше двух радиусов: чаши заходят друг на друга.
    gap: 36,
    fallMs: 460,
    // Высота пролёта. Ниже неё — полоса, где ходят враги.
    flyY: 78,
    // Пиксели в секунду. Поле 1280 самолёт проходит чуть дольше двух секунд.
    speed: 560,
    // Автопролёт ждёт наземную линию, наземного босса или тесное наземное поле. Воздух в счёт не входит.
    autoLine: 3,
    autoCrowd: 8,
    autoCritical: 0.3,
  };

  // Вместе с магазином очков откат не короче 1 минуты. У каждого магазина свой запас в 1 минуту.
  // Шаг — 0,1 минуты.
  private static readonly cooldown = {
    cooldownMs: BomberStrike.shop.cooldownMs,
    minCooldownMs: 60_000,
    cooldownStepMs: 6_000,
    shopCutMsMax: 60_000,
    progressCutMsMax: 60_000,
  };

  static readonly maxShopCooldownLevel = maxShopCooldownLevel(BomberStrike.cooldown);
  static readonly maxProgressCooldownLevel = maxProgressCooldownLevel(BomberStrike.cooldown);

  static cooldownFor(shopLevel: number, progressLevel: number): number {
    return cooldownFor(shopLevel, progressLevel, BomberStrike.cooldown);
  }

  // Полоса высот, где ходят враги. Края линии по горизонтали считает impacts.
  static readonly field = {
    minY: 168,
    maxY: 544,
  };

  static preload(scene: Phaser.Scene): void {
    scene.load.image(BomberStrike.planeKey, BomberStrike.planePath);
    scene.load.image(BomberStrike.bombKey, BomberStrike.bombPath);
    if (!scene.textures.exists(BomberStrike.iconKey)) {
      scene.load.image(BomberStrike.iconKey, BomberStrike.iconPath);
    }
  }

  static ensureTextures(scene: Phaser.Scene): void {
    for (const key of [BomberStrike.planeKey, BomberStrike.bombKey, BomberStrike.iconKey]) {
      if (scene.textures.exists(key)) {
        setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
      }
    }
  }

  // Одна высота от правого края завесы до правого края поля.
  // pastX даёт бой: бомбардировщик не знает, где стоит стена.
  // Первая бомба сразу за этой плоскостью, чаша не заходит на сторону базы.
  // Последняя — у края поля, чаша остаётся в кадре. Шаг не шире gap, края заняты.
  static impacts(pastX: number, y: number): { x: number; y: number }[] {
    const reach = craterReach();
    const field = BomberStrike.field;
    const yLine = Phaser.Math.Clamp(Math.round(y), field.minY, field.maxY);
    const left = Math.ceil(pastX + reach);
    const right = Math.max(left, Math.floor(GAME.width - reach));
    const span = right - left;
    if (span <= 0) {
      return [{ x: left, y: yLine }];
    }
    const steps = Math.ceil(span / BomberStrike.shop.gap);
    const step = span / steps;
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i <= steps; i += 1) {
      points.push({ x: Math.round(left + i * step), y: yLine });
    }
    return points;
  }

  // Самолёт пересекает поле слева направо и роняет бомбу над каждой точкой.
  // onImpact — взрыв, когда носик сел. Отмена гасит и самолёт, и бомбы, которые ещё летят.
  // onDone зовётся, когда самолёт ушёл с поля: автопролёт к этому моменту уже может ждать следующий заход.
  static pass(
    scene: Phaser.Scene,
    points: { x: number; y: number }[],
    onImpact: (x: number, y: number) => void,
    onDone?: () => void,
  ): BomberFlight {
    const shop = BomberStrike.shop;
    const startX = -BomberStrike.frame.w / 2;
    const endX = GAME.width + BomberStrike.frame.w / 2;
    const duration = ((endX - startX) / shop.speed) * 1000;
    const plane = scene.add
      .image(startX, shop.flyY, BomberStrike.planeKey)
      .setOrigin(0.5, 0.5)
      .setDepth(19);
    let cancelled = false;
    const drops: { cancel(): void }[] = [];
    const timers: Phaser.Time.TimerEvent[] = [];

    const tween = scene.tweens.add({
      targets: plane,
      x: endX,
      duration,
      ease: 'Linear',
      onComplete: () => {
        if (!cancelled && plane.scene) {
          plane.destroy();
        }
        if (!cancelled) {
          onDone?.();
        }
      },
    });

    // Бомба выходит из-под брюха, когда нос самолёта поравнялся с точкой.
    const belly = shop.flyY + BomberStrike.frame.h / 2;
    for (const point of points) {
      const delay = Math.max(0, ((point.x - startX) / shop.speed) * 1000);
      const timer = scene.time.delayedCall(delay, () => {
        if (cancelled) {
          return;
        }
        drops.push(BomberStrike.drop(scene, point.x, belly, point.y, () => onImpact(point.x, point.y)));
      });
      timers.push(timer);
    }

    return {
      cancel() {
        if (cancelled) {
          return;
        }
        cancelled = true;
        tween.stop();
        if (plane.scene) {
          plane.destroy();
        }
        for (const timer of timers) {
          timer.remove(false);
        }
        for (const drop of drops) {
          drop.cancel();
        }
      },
    };
  }

  // Разрыв, воронка и хлопок. Воронка гаснет сама через craterMs.
  static boom(scene: Phaser.Scene, x: number, y: number): void {
    playBoom(scene);
    bombBoomAt(scene, x, y);
    placeCrater(scene, x, y, BomberStrike.shop.craterMs);
    scene.cameras.main.shake(70, 0.0025);
  }

  private static drop(
    scene: Phaser.Scene,
    x: number,
    fromY: number,
    y: number,
    onImpact: () => void,
  ): { cancel(): void } {
    const bomb = scene.add.image(x, fromY, BomberStrike.bombKey).setOrigin(0.5, 1).setDepth(18);
    let settled = false;
    const tween = scene.tweens.add({
      targets: bomb,
      y,
      duration: BomberStrike.shop.fallMs,
      ease: 'Quad.In',
      onComplete: () => {
        if (settled) {
          return;
        }
        settled = true;
        bomb.destroy();
        onImpact();
      },
    });
    return {
      cancel() {
        if (settled) {
          return;
        }
        settled = true;
        tween.stop();
        bomb.destroy();
      },
    };
  }
}
