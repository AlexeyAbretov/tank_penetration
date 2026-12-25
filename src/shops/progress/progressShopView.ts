// Порядок вкладок и подписи покупок за очки. Кнопка запоминает только ключ покупки.

import { AUTO_APPLY_DELAY_MS } from '@/abilities/BattleAbility';
import { shownAmount } from '@/gfx/damageFloat';
import { t } from '@/locale';
import type { SavedProgress } from '@/saves/ProgressSave';
import { levelLabel, titleMinutes, titleSeconds, titleTenths, type LevelFormat } from '@/ui/shops/levelLabel';
import { costPrefix, type ShopCardView } from '@/ui/shops/ShopCard';
import type { ProgressShopView } from '@/ui/shops/ProgressShopPanel';
import type { ShopTabView } from '@/ui/shops/ShopTabs';
import { shopAutoBuyDelayMs } from '../wave/ShopController';
import {
  autoOffer, progressLevelStep, progressUpgrade, type AutoMode, type DefeatLevels, type ProgressLevel,
} from './progressOffers';

export function progressShopView(
  progress: Readonly<SavedProgress>,
  wave: DefeatLevels,
  buyLevel: (key: ProgressLevel) => void,
  buyAuto: (key: AutoMode) => void,
): ProgressShopView {
  const { tabs, card, auto } = t();
  const step = (key: ProgressLevel) => progressLevelStep(key, progress, wave);
  const sec = (key: ProgressLevel) => titleSeconds(step(key));
  const autoWait = titleSeconds(AUTO_APPLY_DELAY_MS);

  function tab(id: keyof typeof tabs, cards: ShopCardView[]): ShopTabView {
    return { id, label: tabs[id], cards };
  }

  function level(key: ProgressLevel, title: string, format: LevelFormat = 'number'): ShopCardView {
    const offer = progressUpgrade(key, progress, wave);
    return {
      title,
      info: levelLabel(offer, format),
      cost: offer.maxed ? card.maxShort : costPrefix + shownAmount(offer.price),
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
      cost: costPrefix + shownAmount(price),
      buy: () => buyAuto(key),
    };
  }

  return {
    victory: progress.victory,
    score: progress.score,
    tabs: [
      tab('tank', [
        level('damage', card.damage(step('damage'))),
        level('blast', card.blast(step('blast'))),
        level('speed', card.reload(sec('speed')), 'seconds'),
        level('aimSpeed', card.aim(step('aimSpeed'))),
        level('flight', card.flight(sec('flight')), 'seconds'),
        level('knockback', card.knock(step('knockback'))),
        level('absorb', card.absorb(step('absorb')), 'percent'),
        level('hp', card.hp(step('hp'))),
        mode('autoFire', auto.fire, auto.fireInfo),
        mode('autoAim', auto.aim, auto.aimOffer, auto.aimHeld),
      ]),
      tab('gun', [
        level('bullets', card.bullet(step('bullets'))),
        level('mgDamage', card.bulletDamage(step('mgDamage'))),
        level('mgSpeed', card.reload(sec('mgSpeed')), 'seconds'),
        level('mgFlight', card.flight(sec('mgFlight')), 'seconds'),
      ]),
      tab('wire', [level('wireDamage', card.damage(step('wireDamage')))]),
      tab('flame', [level('flameDamage', card.damage(step('flameDamage')))]),
      tab('laser', [
        level('laserShots', card.beam(step('laserShots'))),
        level('laserCooldown', card.reload(sec('laserCooldown')), 'cooldown'),
      ]),
      tab('salvo', [level('salvoRockets', card.rocket(step('salvoRockets'))), level('salvoDamage', card.damage(step('salvoDamage')))]),
      tab('artillery', [
        level('artilleryShells', card.shell(step('artilleryShells'))),
        level('artilleryDamage', card.damage(step('artilleryDamage'))),
        level('artilleryCooldown', card.reload(sec('artilleryCooldown')), 'cooldown'),
        mode('autoArtillery', auto.use, auto.strike(autoWait)),
      ]),
      tab('ion', [
        level('ionDamage', card.damage(step('ionDamage'))),
        level('ionCooldown', card.reload(sec('ionCooldown')), 'cooldown'),
        level('ionSweep', card.sweep(sec('ionSweep')), 'seconds'),
        level('ionWidth', card.width(Math.round(step('ionWidth') * 100)), 'times'),
        mode('autoIon', auto.use, auto.beam(autoWait)),
      ]),
      tab('mines', [
        level('minesCount', card.mine(step('minesCount'))),
        level('minesDamage', card.damage(step('minesDamage'))),
        level('minesCooldown', card.reload(sec('minesCooldown')), 'cooldown'),
        mode('autoMines', auto.use, auto.mines(autoWait)),
      ]),
      tab('nuclear', [
        level('nuclearCooldown', card.reload(sec('nuclearCooldown')), 'cooldown'),
        mode('autoNuclear', auto.use, auto.nuclear),
      ]),
      tab('wall', [
        level('wallDuration', card.duration(sec('wallDuration')), 'duration'),
        level('wallCooldown', card.reload(sec('wallCooldown')), 'cooldown'),
        mode('autoWall', auto.use, auto.wall),
      ]),
      tab('bomber', [
        level('bomberDamage', card.damage(step('bomberDamage'))),
        level('bomberCooldown', card.reloadMin(titleMinutes(step('bomberCooldown'))), 'cooldown'),
        mode('autoBomber', auto.use, auto.flyover(autoWait)),
      ]),
      tab('emp', [
        level('empCooldown', card.reload(sec('empCooldown')), 'cooldown'),
        level('empStun', card.stun(sec('empStun')), 'duration'),
        mode('autoEmp', auto.use, auto.emp),
      ]),
      tab('push', [
        level('pushCooldown', card.reload(sec('pushCooldown')), 'cooldown'),
        mode('autoPush', auto.use, auto.push),
      ]),
      tab('napalm', [
        level('napalmDamage', card.napalmDamage(step('napalmDamage'))),
        level('napalmDuration', card.napalmDuration(titleTenths(step('napalmDuration'))), 'duration'),
        level('napalmCooldown', card.reload(sec('napalmCooldown')), 'cooldown'),
        level('napalmWidth', card.napalmWidth),
        mode('autoNapalm', auto.use, auto.napalm),
      ]),
      tab('resources', [
        level('coins', card.coin(step('coins')), 'plus'),
        level('points', card.point(step('points')), 'plus'),
        mode('autoShop', auto.shop, auto.shopOffer, auto.shopHeld(titleSeconds(shopAutoBuyDelayMs))),
      ]),
    ],
  };
}
