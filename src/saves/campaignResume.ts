// Меню и дока спрашивают одно: есть ли партия, которую можно продолжить.

import { isDebugRun } from '../gameConfig';
import { CombatSave } from './CombatSave';
import { DebugCombatSave } from './DebugCombatSave';
import { DebugProgressSave } from './DebugProgressSave';
import { ProgressSave } from './ProgressSave';

export function createCombatSave(): CombatSave {
  return isDebugRun() ? new DebugCombatSave() : new CombatSave();
}

export function createProgressSave(): ProgressSave {
  return isDebugRun() ? new DebugProgressSave() : new ProgressSave();
}

export function canResumeCampaign(): boolean {
  if (createCombatSave().load()) {
    return true;
  }
  return createProgressSave().load().awaitingShop;
}