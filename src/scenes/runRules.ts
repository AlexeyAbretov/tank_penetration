// Правила партии, которые фабрика собирает один раз. Сцена и поле читают готовый набор,
// а не режим сборки: иначе проверка «это демо» расползётся по боевым классам.

import type { SaveSlotId } from '@/difficulty';

export type RunRules = {
  specializations: boolean;
  fieldStages: boolean;
  liveStats: boolean;
  pickDifficulty: boolean;
  endScreen: 'report' | 'demo';
  lockSlot: SaveSlotId | null;
};

export const campaignRules: RunRules = {
  specializations: true,
  fieldStages: true,
  liveStats: true,
  pickDifficulty: true,
  endScreen: 'report',
  lockSlot: null,
};

export const demoRules: RunRules = {
  specializations: false,
  fieldStages: false,
  liveStats: false,
  pickDifficulty: false,
  endScreen: 'demo',
  lockSlot: 'rookie',
};
