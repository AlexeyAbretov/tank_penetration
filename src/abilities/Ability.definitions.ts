// Общие для боя и HUD идентификаторы, клавиши и параметры способностей.

// Перестановка иконок на ленте сохраняет назначенные клавиши.
export const ABILITY_IDS = ['artillery', 'mines', 'nuclear', 'ion', 'wall', 'bomber', 'emp'] as const;
export type AbilityId = typeof ABILITY_IDS[number];

export type AbilityStatus = Readonly<{
  owned: boolean;
  remainingMs: number;
  durationMs: number;
}>;

export interface AbilityController {
  request(id: AbilityId): void;
  setAuto(id: AutoApplyId, on: boolean): void;
  tick(deltaMs: number, canActivate: boolean): void;
  status(id: AbilityId): AbilityStatus;
  // Загрузка партии и сброс в дебаге меняют только таймер, без запуска эффекта.
  setCooldown(id: AbilityId, ms: number): void;
}

// Одна цифра для верхнего ряда, цифрового блока и подсказки в окне клавиш.
export const ABILITY_DIGITS = {
  artillery: 1,
  mines: 2,
  nuclear: 3,
  ion: 4,
  wall: 5,
  bomber: 6,
  emp: 7,
} as const satisfies Record<AbilityId, 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9>;

export const AUTO_APPLY_IDS = ['artillery', 'mines', 'ion', 'wall', 'bomber'] as const satisfies readonly AbilityId[];
export type AutoApplyId = typeof AUTO_APPLY_IDS[number];

export type AbilityConfig = {
  minCooldownMs: number;
  cooldownStepMs: number;
  shopCutMsMax: number;
  progressCutMsMax: number;
  cooldownMs: number;
};

export type Ability = Readonly<{
  id: AbilityId;
  texture: string;
  cooldownMs: number;
  iconRadius: number;
  path: string;
}>;
