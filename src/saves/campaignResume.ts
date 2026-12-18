// Меню и бой продолжают и сбрасывают одну кампанию выбранного профиля.

import { setDifficulty, type DifficultyId } from '../difficulty';
import type { CombatSave } from './CombatSave';
import type { ProgressSave } from './ProgressSave';

export class Campaign {
  constructor(
    readonly combatSave: CombatSave,
    readonly progressSave: ProgressSave,
  ) {}

  canResumeCampaign(): boolean {
    return this.combatSave.load() !== null || this.progressSave.load().awaitingShop;
  }

  startNewCampaign(id: DifficultyId): void {
    setDifficulty(id);
    this.progressSave.reset();
    this.combatSave.clear();
  }
}
