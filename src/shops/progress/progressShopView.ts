// Порядок вкладок и подписи покупок за очки. Кнопка запоминает только ключ покупки.

import { t } from '@/locale';
import type { SavedProgress } from '@/saves/ProgressSave';
import { levelLabel, type LevelFormat } from '@/ui/shops/levelLabel';
import { costPrefix, type ShopCardView } from '@/ui/shops/ShopCard';
import type { ProgressShopView } from '@/ui/shops/ProgressShopPanel';
import type { ShopTabView } from '@/ui/shops/ShopTabs';
import {
  autoOffer, progressUpgrade, type AutoMode, type DefeatLevels, type ProgressLevel,
} from './progressOffers';

export function progressShopView(
  progress: Readonly<SavedProgress>,
  wave: DefeatLevels,
  buyLevel: (key: ProgressLevel) => void,
  buyAuto: (key: AutoMode) => void,
): ProgressShopView {
  const { tabs, card, auto } = t();
  function tab(id: keyof typeof tabs, cards: ShopCardView[]): ShopTabView {
    return { id, label: tabs[id], cards };
  }

  function level(key: ProgressLevel, title: string, format: LevelFormat = 'number'): ShopCardView {
    const offer = progressUpgrade(key, progress, wave);
    return {
      title,
      info: levelLabel(offer, format),
      cost: offer.maxed ? card.maxShort : costPrefix + offer.price,
      open: offer.open,
      canBuy: offer.canBuy,
      buy: () => buyLevel(key),
    };
  }

  function mode(key: AutoMode, title: string, info: string, held = info): ShopCardView {
    const { owned, open, canBuy, price } = autoOffer(key, progress);
    return {
      title, owned, open, canBuy,
      info: owned ? held : info,
      cost: costPrefix + price,
      buy: () => buyAuto(key),
    };
  }

  return {
    victory: progress.victory,
    score: progress.score,
    tabs: [
      tab('tank', [
        level('damage', card.damage),
        level('blast', card.blast),
        level('speed', card.reload001, 'seconds'),
        level('flight', card.flight01, 'seconds'),
        level('knockback', card.knock1),
        level('pierce', card.pierce1, 'percent'),
        level('absorb', card.absorb, 'percent'),
        level('hp', card.hp),
        mode('autoFire', auto.fire, auto.fireInfo),
        mode('autoAim', auto.aim, auto.aimOffer, auto.aimHeld),
      ]),
      tab('gun', [
        level('bullets', card.bullet),
        level('mgDamage', card.bulletDamage),
        level('mgSpeed', card.reload001, 'seconds'),
        level('mgFlight', card.flight01, 'seconds'),
      ]),
      tab('wire', [level('wireDamage', card.damage)]),
      tab('flame', [level('flameDamage', card.damage)]),
      tab('laser', [
        level('laserShots', card.beam),
        level('laserCooldown', card.reload1, 'cooldown'),
      ]),
      tab('salvo', [level('salvoRockets', card.rocket), level('salvoDamage', card.damage)]),
      tab('artillery', [
        level('artilleryShells', card.shell),
        level('artilleryDamage', card.damage),
        level('artilleryCooldown', card.reload1, 'cooldown'),
        mode('autoArtillery', auto.use, auto.strike),
      ]),
      tab('ion', [
        level('ionDamage', card.damage),
        level('ionCooldown', card.reload1, 'cooldown'),
        level('ionSweep', card.sweep02, 'seconds'),
        level('ionWidth', card.width, 'times'),
        mode('autoIon', auto.use, auto.beam),
      ]),
      tab('mines', [
        level('minesCount', card.mine),
        level('minesDamage', card.damage),
        level('minesCooldown', card.reload1, 'cooldown'),
        mode('autoMines', auto.use, auto.mines),
      ]),
      tab('nuclear', [
        level('nuclearCooldown', card.reload1, 'cooldown'),
        mode('autoNuclear', auto.use, auto.nuclear),
      ]),
      tab('wall', [
        level('wallDuration', card.duration, 'duration'),
        level('wallCooldown', card.reload01, 'cooldown'),
        mode('autoWall', auto.use, auto.wall),
      ]),
      tab('bomber', [
        level('bomberDamage', card.damage),
        level('bomberCooldown', card.reloadMin, 'cooldown'),
        mode('autoBomber', auto.use, auto.flyover),
      ]),
      tab('emp', [
        level('empCooldown', card.reload1, 'cooldown'),
        level('empStun', card.stun, 'duration'),
        mode('autoEmp', auto.use, auto.emp),
      ]),
      tab('push', [
        level('pushCooldown', card.reload1, 'cooldown'),
        mode('autoPush', auto.use, auto.push),
      ]),
      tab('napalm', [
        level('napalmDamage', card.napalmDamage),
        level('napalmDuration', card.napalmDuration, 'duration'),
        level('napalmCooldown', card.reload1, 'cooldown'),
        level('napalmWidth', card.napalmWidth),
        mode('autoNapalm', auto.use, auto.napalm),
      ]),
      tab('resources', [
        level('coins', card.coin, 'plus'),
        level('points', card.point, 'plus'),
        mode('autoShop', auto.shop, auto.shopOffer, auto.shopHeld),
      ]),
    ],
  };
}
