// Карточки между волнами. Подписи и команды используют одни и те же ключи покупок.

import { shownAmount } from '@/gfx/damageFloat';
import { t } from '@/locale';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { cooldownLabel } from '@/ui/cooldownLabel';
import {
  durationLabel, levelLabel, seconds, titleMinutes, titleSeconds, titleTenths, type LevelFormat,
} from '@/ui/shops/levelLabel';
import { costPrefix, type ShopCardView } from '@/ui/shops/ShopCard';
import type { ShopView } from '@/ui/shops/ShopPanel';
import type { ShopTabView } from '@/ui/shops/ShopTabs';
import type { WavePurchases } from './WavePurchases';
import { gearOffer, gearStats, waveLevelStep, waveUpgrade, type Gear, type WaveLevel } from './waveOffers';

export function waveShopView(
  shop: Readonly<WavePurchases>,
  bonus: CombatBonuses,
  coins: number,
  buyLevel: (key: WaveLevel) => void,
  buyGear: (key: Gear) => void,
  nextHint: string | null = null,
): ShopView {
  const { tabs, card, phrase, rockets } = t();
  const stats = gearStats(bonus);
  const step = (key: WaveLevel) => waveLevelStep(key, bonus);
  const sec = (key: WaveLevel) => titleSeconds(step(key));

  function tab(id: keyof typeof tabs, cards: ShopCardView[]): ShopTabView {
    return { id, label: tabs[id], cards };
  }

  function level(key: WaveLevel, title: string, format: LevelFormat = 'number', locked = card.afterBuy): ShopCardView {
    const offer = waveUpgrade(key, shop, bonus, coins);
    return {
      title,
      info: offer.locked ? locked : levelLabel(offer, format),
      cost: offer.maxed ? card.max : costPrefix + shownAmount(offer.price),
      open: offer.open,
      canBuy: offer.canBuy,
      owned: false,
      buy: () => buyLevel(key),
    };
  }

  function gear(key: Gear, title: string, info: string, held = info): ShopCardView {
    const { owned, open, canBuy, price } = gearOffer(key, shop, coins);
    return {
      title, owned, open, canBuy,
      info: owned ? held : info,
      cost: owned ? '' : costPrefix + shownAmount(price),
      buy: () => buyGear(key),
    };
  }

  const current = (key: WaveLevel) => waveUpgrade(key, shop, bonus, coins).current;
  const reload = (key: WaveLevel) => cooldownLabel(current(key));
  const ion = reload('ionCooldownLevel');
  const mines = reload('minesCooldownLevel');
  const nuclear = reload('nuclearCooldownLevel');
  const wall = reload('wallCooldownLevel');
  const bomber = reload('bomberCooldownLevel');
  const stun = durationLabel(current('empStunLevel'));

  return {
    coins,
    nextHint,
    tabs: [
      tab('tank', [
        level('damageLevel', card.damage(step('damageLevel'))),
        level('blastLevel', card.blastArea(step('blastLevel'))),
        level('fireRateLevel', card.reload(sec('fireRateLevel')), 'seconds'),
        level('aimSpeedLevel', card.aim(step('aimSpeedLevel'))),
        level('flightLevel', card.flight(sec('flightLevel')), 'seconds'),
        level('knockbackLevel', card.knock(step('knockbackLevel'))),
      ]),
      tab('gun', [
        gear('machineGunOwned', card.install, phrase.alongAim, phrase.queue(seconds(current('mgFireRateLevel')))),
        level('mgDamageLevel', card.damage(step('mgDamageLevel')), 'number', card.afterInstall),
        level('mgFireRateLevel', card.reload(sec('mgFireRateLevel')), 'seconds', card.afterInstall),
        level('mgFlightLevel', card.flight(sec('mgFlightLevel')), 'seconds', card.afterInstall),
      ]),
      tab('wire', [
        gear('wireOwned', card.install, phrase.holds, phrase.ahead),
        level('wireDamageLevel', card.damage(step('wireDamageLevel')), 'number', card.afterInstall),
      ]),
      tab('flame', [
        gear('flameOwned', card.buy, phrase.quarter, phrase.stream(titleSeconds(stats.flameIntervalMs))),
        level('flameDamageLevel', card.damage(step('flameDamageLevel')), 'flame'),
      ]),
      tab('laser', [
        gear('laserOwned', card.buy, phrase.downsRpg, phrase.rocketEvery(cooldownLabel(stats.laserIntervalMs))),
      ]),
      tab('salvo', [
        gear('salvoOwned', card.buy, phrase.salvoField, phrase.salvoEvery(rockets(stats.rockets), stats.salvoSeconds)),
        level('salvoDamageLevel', card.damage(step('salvoDamageLevel'))),
      ]),
      tab('artillery', [
        gear('artilleryOwned', card.buy, phrase.volley(stats.shells, stats.artilleryDamage, reload('artilleryCooldownLevel'))),
        level('artilleryDamageLevel', card.damage(step('artilleryDamageLevel'))),
        level('artilleryCooldownLevel', card.reload(sec('artilleryCooldownLevel')), 'cooldown'),
      ]),
      tab('ion', [
        gear('ionOwned', card.buy, phrase.damageReload(stats.ionDamage, ion), phrase.reload(ion)),
        level('ionDamageLevel', card.damage(step('ionDamageLevel'))),
        level('ionCooldownLevel', card.reload(sec('ionCooldownLevel')), 'cooldown'),
        level('ionSweepLevel', card.sweep(sec('ionSweepLevel')), 'seconds'),
      ]),
      tab('mines', [
        gear('minesOwned', card.buy, phrase.volley(stats.mines, stats.minesDamage, mines), phrase.reload(mines)),
        level('minesDamageLevel', card.damage(step('minesDamageLevel'))),
        level('minesCooldownLevel', card.reload(sec('minesCooldownLevel')), 'cooldown'),
      ]),
      tab('nuclear', [
        gear('nuclearOwned', card.buy, phrase.screen(nuclear), phrase.reload(nuclear)),
        level('nuclearCooldownLevel', card.reload(sec('nuclearCooldownLevel')), 'cooldown'),
      ]),
      tab('wall', [
        gear('wallOwned', card.buy, phrase.allDamage(durationLabel(current('wallDurationLevel')), wall), phrase.reload(wall)),
        level('wallDurationLevel', card.duration(sec('wallDurationLevel')), 'duration'),
        level('wallCooldownLevel', card.reload(sec('wallCooldownLevel')), 'cooldown'),
      ]),
      tab('bomber', [
        gear('bomberOwned', card.buy, phrase.volley(stats.bombs, stats.bomberDamage, bomber), phrase.reload(bomber)),
        level('bomberDamageLevel', card.damage(step('bomberDamageLevel'))),
        level('bomberCooldownLevel', card.reloadMin(titleMinutes(step('bomberCooldownLevel'))), 'cooldown'),
      ]),
      tab('emp', [
        gear('empOwned', card.buy, phrase.stunReload(stun, reload('empCooldownLevel')), phrase.stun(stun)),
        level('empCooldownLevel', card.reload(sec('empCooldownLevel')), 'cooldown'),
        level('empStunLevel', card.stun(sec('empStunLevel')), 'duration'),
      ]),
      tab('push', [
        gear('pushOwned', card.buy, phrase.pushReload(reload('pushCooldownLevel'))),
        level('pushCooldownLevel', card.reload(sec('pushCooldownLevel')), 'cooldown'),
      ]),
      tab('napalm', [
        gear('napalmOwned', card.buy, phrase.napalm(durationLabel(current('napalmDurationLevel')), reload('napalmCooldownLevel'))),
        level('napalmDamageLevel', card.napalmDamage(step('napalmDamageLevel'))),
        level('napalmDurationLevel', card.napalmDuration(titleTenths(step('napalmDurationLevel'))), 'duration'),
        level('napalmCooldownLevel', card.reload(sec('napalmCooldownLevel')), 'cooldown'),
      ]),
    ],
  };
}
