// Каждый магазин уменьшает перезарядку до своего предела. У общей длительности есть минимум.

export type CooldownConfig = {
  minCooldownMs: number;
  cooldownStepMs: number;
  progressStepMs?: number;
  shopCutMsMax: number;
  progressCutMsMax: number;
  cooldownMs: number;
};

const progressStep = (config: CooldownConfig) => config.progressStepMs ?? config.cooldownStepMs;

export const maxShopCooldownLevel = (config: CooldownConfig, progressLevel = 0): number => {
  const room = cooldownFor(0, progressLevel, config) - config.minCooldownMs;
  return Math.floor(Math.min(config.shopCutMsMax, room) / config.cooldownStepMs);
};

export const maxProgressCooldownLevel = (config: CooldownConfig): number =>
  config.progressCutMsMax / progressStep(config);

export const cooldownFor = (
  shopLevel: number,
  progressLevel: number,
  config: CooldownConfig,
): number => {
  const progressCut = Math.min(
    config.progressCutMsMax,
    Math.max(0, Math.round(progressLevel)) * progressStep(config),
  );
  const shopCut = Math.min(
    config.shopCutMsMax,
    Math.max(0, Math.round(shopLevel)) * config.cooldownStepMs,
  );

  return Math.max(config.minCooldownMs, config.cooldownMs - progressCut - shopCut);
};
