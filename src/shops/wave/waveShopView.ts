// Карточки между волнами. Подписи и команды используют одни и те же ключи покупок.

import { cooldownLabel } from '@/ui/cooldownLabel';
import { t } from '@/locale';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { durationLabel, levelLabel, seconds, type LevelFormat } from '@/ui/shops/levelLabel';
import { costPrefix, type ShopCardView } from '@/ui/shops/ShopCard';
import type { ShopView } from '@/ui/shops/ShopPanel';
import type { ShopTabView } from '@/ui/shops/ShopTabs';
import type { WavePurchases } from './WavePurchases';
import { gearOffer, gearStats, waveUpgrade, type Gear, type WaveLevel } from './waveOffers';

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

  function tab(id: keyof typeof tabs, cards: ShopCardView[]): ShopTabView {
    return { id, label: tabs[id], cards };
  }

  function level(key: WaveLevel, title: string, format: LevelFormat = 'number', locked = card.afterBuy): ShopCardView {
    const offer = waveUpgrade(key, shop, bonus, coins);
    return {
      title,
      info: offer.locked ? locked : levelLabel(offer, format),
      cost: offer.maxed ? card.max : costPrefix + offer.price,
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
      cost: owned ? '' : costPrefix + price,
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
        level('damageLevel', card.damage),
        level('blastLevel', card.blastArea),
        level('fireRateLevel', card.reload002, 'seconds'),
        level('flightLevel', card.flight01, 'seconds'),
        level('knockbackLevel', card.knock3),
        level('pierceLevel', card.pierce1, 'percent'),
      ]),
      tab('gun', [
        gear('machineGunOwned', card.install, phrase.alongAim, phrase.queue(seconds(current('mgFireRateLevel')))),
        level('mgDamageLevel', card.damage, 'number', card.afterInstall),
        level('mgFireRateLevel', card.reload002, 'seconds', card.afterInstall),
        level('mgFlightLevel', card.flight01, 'seconds', card.afterInstall),
      ]),
      tab('wire', [
        gear('wireOwned', card.install, phrase.holds, phrase.ahead),
        level('wireDamageLevel', card.damage, 'number', card.afterInstall),
      ]),
      tab('flame', [
        gear('flameOwned', card.buy, phrase.quarter, phrase.stream),
        level('flameDamageLevel', card.damage, 'flame'),
      ]),
      tab('laser', [
        gear('laserOwned', card.buy, phrase.downsRpg, phrase.rocketEvery(cooldownLabel(stats.laserIntervalMs))),
      ]),
      tab('salvo', [
        gear('salvoOwned', card.buy, phrase.salvoField, phrase.salvoEvery(rockets(stats.rockets), stats.salvoSeconds)),
        level('salvoDamageLevel', card.damage),
      ]),
      tab('artillery', [
        gear('artilleryOwned', card.buy, phrase.volley(stats.shells, stats.artilleryDamage, reload('artilleryCooldownLevel'))),
        level('artilleryDamageLevel', card.damage),
        level('artilleryCooldownLevel', card.reload1, 'cooldown'),
      ]),
      tab('ion', [
        gear('ionOwned', card.buy, phrase.damageReload(stats.ionDamage, ion), phrase.reload(ion)),
        level('ionDamageLevel', card.damage),
        level('ionCooldownLevel', card.reload1, 'cooldown'),
        level('ionSweepLevel', card.sweep01, 'seconds'),
      ]),
      tab('mines', [
        gear('minesOwned', card.buy, phrase.volley(stats.mines, stats.minesDamage, mines), phrase.reload(mines)),
        level('minesDamageLevel', card.damage),
        level('minesCooldownLevel', card.reload1, 'cooldown'),
      ]),
      tab('nuclear', [
        gear('nuclearOwned', card.buy, phrase.screen(nuclear), phrase.reload(nuclear)),
        level('nuclearCooldownLevel', card.reload1, 'cooldown'),
      ]),
      tab('wall', [
        gear('wallOwned', card.buy, phrase.allDamage(durationLabel(current('wallDurationLevel')), wall), phrase.reload(wall)),
        level('wallDurationLevel', card.duration, 'duration'),
        level('wallCooldownLevel', card.reload01, 'cooldown'),
      ]),
      tab('bomber', [
        gear('bomberOwned', card.buy, phrase.volley(stats.bombs, stats.bomberDamage, bomber), phrase.reload(bomber)),
        level('bomberDamageLevel', card.damage),
        level('bomberCooldownLevel', card.reloadMin, 'cooldown'),
      ]),
      tab('emp', [
        gear('empOwned', card.buy, phrase.stunReload(stun, reload('empCooldownLevel')), phrase.stun(stun)),
        level('empCooldownLevel', card.reload1, 'cooldown'),
        level('empStunLevel', card.stun, 'duration'),
      ]),
      tab('push', [
        gear('pushOwned', card.buy, phrase.pushReload(reload('pushCooldownLevel'))),
        level('pushCooldownLevel', card.reload1, 'cooldown'),
      ]),
      tab('napalm', [
        gear('napalmOwned', card.buy, phrase.napalm(durationLabel(current('napalmDurationLevel')), reload('napalmCooldownLevel'))),
        level('napalmDamageLevel', card.napalmDamage),
        level('napalmDurationLevel', card.napalmDuration, 'duration'),
        level('napalmCooldownLevel', card.reload1, 'cooldown'),
      ]),
    ],
  };
}
