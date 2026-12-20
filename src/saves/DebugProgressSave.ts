// Дебаг-прогресс. Тот же формат, что у обычного, но свой ключ в localStorage,
// чтобы проверка юнитов не затёрла улучшения игрока.

import { ProgressSave, type SavedProgress } from './ProgressSave';

const DEBUG_KEY = 'tank-penetration-progress:debug';
const STARTING_PURCHASES = [
  ['autoFire', 'autoFireOn', true],
  ['autoAim', 'autoAimOn', true],
  ['autoShop', 'autoShopOn', true],
  ['autoArtillery', 'autoArtilleryOn', false],
  ['autoMines', 'autoMinesOn', false],
  ['autoIon', 'autoIonOn', false],
  ['autoWall', 'autoWallOn', false],
  ['autoBomber', 'autoBomberOn', false],
  ['autoNuclear', 'autoNuclearOn', false],
  ['autoEmp', 'autoEmpOn', false],
  ['autoPush', 'autoPushOn', false],
  ['autoNapalm', 'autoNapalmOn', false],
] as const;

export class DebugProgressSave extends ProgressSave {
  protected storageKey(): string {
    return this.sandbox ? DEBUG_KEY + ':sandbox' : DEBUG_KEY;
  }

  // В старой записи выдаём только недостающие покупки, сохраняя выбор игрока для остальных.
  override load(): SavedProgress {
    const progress = super.load();
    let changed = false;
    for (const [owned, enabled, enabledByDefault] of STARTING_PURCHASES) {
      if (!progress[owned]) {
        progress[owned] = true;
        progress[enabled] = enabledByDefault;
        changed = true;
      }
    }
    if (changed) {
      this.save(progress);
    }
    return progress;
  }

  // «Новая игра» стирает покупки. Возвращаем их в тот же объект прогресса.
  override reset(): void {
    super.reset();
    this.load();
  }
}
