// Атомный взрыв: одна бомба падает в центр поля и накрывает всех, кто уже в кадре.
// Покупка в магазине открывает вызов по клавише 3 и по иконке на HUD.
// NuclearAbility запускает падение и сообщает бою о взрыве.

import Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { nuclearCraterKeys, placeCrater } from '@/gfx/craters';
import { nuke, nukeAt } from '@/gfx/nuke';
import { setTextureFilter } from '@/gfx/textureFilter';
import { playNuclearBoom } from '@/sounds/NuclearExplosion';
import { cooldownFor, maxProgressCooldownLevel, maxShopCooldownLevel } from '../cooldown';

export type NuclearFlight = {
  cancel(): void;
};

export class NuclearStrike {
  static readonly iconKey = 'nuclear-icon';
  static readonly bombKey = 'nuclear-bomb';
  // Путь буквальный: singlefile-сборка подменяет его на data:.
  static readonly iconPath = 'assets/abilities/nuclear-icon.png';
  static readonly iconRadius = 30;

  // Путь в public/. Строка буквальная: singlefile-сборка подменяет её на data:.
  // Кадр 100×210. Низ корпуса — точка опоры: бомба садится им в центр поля.
  static readonly imagePath = 'assets/abilities/nuclear-bomb.png';
  static readonly bombFrame = { w: 100, h: 210 };

  static readonly shop = {
    cost: 800,
    cooldownMs: 3 * 60_000,
    craterMs: 5_000,
    fallMs: 780,
  };

  // Вместе с магазином партии откат не короче 2 минут. Шаг обоих магазинов — 1 с.
  static readonly minCooldownMs = 2 * 60_000;
  static readonly cooldownStepMs = 1_000;
  // Прогресс снимает не больше полминуты и останавливается на 2:30.
  static readonly progressCutMsMax = 30_000;

  private static readonly cooldown = {
    cooldownMs: NuclearStrike.shop.cooldownMs,
    minCooldownMs: NuclearStrike.minCooldownMs,
    cooldownStepMs: NuclearStrike.cooldownStepMs,
    shopCutMsMax: NuclearStrike.shop.cooldownMs - NuclearStrike.minCooldownMs,
    progressCutMsMax: NuclearStrike.progressCutMsMax,
  };

  static readonly maxProgressCooldownLevel = maxProgressCooldownLevel(NuclearStrike.cooldown);

  // Партия забирает только целые шаги, оставшиеся после постоянного улучшения.
  static maxShopCooldownLevel(progressLevel: number): number {
    return maxShopCooldownLevel(NuclearStrike.cooldown, progressLevel);
  }

  static cooldownFor(shopLevel: number, progressLevel: number): number {
    const capped = Math.min(shopLevel, NuclearStrike.maxShopCooldownLevel(progressLevel));
    return cooldownFor(capped, progressLevel, NuclearStrike.cooldown);
  }

  // Кадр листа 400×256. 1.28 — шапка последней фазы почти у верхнего края и накрывает середину поля.
  static readonly mushroomScale = 1.28;

  // Чаша на ширину гриба. Кадры 0–2 разной ширины, масштаб считается от выбранного.
  static craterWidth(): number {
    return nuke.frame.w * NuclearStrike.mushroomScale;
  }

  // Облако гаснет за это время. Воронка живёт дольше: это след на земле, не сам взрыв.
  static readonly cloudMs = nuke.goneMs;

  // Середина дорожек. Танк стоит слева, враги въезжают справа — это центр поля, не край экрана.
  // Ширина читается в момент удара: на широком окне поле шире 1280.
  static impactAt(): { x: number; y: number } {
    return { x: GAME.width / 2, y: 356 };
  }

  // GameScene и студия зовут до create.
  static preload(scene: Phaser.Scene): void {
    scene.load.image(NuclearStrike.bombKey, NuclearStrike.imagePath);
    if (!scene.textures.exists(NuclearStrike.iconKey)) {
      scene.load.image(NuclearStrike.iconKey, NuclearStrike.iconPath);
    }
  }

  static ensureTextures(scene: Phaser.Scene): void {
    if (scene.textures.exists(NuclearStrike.iconKey)) {
      setTextureFilter(scene.textures.get(NuclearStrike.iconKey), Phaser.Textures.FilterMode.NEAREST);
    }
    if (scene.textures.exists(NuclearStrike.bombKey)) {
      setTextureFilter(scene.textures.get(NuclearStrike.bombKey), Phaser.Textures.FilterMode.LINEAR);
    }
  }

  // Большая бомба падает из-за верхнего края низом в центр поля. onImpact — взрыв, когда корпус сел.
  static drop(scene: Phaser.Scene, onImpact: () => void): NuclearFlight {
    const { x, y } = NuclearStrike.impactAt();
    const bomb = scene.add.image(x, -12, NuclearStrike.bombKey).setDepth(20);
    bomb.setOrigin(0.5, 1);

    let settled = false;
    const tween = scene.tweens.add({
      targets: bomb,
      y,
      duration: NuclearStrike.shop.fallMs,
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

  // Гриб на месте удара. Воронка остаётся после того, как облако погасло.
  static boom(scene: Phaser.Scene): void {
    playNuclearBoom(scene);
    const { x, y } = NuclearStrike.impactAt();
    const scale = NuclearStrike.mushroomScale;

    placeCrater(scene, x, y, NuclearStrike.shop.craterMs, {
      keys: nuclearCraterKeys,
      width: NuclearStrike.craterWidth(),
      fadeMs: 500,
    });

    // Пыль кадра стоит на воронке: origin гриба — нижняя линия листа.
    nukeAt(scene, x, y, scale);
    scene.cameras.main.shake(480, 0.009);
  }
}
