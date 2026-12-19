// Дебаг-прогресс. Тот же формат, что у обычного, но свой ключ в localStorage,
// чтобы проверка юнитов не затёрла улучшения игрока.

import { TankDebugBaseHp } from '@/entities/Tank/TankDebugBaseHp';
import { TankBaseHp } from '@/entities/Tank/TankBaseHp';
import { ProgressSave, type SavedProgress } from './ProgressSave';

const DEBUG_KEY = 'tank-penetration-progress:debug';
const STARTING_PURCHASES = [
  ['autoFire', 'autoFireOn'],
  ['autoAim', 'autoAimOn'],
  ['autoShop', 'autoShopOn'],
] as const;

export class DebugProgressSave extends ProgressSave {
  protected storageKey(): string {
    return DEBUG_KEY;
  }

  // В старой записи выдаём только недостающие покупки. Выключенные игроком режимы оставляем как есть.
  override load(): SavedProgress {
    const progress = super.load();
    let changed = false;
    for (const [owned, enabled] of STARTING_PURCHASES) {
      if (!progress[owned]) {
        progress[owned] = true;
        progress[enabled] = true;
        changed = true;
      }
    }
    if (changed) {
      this.save(progress);
    }
    return progress;
  }

  // «Новая игра» стирает покупки. Возвращаем все три режима в тот же объект прогресса.
  override reset(): void {
    super.reset();
    this.load();
  }

  // Покупка пишет дебаг-запас. Число уже не выше потолка магазина.
  // set режет только потолком настроек, он выше и поле не зажимает.
  override applyHp(level: number): void {
    TankDebugBaseHp.set(TankBaseHp.hpForLevel(level));
  }

  // Старт партии поле настроек не переписывает: иначе купленный потолок затёр бы введённое число.
  override syncHp(): void {}

  // «Новая игра» обнуляет уровень, но не число в настройках.
  protected override forgetHp(): void {}
}
