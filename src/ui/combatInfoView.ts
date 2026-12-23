// Окно характеристик: готовые числа партии, без формул магазина и боя.
import { t } from '@/locale';
import { shownDamage } from './specializationBuildView';

export type CombatInfoStats = {
  damage: number;
  blastRadius: number;
  pierceChance: number;
  fireDelayMs: number;
  flightMs: number;
  aimSpeed: number;
  knockback: number;
  absorb: number;
  hp: number;
  gunOwned: boolean;
  gunDamage: number;
  gunBullets: number;
  gunFireDelayMs: number;
  gunFlightMs: number;
  coins: number;
  points: number;
  autoFire: boolean;
  autoAimOwned: boolean;
  autoAim: boolean;
  autoShopOwned: boolean;
  autoShop: boolean;
};

export type CombatInfoLine = {
  label: string;
  value: string;
};

export type CombatInfoTabId = 'tank' | 'gun' | 'resources';

export type CombatInfoTab = {
  id: CombatInfoTabId;
  label: string;
  lines: CombatInfoLine[];
};

export type CombatInfoView = {
  title: string;
  tabs: CombatInfoTab[];
};

function seconds(ms: number): string {
  return t().time.seconds((ms / 1000).toFixed(2));
}

function ownedMode(owned: boolean, on: boolean): string {
  if (!owned) {
    return t().hud.info.notBought;
  }
  const copy = t();
  return `${copy.hud.info.bought} / ${on ? copy.settings.on : copy.settings.off}`;
}

// Вкладки те же, что у магазина: текущие числа танка, пулемёта и ресурсов.
export function combatInfoView(stats: CombatInfoStats): CombatInfoView {
  const copy = t();
  const info = copy.hud.info;
  return {
    title: copy.hud.infoTitle,
    tabs: [
      {
        id: 'tank',
        label: copy.tabs.tank,
        lines: [
          { label: info.damage, value: shownDamage(stats.damage) },
          { label: info.blast, value: String(stats.blastRadius) },
          { label: info.pierce, value: `${stats.pierceChance}%` },
          { label: info.reload, value: seconds(stats.fireDelayMs) },
          { label: info.flight, value: seconds(stats.flightMs) },
          { label: info.aim, value: info.aimSpeed(stats.aimSpeed) },
          { label: info.knockback, value: String(stats.knockback) },
          { label: info.absorb, value: `${stats.absorb}%` },
          { label: info.hp, value: String(stats.hp) },
          { label: info.fireMode, value: stats.autoFire ? info.auto : info.lmb },
          { label: info.autoAim, value: ownedMode(stats.autoAimOwned, stats.autoAim) },
        ],
      },
      {
        id: 'gun',
        label: copy.tabs.gun,
        lines: [
          { label: info.gunState, value: stats.gunOwned ? info.gunReady : info.gunMissing },
          { label: info.damage, value: String(stats.gunDamage) },
          { label: info.bullets, value: String(stats.gunBullets) },
          { label: info.reload, value: seconds(stats.gunFireDelayMs) },
          { label: info.flight, value: seconds(stats.gunFlightMs) },
        ],
      },
      {
        id: 'resources',
        label: copy.tabs.resources,
        lines: [
          { label: info.coins, value: `+${stats.coins}` },
          { label: info.points, value: `+${stats.points}` },
          { label: info.autoShop, value: ownedMode(stats.autoShopOwned, stats.autoShop) },
        ],
      },
    ],
  };
}
