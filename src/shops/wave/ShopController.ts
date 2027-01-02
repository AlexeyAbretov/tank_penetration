// Магазин между волнами списывает монеты и меняет покупки, которые читает бой.

import type Phaser from 'phaser';
import { ABILITY_IDS, ownedAbilityOrder, type AbilityId } from '@/abilities/abilityIds';
import { artilleryRules } from '@/abilities/artillery/artilleryRules';
import { empRules } from '@/abilities/emp/empRules';
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
import { NuclearStrike } from '@/abilities/nuclear/NuclearStrike';
import { pushRules } from '@/abilities/push/pushRules';
import { napalmRules } from '@/abilities/napalm/napalmRules';
import type { Tank } from '@/entities/tank/Tank';
import {
  aimSpeedFor,
  blastRadiusFor,
  fireDelayFor,
  flightMsFor,
  knockbackPxFor,
  maxFireRateLevel,
  maxShopAimSpeedLevel,
  maxShopBlastLevel,
  maxShopFlightLevel,
  maxShopKnockbackLevel,
  shellDamageFor,
} from '@/entities/tank/tankUpgrades';
import { GAME } from '@/gameConfig';
import type { ShopSave } from '@/saves/CombatSave';
import type { SpecializationBuild } from '@/specializations/SpecializationBuild';
import { shotBlastRadius, shotPierceChance, shotReloadMs, shotShellDamage } from '@/specializations/specializationShot';
import type { TankShotBase } from '@/ui/specializationBuildView';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import type { GameHud } from '@/ui/hud/GameHud';
import { ShopPanel, type ShopDelegate, type ShopView } from '@/ui/shops/ShopPanel';
import { WavePurchases } from './WavePurchases';
import { installEquipment } from './installEquipment';
import { gearOffer, waveUpgrade, type Gear, type WaveLevel } from './waveOffers';
import { waveShopView } from './waveShopView';

// Секунда после открытия магазина волны, затем автопокупка тратит монеты.
export const shopAutoBuyDelayMs = 1000;

type Economy = {
  getCoins: () => number;
  spendCoins: (amount: number) => boolean;
  addCoins: (amount: number) => void;
};

export class ShopController {
  readonly panel: ShopPanel;
  readonly purchases = new WavePurchases();
  private visible = false;
  // Пауза сцены. Покупки и «следующая волна» ждут продолжения.
  private paused = false;

  constructor(
    protected readonly scene: Phaser.Scene,
    private readonly hud: GameHud,
    private readonly tank: Tank,
    protected readonly economy: Economy,
    private readonly bonuses: CombatBonuses,
    private readonly onContinue: () => void,
    private readonly onChanged: () => void,
    private readonly onVisibilityChange: () => void,
    // Витрина. Дебаг передаёт наследника с кнопкой «+». Обычная партия — само окно.
    Panel: new (
      scene: Phaser.Scene,
      shop: ShopDelegate,
      screen: { width: number; height: number },
    ) => ShopPanel = ShopPanel,
    // Состав следующей особой волны. Обычная партия передаёт строку фабрики.
    private readonly nextBrief: () => string | null = () => null,
    private readonly specializations?: SpecializationBuild,
    private readonly onMachineGunInstalled?: () => void,
  ) {
    this.panel = new Panel(scene, this, GAME);
  }

  // К покупкам партии RunSnapshot добавит монеты из кошелька и номер волны из WaveManager.
  capture(): ShopSave {
    const { purchases } = this;
    return {
      blast: purchases.blastLevel,
      damage: purchases.damageLevel,
      fireRate: purchases.fireRateLevel,
      flight: purchases.flightLevel,
      knockback: purchases.knockbackLevel,
      aimSpeed: purchases.aimSpeedLevel,
      wire: purchases.wireOwned,
      machineGun: purchases.machineGunOwned,
      laser: purchases.laserOwned,
      flame: purchases.flameOwned,
      salvo: purchases.salvoOwned,
      artillery: purchases.artilleryOwned,
      artilleryCooldown: purchases.artilleryCooldownLevel,
      ion: purchases.ionOwned,
      ionCooldown: purchases.ionCooldownLevel,
      ionSweep: purchases.ionSweepLevel,
      mines: purchases.minesOwned,
      minesCooldown: purchases.minesCooldownLevel,
      nuclear: purchases.nuclearOwned,
      nuclearCooldown: purchases.nuclearCooldownLevel,
      wall: purchases.wallOwned,
      wallDuration: purchases.wallDurationLevel,
      wallCooldown: purchases.wallCooldownLevel,
      mgDamage: purchases.mgDamageLevel,
      mgFireRate: purchases.mgFireRateLevel,
      mgFlight: purchases.mgFlightLevel,
      wireDamage: purchases.wireDamageLevel,
      flameDamage: purchases.flameDamageLevel,
      salvoDamage: purchases.salvoDamageLevel,
      artilleryDamage: purchases.artilleryDamageLevel,
      ionDamage: purchases.ionDamageLevel,
      minesDamage: purchases.minesDamageLevel,
      bomber: purchases.bomberOwned,
      bomberCooldown: purchases.bomberCooldownLevel,
      bomberDamage: purchases.bomberDamageLevel,
      emp: purchases.empOwned,
      empCooldown: purchases.empCooldownLevel,
      empStun: purchases.empStunLevel,
      push: purchases.pushOwned,
      pushCooldown: purchases.pushCooldownLevel,
      napalm: purchases.napalmOwned,
      napalmCooldown: purchases.napalmCooldownLevel,
      napalmDuration: purchases.napalmDurationLevel,
      napalmDamage: purchases.napalmDamageLevel,
      abilityOrder: purchases.ownedAbilities(),
    };
  }

  // Покупки уже оплачены в прошлой сессии: монеты не списываем, вещи сразу ставим на поле.
  restore(saved: ShopSave): void {
    const { purchases, bonuses } = this;
    purchases.blastLevel = Math.min(saved.blast, maxShopBlastLevel(bonuses.blast));
    purchases.damageLevel = saved.damage;
    purchases.fireRateLevel = Math.min(saved.fireRate, maxFireRateLevel(bonuses.speedLevel));
    purchases.flightLevel = Math.min(saved.flight, maxShopFlightLevel(bonuses.flightLevel));
    purchases.knockbackLevel = Math.min(saved.knockback, maxShopKnockbackLevel(bonuses.knockback));
    const aimSpeed = Number.isFinite(saved.aimSpeed) ? saved.aimSpeed : 0;
    purchases.aimSpeedLevel = Math.min(aimSpeed, maxShopAimSpeedLevel(bonuses.aimSpeedLevel));
    purchases.artilleryOwned = saved.artillery;
    purchases.artilleryCooldownLevel = Math.min(saved.artilleryCooldown, artilleryRules.maxShopCooldownLevel());
    purchases.ionOwned = saved.ion;
    purchases.ionCooldownLevel = Math.min(saved.ionCooldown, IonCannon.maxShopCooldownLevel);
    purchases.ionSweepLevel = Math.min(saved.ionSweep, IonCannon.maxShopSweepLevel);
    purchases.minesOwned = saved.mines;
    purchases.minesCooldownLevel = Math.min(saved.minesCooldown, Mines.maxShopCooldownLevel);
    purchases.nuclearOwned = saved.nuclear;
    purchases.nuclearCooldownLevel = Math.min(saved.nuclearCooldown, NuclearStrike.maxShopCooldownLevel(bonuses.nuclearCooldownLevel));
    purchases.wallOwned = saved.wall;
    purchases.wallDurationLevel = Math.min(saved.wallDuration, EnergyWall.maxShopDurationLevel);
    purchases.wallCooldownLevel = Math.min(saved.wallCooldown, EnergyWall.maxShopCooldownLevel);
    purchases.mgDamageLevel = saved.mgDamage;
    purchases.mgFireRateLevel = Math.min(saved.mgFireRate, MachineGun.maxFireRateLevel(bonuses.mgSpeedLevel));
    purchases.mgFlightLevel = Math.min(saved.mgFlight, MachineGun.maxShopFlightLevel(bonuses.mgFlightLevel));
    purchases.wireDamageLevel = saved.wireDamage;
    purchases.flameDamageLevel = saved.flameDamage;
    purchases.salvoDamageLevel = saved.salvoDamage;
    purchases.artilleryDamageLevel = saved.artilleryDamage;
    purchases.ionDamageLevel = saved.ionDamage;
    purchases.minesDamageLevel = saved.minesDamage;
    purchases.bomberOwned = saved.bomber;
    purchases.bomberCooldownLevel = Math.min(saved.bomberCooldown, BomberStrike.maxShopCooldownLevel);
    purchases.bomberDamageLevel = saved.bomberDamage;
    purchases.empOwned = saved.emp;
    purchases.empCooldownLevel = Math.min(saved.empCooldown, empRules.maxShopCooldownLevel());
    purchases.empStunLevel = Math.min(saved.empStun, empRules.maxShopStunLevel());
    purchases.pushOwned = saved.push;
    purchases.pushCooldownLevel = Math.min(saved.pushCooldown, pushRules.maxShopCooldownLevel(bonuses.pushCooldownLevel));
    purchases.napalmOwned = saved.napalm;
    purchases.napalmCooldownLevel = Math.min(saved.napalmCooldown, napalmRules.maxShopCooldownLevel());
    purchases.napalmDurationLevel = Math.min(saved.napalmDuration, napalmRules.maxShopDurationLevel);
    purchases.napalmDamageLevel = saved.napalmDamage;
    purchases.abilityOrder = ownedAbilityOrder((id) => purchases[`${id}Owned`], saved.abilityOrder ?? []);
    if (saved.wire) installEquipment(this.scene, this.tank, purchases, 'wireOwned');
    if (saved.machineGun) installEquipment(this.scene, this.tank, purchases, 'machineGunOwned');
    if (saved.laser) installEquipment(this.scene, this.tank, purchases, 'laserOwned');
    if (saved.flame) installEquipment(this.scene, this.tank, purchases, 'flameOwned');
    if (saved.salvo) installEquipment(this.scene, this.tank, purchases, 'salvoOwned');
  }

  // Чистая партия: уровни и постройки обнуляются. Предметы на поле убирает перезапуск сцены.
  reset(): void {
    Object.assign(this.purchases, new WavePurchases());
    this.dismiss();
  }

  get shopOpen(): boolean {
    return this.visible;
  }

  open(): void {
    this.visible = true;
    this.onVisibilityChange();
    this.panel.show(this.view());
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.panel.setPaused(paused);
  }

  // После трёх улучшений танка пробуем улучшить установленный пулемёт.
  // Если танку ничего не купить, проверяем пулемёт сразу. Остаток монет сохраняется.
  // «Пуля» и «урон» пулемёта здесь одна кнопка «+1 урон», дальше перезарядка и полёт.
  // Окно и запись — один раз в конце.
  spendTankThenGun(): void {
    if (!this.shopOpen || this.paused) {
      return;
    }
    const tankRest: WaveLevel[] = ['blastLevel', 'flightLevel', 'knockbackLevel'];
    const gun: WaveLevel[] = ['mgDamageLevel', 'mgFireRateLevel', 'mgFlightLevel'];
    const buyFirst = (keys: WaveLevel[]) => keys.some(key => this.tryUpgrade(key));
    // Урон, перезарядка и поворот держатся рядом: шаг берёт самое дешёвое из трёх.
    const buyTank = () => this.buyCheapestCore() || buyFirst(tankRest);

    let tankBuys = 0;
    for (;;) {
      if (this.purchases.machineGunOwned && tankBuys >= 3 && buyFirst(gun)) {
        tankBuys = 0;
      } else if (buyTank()) {
        tankBuys += 1;
      } else if (this.purchases.machineGunOwned && buyFirst(gun)) {
        tankBuys = 0;
      } else {
        break;
      }
    }
    this.refresh();
  }

  // При равной цене сначала урон, затем поворот, затем перезарядка.
  private buyCheapestCore(): boolean {
    const keys: WaveLevel[] = ['damageLevel', 'aimSpeedLevel', 'fireRateLevel'];
    let best: WaveLevel | undefined;
    let bestPrice = Infinity;
    const coins = this.economy.getCoins();
    for (const key of keys) {
      const offer = waveUpgrade(key, this.purchases, this.bonuses, coins);
      if (offer.canBuy && offer.price < bestPrice) {
        best = key;
        bestPrice = offer.price;
      }
    }
    return best !== undefined && this.tryUpgrade(best);
  }

  // «Следующая волна». На паузе кнопка молчит: иначе бой стартовал бы под плашкой «ПАУЗА».
  closeAndContinue(): void {
    if (!this.shopOpen || this.paused) {
      return;
    }
    this.dismiss();
    this.onContinue();
  }

  // При поражении и перезапуске волны следующую волну не начинаем.
  dismiss(): void {
    if (!this.shopOpen) {
      return;
    }
    this.panel.hide();
    this.visible = false;
    this.onVisibilityChange();
  }

  // Ручной клик и каждый шаг автопокупки заново читают баланс и уровень.
  private tryUpgrade(key: WaveLevel): boolean {
    if (this.paused) {
      return false;
    }
    const offer = waveUpgrade(key, this.purchases, this.bonuses, this.economy.getCoins());
    if (!offer.canBuy || !this.economy.spendCoins(offer.price)) {
      return false;
    }
    this.purchases[key] = offer.level + 1;
    return true;
  }

  private buyLevel(key: WaveLevel): void {
    if (this.tryUpgrade(key)) {
      this.refresh();
    }
  }

  private buyGear(key: Gear): void {
    if (this.paused) {
      return;
    }
    const offer = gearOffer(key, this.purchases, this.economy.getCoins());
    if (!offer.canBuy || !this.economy.spendCoins(offer.price)) {
      return;
    }
    installEquipment(this.scene, this.tank, this.purchases, key);
    if (key === 'machineGunOwned') {
      this.onMachineGunInstalled?.();
    }
    const ability = abilityFromGear(key);
    if (ability) {
      this.purchases.rememberAbility(ability);
    }
    this.refresh();
  }

  // Текущая скорость башни: покупки партии и постоянный уровень.
  aimSpeed(): number {
    return aimSpeedFor(this.purchases.aimSpeedLevel, this.bonuses.aimSpeedLevel);
  }

  // Над полем остаётся урон. Остальные текущие числа танк, пулемёт и ресурсы отдают окну характеристик.
  syncTankStats(): void {
    const owned = this.specializations?.owned() ?? [];
    const base = this.shotBase();
    const damage = shotShellDamage(base.damage, owned);
    const blastRadius = shotBlastRadius(base.blastRadius, owned);
    const pierceChance = shotPierceChance(owned);
    const fireDelayMs = shotReloadMs(base.fireDelayMs, owned);
    const flightMs = flightMsFor(this.purchases.flightLevel, this.bonuses.flightLevel);
    this.hud.setTankStats(
      damage,
      blastRadius,
      pierceChance,
      fireDelayMs,
      flightMs,
      this.bonuses.coins,
      this.bonuses.points,
    );
    this.hud.setCombatInfo?.({
      damage,
      blastRadius,
      pierceChance,
      fireDelayMs,
      flightMs,
      aimSpeed: this.aimSpeed(),
      knockback: knockbackPxFor(this.purchases.knockbackLevel, this.bonuses.knockback),
      absorb: this.bonuses.absorbChance,
      gunOwned: this.purchases.machineGunOwned,
      gunDamage: MachineGun.shop.damage + this.bonuses.mgDamage + this.purchases.mgDamageLevel,
      gunBullets: this.bonuses.mgBullets,
      gunFireDelayMs: MachineGun.fireDelayFor(this.purchases.mgFireRateLevel, this.bonuses.mgSpeedLevel),
      gunFlightMs: MachineGun.flightMsFor(this.purchases.mgFlightLevel, this.bonuses.mgFlightLevel),
      coins: this.bonuses.coins,
      points: this.bonuses.points,
    });
    this.hud.setSpecializations?.(owned, base);
    if (this.shopOpen) {
      this.panel.refresh(this.view());
    }
  }

  openBuildCard(): void {
    this.hud.toggleBuildCard();
  }

  private shotBase(): TankShotBase {
    return {
      damage: shellDamageFor(EnemyUnit.shellDamage, this.purchases.damageLevel, this.bonuses.damage),
      blastRadius: blastRadiusFor(this.purchases.blastLevel, this.bonuses.blast),
      pierceChance: shotPierceChance(this.specializations?.owned() ?? []),
      fireDelayMs: fireDelayFor(this.purchases.fireRateLevel, this.bonuses.speedLevel),
    };
  }

  // Окно уже открыто: подпись и серые кнопки читают новое число монет.
  refreshCoins(): void {
    if (!this.shopOpen) {
      return;
    }
    this.panel.refresh(this.view());
  }

  private refresh(): void {
    this.hud.setCoins(this.economy.getCoins());
    this.syncTankStats();
    this.panel.refresh(this.view());
    this.onChanged();
  }

  // Заголовок окна и, если витрина открыта, карточки на новом языке.
  applyLanguage(): void {
    this.panel.applyLanguage();
    this.syncTankStats();
  }

  private view(): ShopView {
    return {
      ...waveShopView(
        this.purchases, this.bonuses, this.economy.getCoins(),
        key => this.buyLevel(key), key => this.buyGear(key),
        this.nextBrief(),
      ),
      specializations: this.specializations?.owned() ?? [],
    };
  }
}

function abilityFromGear(key: Gear): AbilityId | undefined {
  const id = key.slice(0, -'Owned'.length);
  return (ABILITY_IDS as readonly string[]).includes(id) ? id as AbilityId : undefined;
}
