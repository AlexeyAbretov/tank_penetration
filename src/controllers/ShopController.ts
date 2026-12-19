// Покупки между волнами. Окно ShopPanel только рисует кнопки и зовёт методы ниже.
// Уровни живут здесь, пока жива партия. В localStorage их кладёт CombatSave через capture().
// Постоянные прибавки к урону, взрыву, пробиванию и монетам приходят снаружи и за партию не меняются.

import type Phaser from 'phaser';
import { cooldownFor, cooldownLabel } from '@/abilities/Ability.utils';
import { ArtilleryStrikeAbilityConfig } from '@/abilities/ArtilleryStrikeAbility/ArtilleryStrikeAbilityConfig';
import { EmpFlashAbilityConfig } from '@/abilities/EmpFlashAbility/EmpFlashAbilityConfig';
import { BomberStrike } from '@/entities/BomberStrike';
import { EnergyWall } from '@/entities/EnergyWall';
import { IonCannon } from '@/entities/IonCannon';
import { BarbedWire } from '@/entities/BarbedWire';
import { FlameTank } from '@/entities/FlameTank';
import { Infantry } from '@/entities/Infantry';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/entities/Mines';
import { NuclearStrike } from '@/entities/NuclearStrike';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { Tank } from '@/entities/Tank/Tank';
import { GAME } from '@/gameConfig';
import { t } from '@/locale';
import { shopPrice } from '@/shopPrice';
import { waveEmpStunOffer } from '@/shops/empStunOffer';
import { WavePurchases } from '@/shops/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { stunLabel } from '@/ui/shops/stunLabel';
import {
  coinCostPrefix,
  ShopPanel,
  type ShopCardView,
  type ShopDelegate,
  type ShopTabView,
  type ShopView,
} from '@/ui/shops/ShopPanel';
import type { GameHud } from '@/ui/huds/GameHud';
import type { ShopSave } from '@/saves/CombatSave';

type GearId = 'wire' | 'machineGun' | 'laser' | 'flame' | 'salvo' | 'artillery' | 'ion' | 'mines' | 'nuclear' | 'wall' | 'bomber' | 'emp';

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
  // Пачка автопокупки. Пока true, каждая ступень не пишет партию и не перерисовывает окно.
  private batch = false;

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
  ) {
    this.panel = new Panel(scene, this, GAME);
  }

  // Снимок покупок для сохранения партии. Монеты и номер волны пишет сцена, не этот метод.
  capture(): ShopSave {
    const { purchases } = this;
    return {
      blast: purchases.blastLevel,
      damage: purchases.damageLevel,
      fireRate: purchases.fireRateLevel,
      flight: purchases.flightLevel,
      knockback: purchases.knockbackLevel,
      pierce: purchases.pierceLevel,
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
    };
  }

  // Покупки уже оплачены в прошлой сессии: монеты не списываем, вещи сразу ставим на поле.
  restore(saved: ShopSave): void {
    const { purchases, bonuses } = this;
    purchases.blastLevel = Math.min(saved.blast, Tank.maxShopBlastLevel(bonuses.blast));
    purchases.damageLevel = saved.damage;
    purchases.fireRateLevel = Math.min(saved.fireRate, Tank.maxFireRateLevel(bonuses.speedLevel));
    purchases.flightLevel = Math.min(saved.flight, Tank.maxShopFlightLevel(bonuses.flightLevel));
    purchases.knockbackLevel = Math.min(saved.knockback, Tank.maxShopKnockbackLevel(bonuses.knockback));
    purchases.pierceLevel = Math.min(saved.pierce, Tank.maxShopPierceLevel(bonuses.pierce));
    purchases.wireOwned = saved.wire;
    if (saved.wire) {
      purchases.wire = new BarbedWire(this.scene);
    }
    purchases.machineGunOwned = saved.machineGun;
    if (saved.machineGun) {
      purchases.machineGun = this.installMachineGun();
    }
    purchases.laserOwned = saved.laser;
    if (saved.laser) {
      purchases.laser = this.installLaser();
    }
    purchases.flameOwned = saved.flame;
    if (saved.flame) {
      purchases.flame = this.installFlame();
    }
    purchases.salvoOwned = saved.salvo;
    if (saved.salvo) {
      purchases.salvo = this.installSalvo();
    }
    purchases.artilleryOwned = saved.artillery;
    purchases.artilleryCooldownLevel = Math.min(saved.artilleryCooldown, ArtilleryStrikeAbilityConfig.maxShopCooldownLevel());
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
    purchases.empCooldownLevel = Math.min(saved.empCooldown, EmpFlashAbilityConfig.maxShopCooldownLevel());
    purchases.empStunLevel = Math.min(saved.empStun, EmpFlashAbilityConfig.maxShopStunLevel());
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
    if (!this.shopOpen || this.isPaused()) {
      return;
    }
    const tank = [
      () => this.buyDamage(),
      () => this.buyFireRate(),
      () => this.buyBlast(),
      () => this.buyFlight(),
      () => this.buyKnockback(),
      () => this.buyPierce(),
    ];
    const gun = [
      () => this.buyMgDamage(),
      () => this.buyMgFireRate(),
      () => this.buyMgFlight(),
    ];
    this.batch = true;
    try {
      let tankBuys = 0;
      for (;;) {
        if (this.purchases.machineGunOwned && tankBuys >= 3 && this.buyFirst(gun)) {
          tankBuys = 0;
          continue;
        }
        if (this.buyFirst(tank)) {
          tankBuys += 1;
          continue;
        }
        if (this.purchases.machineGunOwned && this.buyFirst(gun)) {
          tankBuys = 0;
          continue;
        }
        break;
      }
    } finally {
      this.batch = false;
    }
    this.refresh();
  }

  // «Следующая волна». На паузе кнопка молчит: иначе бой стартовал бы под плашкой «ПАУЗА».
  closeAndContinue(): void {
    if (!this.shopOpen || this.isPaused()) {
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

  // +1 к радиусу взрыва. Вместе с прогрессом не выше Tank.maxBlastLevel.
  // Цена — от уровня этой кнопки. Прогресс радиус поднимает, лестницу цены не двигает.
  buyBlast(): void {
    if (this.isPaused() || this.blastOfferLevel() >= Tank.maxBlastLevel) {
      return;
    }
    const cost = ShopController.upgradeCost(this.purchases.blastLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.blastLevel += 1;
    this.refresh();
  }

  // +1 к урону снаряда танка. Цена — от уровня этой кнопки.
  // Прогресс урон поднимает, лестницу цены не двигает.
  buyDamage(): void {
    if (this.isPaused()) {
      return;
    }
    const cost = ShopController.upgradeCost(this.purchases.damageLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.damageLevel += 1;
    this.refresh();
  }

  // Короче пауза между выстрелами. Выше Tank.maxFireRateLevel уровень не поднимается.
  // Цена от уровня этой кнопки. Прогресс секунды снимает, но лестницу цены не двигает:
  // его шаг 0,01 с, а у партии 0,02 с.
  buyFireRate(): void {
    if (this.isPaused() || this.purchases.fireRateLevel >= Tank.maxFireRateLevel(this.bonuses.speedLevel)) {
      return;
    }
    const cost = ShopController.upgradeCost(this.purchases.fireRateLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.fireRateLevel += 1;
    this.refresh();
  }

  // Короче полёт снаряда через поле. Выше Tank.maxShopFlightLevel уровень не поднимается.
  // Цена от уже купленного уровня этой кнопки: 300 × 1,15.
  buyFlight(): void {
    if (this.isPaused() || this.purchases.flightLevel >= Tank.maxShopFlightLevel(this.bonuses.flightLevel)) {
      return;
    }
    const cost = ShopController.flightCost(this.purchases.flightLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.flightLevel += 1;
    this.refresh();
  }

  // +3 px отталкивания снарядом. Вместе с прогрессом не выше Tank.maxKnockbackPx.
  // Цена от уже купленного уровня этой кнопки: 100 × 1,15.
  buyKnockback(): void {
    if (this.isPaused() || this.purchases.knockbackLevel >= Tank.maxShopKnockbackLevel(this.bonuses.knockback)) {
      return;
    }
    const cost = ShopController.knockbackCost(this.purchases.knockbackLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.knockbackLevel += 1;
    this.refresh();
  }

  // +1% шанса прошивания. Вместе с прогрессом не выше Tank.maxPierceChance.
  // Цена от уже купленного уровня этой кнопки: 100 × 1,15.
  buyPierce(): void {
    if (this.isPaused() || this.purchases.pierceLevel >= Tank.maxShopPierceLevel(this.bonuses.pierce)) {
      return;
    }
    const cost = ShopController.pierceCost(this.purchases.pierceLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.pierceLevel += 1;
    this.refresh();
  }

  // Одна полоса проволоки на партию. Повторный вызов ничего не ставит.
  buyWire(): void {
    const cost = shopPrice(BarbedWire.shop.cost);
    if (this.isPaused() || this.purchases.wireOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.wireOwned = true;
    this.purchases.wire = new BarbedWire(this.scene);
    this.refresh();
  }

  // Ствол на башне. Стрельбу по таймеру считает CombatSystem, здесь только факт покупки.
  buyMachineGun(): void {
    const cost = shopPrice(MachineGun.shop.cost);
    if (this.isPaused() || this.purchases.machineGunOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.machineGunOwned = true;
    this.purchases.machineGun = this.installMachineGun();
    this.refresh();
  }

  // Установка под днищем танка. Стрельбу по таймеру считает CombatSystem.
  buyLaser(): void {
    const cost = shopPrice(LaserDefense.shop.cost);
    if (this.isPaused() || this.purchases.laserOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.laserOwned = true;
    this.purchases.laser = this.installLaser();
    this.refresh();
  }

  // Машина между крышей танка и РСЗО. Струю по таймеру считает CombatSystem.
  buyFlame(): void {
    const cost = shopPrice(FlameTank.shop.cost);
    if (this.isPaused() || this.purchases.flameOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.flameOwned = true;
    this.purchases.flame = this.installFlame();
    this.refresh();
  }

  // Ствол садится на башню здесь, при покупке.
  private installMachineGun(): MachineGun {
    const gun = new MachineGun(this.scene);
    this.tank.attachToTurret(gun, MachineGun.aimBox());
    return gun;
  }

  // Установка над крышей танка. Стрельбу по таймеру считает CombatSystem.
  buySalvo(): void {
    const cost = shopPrice(RocketSalvo.shop.cost);
    if (this.isPaused() || this.purchases.salvoOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.salvoOwned = true;
    this.purchases.salvo = this.installSalvo();
    this.refresh();
  }

  // Корпус ниже днища танка, башня смотрит вправо. Танк рисуется поверх стыка.
  private installLaser(): LaserDefense {
    const hull = Tank.hullBox();
    const laser = new LaserDefense(this.scene);
    laser.setPosition(hull.x + hull.w / 2, hull.y + hull.h + LaserDefense.mount.belowBelly);
    this.tank.add(laser);
    this.tank.sendToBack(laser);
    return laser;
  }

  // Гусеницы выше крыши танка и ниже колёс РСЗО. РСЗО остаётся верхним слоем.
  private installFlame(): FlameTank {
    const hull = Tank.hullBox();
    const flame = new FlameTank(this.scene);
    flame.setPosition(
      hull.x + hull.w / 2,
      hull.y - FlameTank.mount.aboveRoof - FlameTank.layout.trackY,
    );
    this.tank.add(flame);
    if (this.purchases.salvo) {
      this.tank.bringToTop(this.purchases.salvo);
    }
    return flame;
  }

  // Колёса выше крыши танка. Картинка рисуется поверх башни: машина стоит в воздухе над ней.
  private installSalvo(): RocketSalvo {
    const hull = Tank.hullBox();
    const salvo = new RocketSalvo(this.scene);
    salvo.setPosition(
      hull.x + hull.w / 2,
      hull.y - RocketSalvo.mount.aboveRoof - RocketSalvo.layout.wheelY,
    );
    this.tank.add(salvo);
    return salvo;
  }

  // Открывает клавишу 1. Залп и перезарядку считает CombatSystem.
  buyArtillery(): void {
    const cost = shopPrice(ArtilleryStrikeAbilityConfig.shop.cost);
    if (this.isPaused() || this.purchases.artilleryOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.artilleryOwned = true;
    this.refresh();
  }

  // −1 с к откату артиллерии. Партия снимает свои 20 с и останавливается на 40 с без очков.
  buyArtilleryCooldown(): void {
    if (this.isPaused() || !this.purchases.artilleryOwned) {
      return;
    }
    if (this.purchases.artilleryCooldownLevel >= ArtilleryStrikeAbilityConfig.maxShopCooldownLevel()) {
      return;
    }
    const now = cooldownFor(this.purchases.artilleryCooldownLevel,
      this.bonuses.artilleryCooldownLevel,
      ArtilleryStrikeAbilityConfig);
    if (cooldownFor(this.purchases.artilleryCooldownLevel + 1,
      this.bonuses.artilleryCooldownLevel,
      ArtilleryStrikeAbilityConfig) >= now) {
      return;
    }
    const cost = ShopController.artilleryCooldownCost(this.purchases.artilleryCooldownLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.artilleryCooldownLevel += 1;
    this.refresh();
  }

  // Открывает клавишу 7. Вспышку и глушение считает CombatSystem.
  buyEmp(): void {
    const cost = shopPrice(EmpFlashAbilityConfig.shop.cost);
    if (this.isPaused() || this.purchases.empOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.empOwned = true;
    this.refresh();
  }

  // −1 с к откату ЭМИ. Партия снимает свою минуту и останавливается на 2:00 без очков.
  buyEmpCooldown(): void {
    if (this.isPaused() || !this.purchases.empOwned) {
      return;
    }
    if (this.purchases.empCooldownLevel >= EmpFlashAbilityConfig.maxShopCooldownLevel()) {
      return;
    }
    const now = cooldownFor(this.purchases.empCooldownLevel, this.bonuses.empCooldownLevel, EmpFlashAbilityConfig);
    if (cooldownFor(this.purchases.empCooldownLevel + 1, this.bonuses.empCooldownLevel, EmpFlashAbilityConfig) >= now) {
      return;
    }
    const cost = ShopController.empCooldownCost(this.purchases.empCooldownLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.empCooldownLevel += 1;
    this.refresh();
  }

  buyEmpStun(): void {
    if (this.isPaused()) {
      return;
    }
    const offer = waveEmpStunOffer(this.purchases, this.bonuses.empStunLevel, this.economy.getCoins());
    if (!offer.canBuy || !this.economy.spendCoins(offer.price)) {
      return;
    }
    this.purchases.empStunLevel = offer.level + 1;
    this.refresh();
  }

  // Открывает клавишу 4. Ход луча считает CombatSystem.
  buyIon(): void {
    const cost = shopPrice(IonCannon.shop.cost);
    if (this.isPaused() || this.purchases.ionOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.ionOwned = true;
    this.refresh();
  }

  // −1 с к откату ионной пушки. Партия снимает свои 20 с и останавливается на 40 с без очков.
  buyIonCooldown(): void {
    if (this.isPaused() || !this.purchases.ionOwned) {
      return;
    }
    if (this.purchases.ionCooldownLevel >= IonCannon.maxShopCooldownLevel) {
      return;
    }
    const now = IonCannon.cooldownFor(this.purchases.ionCooldownLevel, this.bonuses.ionCooldownLevel);
    if (IonCannon.cooldownFor(this.purchases.ionCooldownLevel + 1, this.bonuses.ionCooldownLevel) >= now) {
      return;
    }
    const cost = ShopController.ionCooldownCost(this.purchases.ionCooldownLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.ionCooldownLevel += 1;
    this.refresh();
  }

  // −0,10 с к ходу ионной пушки. Партия снимает свою 1 с и останавливается на 4 с без очков.
  buyIonSweep(): void {
    if (this.isPaused() || !this.purchases.ionOwned) {
      return;
    }
    if (this.purchases.ionSweepLevel >= IonCannon.maxShopSweepLevel) {
      return;
    }
    const now = IonCannon.sweepFor(this.purchases.ionSweepLevel, this.bonuses.ionSweepLevel);
    if (IonCannon.sweepFor(this.purchases.ionSweepLevel + 1, this.bonuses.ionSweepLevel) >= now) {
      return;
    }
    const cost = ShopController.ionSweepCost(this.purchases.ionSweepLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.ionSweepLevel += 1;
    this.refresh();
  }

  // Открывает клавишу 3. Падение и взрыв считает CombatSystem.
  buyNuclear(): void {
    const cost = shopPrice(NuclearStrike.shop.cost);
    if (this.isPaused() || this.purchases.nuclearOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.nuclearOwned = true;
    this.refresh();
  }

  // −1 с к откату атомного взрыва. Партия добивает остаток до 2 минут.
  buyNuclearCooldown(): void {
    if (this.isPaused() || !this.purchases.nuclearOwned) {
      return;
    }
    if (this.purchases.nuclearCooldownLevel >= NuclearStrike.maxShopCooldownLevel(this.bonuses.nuclearCooldownLevel)) {
      return;
    }
    const now = NuclearStrike.cooldownFor(this.purchases.nuclearCooldownLevel, this.bonuses.nuclearCooldownLevel);
    if (NuclearStrike.cooldownFor(this.purchases.nuclearCooldownLevel + 1, this.bonuses.nuclearCooldownLevel) >= now) {
      return;
    }
    const cost = ShopController.nuclearCooldownCost(this.purchases.nuclearCooldownLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.nuclearCooldownLevel += 1;
    this.refresh();
  }

  // Открывает клавишу 5. Завесу и срок считает CombatSystem.
  buyWall(): void {
    const cost = shopPrice(EnergyWall.shop.cost);
    if (this.isPaused() || this.purchases.wallOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.wallOwned = true;
    this.refresh();
  }

  // +0,10 с к завесе. Партия прибавляет свою 1 с и останавливается на 2 с без очков.
  buyWallDuration(): void {
    if (this.isPaused() || !this.purchases.wallOwned) {
      return;
    }
    if (this.purchases.wallDurationLevel >= EnergyWall.maxShopDurationLevel) {
      return;
    }
    const now = EnergyWall.durationFor(this.purchases.wallDurationLevel, this.bonuses.wallDurationLevel);
    if (EnergyWall.durationFor(this.purchases.wallDurationLevel + 1, this.bonuses.wallDurationLevel) <= now) {
      return;
    }
    const cost = ShopController.wallDurationCost(this.purchases.wallDurationLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.wallDurationLevel += 1;
    this.refresh();
  }

  // −0,10 с к откату стены. Партия снимает свои 0,5 с и останавливается на 2:59,5 без очков.
  buyWallCooldown(): void {
    if (this.isPaused() || !this.purchases.wallOwned) {
      return;
    }
    if (this.purchases.wallCooldownLevel >= EnergyWall.maxShopCooldownLevel) {
      return;
    }
    const now = EnergyWall.cooldownFor(this.purchases.wallCooldownLevel, this.bonuses.wallCooldownLevel);
    if (EnergyWall.cooldownFor(this.purchases.wallCooldownLevel + 1, this.bonuses.wallCooldownLevel) >= now) {
      return;
    }
    const cost = ShopController.wallCooldownCost(this.purchases.wallCooldownLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.wallCooldownLevel += 1;
    this.refresh();
  }

  // Открывает клавишу 2. Постановку и подрыв считает CombatSystem.
  buyMines(): void {
    const cost = shopPrice(Mines.shop.cost);
    if (this.isPaused() || this.purchases.minesOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.minesOwned = true;
    this.refresh();
  }

  // −1 с к откату мин. Партия снимает свои 20 с и останавливается на 40 с без очков.
  buyMinesCooldown(): void {
    if (this.isPaused() || !this.purchases.minesOwned) {
      return;
    }
    if (this.purchases.minesCooldownLevel >= Mines.maxShopCooldownLevel) {
      return;
    }
    const now = Mines.cooldownFor(this.purchases.minesCooldownLevel, this.bonuses.minesCooldownLevel);
    if (Mines.cooldownFor(this.purchases.minesCooldownLevel + 1, this.bonuses.minesCooldownLevel) >= now) {
      return;
    }
    const cost = ShopController.minesCooldownCost(this.purchases.minesCooldownLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.minesCooldownLevel += 1;
    this.refresh();
  }

  // +1 к пуле. Пока ствола нет, уровень не растёт: прибавка не к чему.
  // Цена — от уровня этой кнопки. Прогресс урон поднимает, лестницу не двигает.
  buyMgDamage(): void {
    this.buyDamageLevel(this.purchases.machineGunOwned, this.purchases.mgDamageLevel, (level) => {
      this.purchases.mgDamageLevel = level;
    });
  }

  // Короче пауза между очередями. Выше MachineGun.maxFireRateLevel уровень не поднимается.
  // Цена от уровня этой кнопки. Прогресс секунды снимает, но лестницу цены не двигает:
  // его шаг 0,01 с, а у партии 0,02 с.
  buyMgFireRate(): void {
    if (
      this.isPaused() || !this.purchases.machineGunOwned ||
      this.purchases.mgFireRateLevel >= MachineGun.maxFireRateLevel(this.bonuses.mgSpeedLevel)
    ) {
      return;
    }
    const cost = ShopController.upgradeCost(this.purchases.mgFireRateLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.mgFireRateLevel += 1;
    this.refresh();
  }

  // Короче полёт пули через поле. Выше MachineGun.maxShopFlightLevel уровень не поднимается.
  // Цена от уже купленного уровня этой кнопки: 300 × 1,15.
  buyMgFlight(): void {
    if (
      this.isPaused() || !this.purchases.machineGunOwned ||
      this.purchases.mgFlightLevel >= MachineGun.maxShopFlightLevel(this.bonuses.mgFlightLevel)
    ) {
      return;
    }
    const cost = ShopController.flightCost(this.purchases.mgFlightLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.mgFlightLevel += 1;
    this.refresh();
  }

  // Цена — от уровня этой кнопки. Прогресс урон поднимает, лестницу не двигает.
  buyWireDamage(): void {
    this.buyDamageLevel(this.purchases.wireOwned, this.purchases.wireDamageLevel, (level) => {
      this.purchases.wireDamageLevel = level;
    });
  }

  // Струя и пятно на земле получают одну и ту же прибавку.
  buyFlameDamage(): void {
    this.buyDamageLevel(this.purchases.flameOwned, this.purchases.flameDamageLevel, (level) => {
      this.purchases.flameDamageLevel = level;
    });
  }

  // Цена — от уровня этой кнопки. Прогресс урон поднимает, лестницу не двигает.
  buySalvoDamage(): void {
    this.buyDamageLevel(this.purchases.salvoOwned, this.purchases.salvoDamageLevel, (level) => {
      this.purchases.salvoDamageLevel = level;
    });
  }

  buyArtilleryDamage(): void {
    this.buyDamageLevel(this.purchases.artilleryOwned, this.purchases.artilleryDamageLevel, (level) => {
      this.purchases.artilleryDamageLevel = level;
    });
  }

  buyIonDamage(): void {
    this.buyDamageLevel(this.purchases.ionOwned, this.purchases.ionDamageLevel, (level) => {
      this.purchases.ionDamageLevel = level;
    });
  }

  buyMinesDamage(): void {
    this.buyDamageLevel(this.purchases.minesOwned, this.purchases.minesDamageLevel, (level) => {
      this.purchases.minesDamageLevel = level;
    });
  }

  // Открывает клавишу 6. Пролёт и перезарядку считает CombatSystem.
  buyBomber(): void {
    const cost = shopPrice(BomberStrike.shop.cost);
    if (this.isPaused() || this.purchases.bomberOwned || this.economy.getCoins() < cost) {
      return;
    }
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.bomberOwned = true;
    this.refresh();
  }

  // −0,1 мин к откату бомбардировщика. Партия снимает свою минуту и останавливается на 2:00 без очков.
  buyBomberCooldown(): void {
    if (this.isPaused() || !this.purchases.bomberOwned) {
      return;
    }
    if (this.purchases.bomberCooldownLevel >= BomberStrike.maxShopCooldownLevel) {
      return;
    }
    const now = BomberStrike.cooldownFor(this.purchases.bomberCooldownLevel, this.bonuses.bomberCooldownLevel);
    if (BomberStrike.cooldownFor(this.purchases.bomberCooldownLevel + 1, this.bonuses.bomberCooldownLevel) >= now) {
      return;
    }
    const cost = ShopController.bomberCooldownCost(this.purchases.bomberCooldownLevel);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    this.purchases.bomberCooldownLevel += 1;
    this.refresh();
  }

  buyBomberDamage(): void {
    this.buyDamageLevel(this.purchases.bomberOwned, this.purchases.bomberDamageLevel, (level) => {
      this.purchases.bomberDamageLevel = level;
    });
  }

  // Строка характеристик над полем: урон и взрыв партии плюс постоянные уровни.
  syncTankStats(): void {
    this.hud.setTankStats(
      Infantry.shellDamage + this.purchases.damageLevel + this.bonuses.damage,
      Tank.blastRadiusFor(this.purchases.blastLevel + this.bonuses.blast),
      Tank.pierceChanceFor(this.purchases.pierceLevel, this.bonuses.pierce),
      Tank.fireDelayFor(this.purchases.fireRateLevel, this.bonuses.speedLevel),
      Tank.flightMsFor(this.purchases.flightLevel, this.bonuses.flightLevel),
      this.bonuses.coins,
      this.bonuses.points,
    );
  }

  private isPaused(): boolean {
    return this.paused;
  }

  // Первая кнопка списка, на которую хватает монет. false — ни одна не списала.
  private buyFirst(offers: ReadonlyArray<() => void>): boolean {
    const before = this.economy.getCoins();
    for (const offer of offers) {
      offer();
      if (this.economy.getCoins() < before) {
        return true;
      }
    }
    return false;
  }

  // Окно уже открыто: подпись и серые кнопки читают новое число монет.
  refreshCoins(): void {
    if (!this.shopOpen) {
      return;
    }
    this.panel.refresh(this.view());
  }

  private refresh(): void {
    if (this.batch) {
      return;
    }
    this.hud.setCoins(this.economy.getCoins());
    this.syncTankStats();
    this.panel.refresh(this.view());
    this.onChanged();
  }

  // Заголовок окна и, если витрина открыта, карточки на новом языке.
  applyLanguage(): void {
    this.panel.applyLanguage();
    if (this.shopOpen) {
      this.panel.refresh(this.view());
    }
  }

  private step(maxed: boolean, level: number, now: string | number, next: string | number): string {
    const line = t().line;
    return maxed ? line.now(level, now) : line.step(level, now, next);
  }

  private pctLine(maxed: boolean, level: number, now: number, next: number): string {
    const line = t().line;
    return maxed ? line.pct(level, now) : line.pctStep(level, now, next);
  }

  // Первая покупка уровня стоит 3. Каждая следующая — на 15% дороже:
  // 3, 3, 4, 5, 5, 6, … К 20-му уровню около 50, к 30-му около 200.
  private static upgradeCost(level: number): number {
    return shopPrice(Math.round(3 * 1.15 ** Math.max(0, level)));
  }

  // Первая покупка отталкивания стоит 100. Дальше та же ступень 15%:
  // 100, 115, 132, 152, …
  private static knockbackCost(level: number): number {
    return shopPrice(Math.round(100 * 1.15 ** Math.max(0, level)));
  }

  // Первая покупка пробивания стоит 100. Дальше та же ступень 15%:
  // 100, 115, 132, 152, …
  private static pierceCost(level: number): number {
    return shopPrice(Math.round(100 * 1.15 ** Math.max(0, level)));
  }

  // Первая покупка полёта стоит 300. Дальше та же ступень 15%:
  // 300, 345, 397, 456, …
  private static flightCost(level: number): number {
    return shopPrice(Math.round(300 * 1.15 ** Math.max(0, level)));
  }

  // Первая секунда отката артиллерии стоит 1000. Дальше цена растёт на 15% за уровень.
  // В JavaScript 1000 * 1.15 ** 2 чуть меньше 1322,5, поэтому третья цена округляется до 1322.
  private static artilleryCooldownCost(level: number): number {
    return shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  }

  // Шаг отката бомбардировщика стоит столько же, сколько секунда отката артиллерии.
  private static bomberCooldownCost(level: number): number {
    return shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  }

  // Первая секунда отката ионной пушки стоит 1000. Дальше та же ступень 15%:
  // 1000, 1150, 1322, 1521, …
  private static ionCooldownCost(level: number): number {
    return shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  }

  // Первый шаг хода ионной пушки стоит 500. Дальше та же ступень 15%:
  // 500, 575, 661, 760, …
  private static ionSweepCost(level: number): number {
    return shopPrice(Math.round(500 * 1.15 ** Math.max(0, level)));
  }

  // Первая секунда отката мин стоит 1000. Дальше та же ступень 15%:
  // 1000, 1150, 1322, 1521, …
  private static minesCooldownCost(level: number): number {
    return shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  }

  // Первая секунда отката атомного взрыва стоит 1000. Дальше та же ступень 15%:
  // 1000, 1150, 1322, 1521, …
  private static nuclearCooldownCost(level: number): number {
    return shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  }

  // Первый шаг длительности стены стоит 500. Дальше та же ступень 15%:
  // 500, 575, 661, 760, …
  private static wallDurationCost(level: number): number {
    return shopPrice(Math.round(500 * 1.15 ** Math.max(0, level)));
  }

  // Первый шаг отката стены стоит 1000. Дальше та же ступень 15%:
  // 1000, 1150, 1322, 1521, …
  private static wallCooldownCost(level: number): number {
    return shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  }

  // Первая секунда отката ЭМИ стоит 1000. Дальше та же ступень 15%:
  // 1000, 1150, 1322, 1521, …
  private static empCooldownCost(level: number): number {
    return shopPrice(Math.round(1000 * 1.15 ** Math.max(0, level)));
  }

  // Сумма партии и прогресса: число на карточке и потолок взрыва.
  // Номер кнопки и цена считают только покупки партии.
  private blastOfferLevel(): number {
    return this.purchases.blastLevel + this.bonuses.blast;
  }

  private damageOfferLevel(): number {
    return this.purchases.damageLevel + this.bonuses.damage;
  }

  private mgDamageOfferLevel(): number {
    return this.purchases.mgDamageLevel + this.bonuses.mgDamage;
  }

  private wireDamageOfferLevel(): number {
    return this.purchases.wireDamageLevel + this.bonuses.wireDamage;
  }

  private flameDamageOfferLevel(): number {
    return this.purchases.flameDamageLevel + this.bonuses.flameDamage;
  }

  private salvoDamageOfferLevel(): number {
    return this.purchases.salvoDamageLevel + this.bonuses.salvoDamage;
  }

  private artilleryDamageOfferLevel(): number {
    return this.purchases.artilleryDamageLevel + this.bonuses.artilleryDamage;
  }

  private ionDamageOfferLevel(): number {
    return this.purchases.ionDamageLevel + this.bonuses.ionDamage;
  }

  private minesDamageOfferLevel(): number {
    return this.purchases.minesDamageLevel + this.bonuses.minesDamage;
  }

  private bomberDamageOfferLevel(): number {
    return this.purchases.bomberDamageLevel + this.bonuses.bomberDamage;
  }

  private view(): ShopView {
    const coins = this.economy.getCoins();
    return {
      coins,
      tabs: [
        this.tab('tank', t().tabs.tank, [
          this.damageCard(coins),
          this.blastCard(coins),
          this.fireRateCard(coins),
          this.flightCard(coins),
          this.knockbackCard(coins),
          this.pierceCard(coins),
        ]),
        this.tab('gun', t().tabs.gun, [
          this.gearCard('machineGun', coins),
          this.weaponDamageCard(
            this.purchases.mgDamageLevel,
            this.mgDamageNow(),
            () => this.buyMgDamage(),
            coins,
            this.purchases.machineGunOwned,
            t().card.afterInstall,
          ),
          this.mgFireRateCard(coins),
          this.mgFlightCard(coins),
        ]),
        this.tab('wire', t().tabs.wire, [
          this.gearCard('wire', coins),
          this.weaponDamageCard(
            this.purchases.wireDamageLevel,
            BarbedWire.shop.damage + this.wireDamageOfferLevel(),
            () => this.buyWireDamage(),
            coins,
            this.purchases.wireOwned,
            t().card.afterInstall,
          ),
        ]),
        this.tab('flame', t().tabs.flame, [this.gearCard('flame', coins), this.flameDamageCard(coins)]),
        // У лазера нет числа урона: он снимает ракету. Карточка одна — покупка.
        this.tab('laser', t().tabs.laser, [this.gearCard('laser', coins)]),
        this.tab('salvo', t().tabs.salvo, [
          this.gearCard('salvo', coins),
          this.weaponDamageCard(
            this.purchases.salvoDamageLevel,
            RocketSalvo.shop.damage + this.salvoDamageOfferLevel(),
            () => this.buySalvoDamage(),
            coins,
            this.purchases.salvoOwned,
            t().card.afterBuy,
          ),
        ]),
        this.tab('artillery', t().tabs.artillery, [
          this.gearCard('artillery', coins),
          this.weaponDamageCard(
            this.purchases.artilleryDamageLevel,
            ArtilleryStrikeAbilityConfig.shop.damage + this.artilleryDamageOfferLevel(),
            () => this.buyArtilleryDamage(),
            coins,
            this.purchases.artilleryOwned,
            t().card.afterBuy,
          ),
          this.artilleryCooldownCard(coins),
        ]),
        this.tab('ion', t().tabs.ion, [
          this.gearCard('ion', coins),
          this.weaponDamageCard(
            this.purchases.ionDamageLevel,
            IonCannon.shop.damage + this.ionDamageOfferLevel(),
            () => this.buyIonDamage(),
            coins,
            this.purchases.ionOwned,
            t().card.afterBuy,
          ),
          this.ionCooldownCard(coins),
          this.ionSweepCard(coins),
        ]),
        this.tab('mines', t().tabs.mines, [
          this.gearCard('mines', coins),
          this.weaponDamageCard(
            this.purchases.minesDamageLevel,
            Mines.shop.damage + this.minesDamageOfferLevel(),
            () => this.buyMinesDamage(),
            coins,
            this.purchases.minesOwned,
            t().card.afterBuy,
          ),
          this.minesCooldownCard(coins),
        ]),
        this.tab('nuclear', t().tabs.nuclear, [
          this.gearCard('nuclear', coins),
          this.nuclearCooldownCard(coins),
        ]),
        this.tab('wall', t().tabs.wall, [
          this.gearCard('wall', coins),
          this.wallDurationCard(coins),
          this.wallCooldownCard(coins),
        ]),
        this.tab('bomber', t().tabs.bomber, [
          this.gearCard('bomber', coins),
          this.weaponDamageCard(
            this.purchases.bomberDamageLevel,
            BomberStrike.shop.damage + this.bomberDamageOfferLevel(),
            () => this.buyBomberDamage(),
            coins,
            this.purchases.bomberOwned,
            t().card.afterBuy,
          ),
          this.bomberCooldownCard(coins),
        ]),
        this.tab('emp', t().tabs.emp, [
          this.gearCard('emp', coins),
          this.empCooldownCard(coins),
          this.empStunCard(coins),
        ]),
      ],
    };
  }

  private tab(id: string, label: string, cards: ShopCardView[]): ShopTabView {
    return { id, label, cards };
  }

  private mgDamageNow(): number {
    return MachineGun.shop.damage + this.mgDamageOfferLevel();
  }

  // Струя и пятно на земле стартуют с одного числа и растут вместе.
  private flameDamageCard(coins: number): ShopCardView {
    const now = FlameTank.shop.streamDamage + this.flameDamageOfferLevel();
    const card = this.weaponDamageCard(
      this.purchases.flameDamageLevel,
      now,
      () => this.buyFlameDamage(),
      coins,
      this.purchases.flameOwned,
      t().card.afterBuy,
    );
    if (this.purchases.flameOwned) {
      card.info = t().phrase.flameBoth(this.purchases.flameDamageLevel, now);
    }
    return card;
  }

  // Первая покупка закрыта, пока вещи нет на поле. Цена та же, что у урона танка.
  private weaponDamageCard(
    level: number,
    now: number,
    buy: () => void,
    coins: number,
    unlocked: boolean,
    locked: string,
  ): ShopCardView {
    const price = ShopController.upgradeCost(level);
    if (!unlocked) {
      return {
        title: t().card.damage,
        buy,
        info: locked,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    return {
      title: t().card.damage,
      buy,
      info: t().line.step(level, now, now + 1),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private buyDamageLevel(
    unlocked: boolean,
    level: number,
    put: (level: number) => void,
  ): void {
    if (this.isPaused() || !unlocked) {
      return;
    }
    const cost = ShopController.upgradeCost(level);
    if (!this.economy.spendCoins(cost)) {
      return;
    }
    put(level + 1);
    this.refresh();
  }

  private gearCard(id: GearId, coins: number): ShopCardView {
    const phrase = t().phrase;
    const card = t().card;
    switch (id) {
      case 'wire':
        return this.onceCard(
          card.install,
          () => this.buyWire(),
          coins,
          this.purchases.wireOwned,
          shopPrice(BarbedWire.shop.cost),
          phrase.ahead,
          phrase.holds,
        );
      case 'machineGun':
        return this.onceCard(
          card.install,
          () => this.buyMachineGun(),
          coins,
          this.purchases.machineGunOwned,
          shopPrice(MachineGun.shop.cost),
          phrase.queue(this.formatSeconds(MachineGun.fireDelayFor(this.purchases.mgFireRateLevel, this.bonuses.mgSpeedLevel))),
          phrase.alongAim,
        );
      case 'laser':
        return this.onceCard(
          card.buy,
          () => this.buyLaser(),
          coins,
          this.purchases.laserOwned,
          shopPrice(LaserDefense.shop.cost),
          phrase.rocketEvery(cooldownLabel(this.bonuses.laserIntervalMs)),
          phrase.downsRpg,
        );
      case 'flame':
        return this.onceCard(
          card.buy,
          () => this.buyFlame(),
          coins,
          this.purchases.flameOwned,
          shopPrice(FlameTank.shop.cost),
          phrase.stream,
          phrase.quarter,
        );
      case 'salvo':
        return this.onceCard(
          card.buy,
          () => this.buySalvo(),
          coins,
          this.purchases.salvoOwned,
          shopPrice(RocketSalvo.shop.cost),
          phrase.salvoEvery(t().rockets(this.bonuses.salvoRockets), RocketSalvo.shop.fireIntervalMs / 1000),
          phrase.salvoField,
        );
      case 'artillery':
        return this.artilleryCard(coins);
      case 'bomber':
        return this.bomberCard(coins);
      case 'ion':
        return this.ionCard(coins);
      case 'mines':
        return this.minesCard(coins);
      case 'nuclear':
        return this.nuclearCard(coins);
      case 'wall':
        return this.wallCard(coins);
      case 'emp':
        return this.empCard(coins);
    }
  }

  private blastCard(coins: number): ShopCardView {
    const level = this.purchases.blastLevel;
    const total = this.blastOfferLevel();
    const price = ShopController.upgradeCost(level);
    const radius = Tank.blastRadiusFor(total);
    const nextRadius = Tank.blastRadiusFor(total + 1);
    const maxed = total >= Tank.maxBlastLevel;
    return {
      title: t().card.blastArea,
      buy: () => this.buyBlast(),
      info: this.step(maxed, level, radius, nextRadius),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private damageCard(coins: number): ShopCardView {
    const level = this.purchases.damageLevel;
    const price = ShopController.upgradeCost(level);
    const now = Infantry.shellDamage + this.damageOfferLevel();
    return {
      title: t().card.damage,
      buy: () => this.buyDamage(),
      info: t().line.step(level, now, now + 1),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private mgFireRateCard(coins: number): ShopCardView {
    const buy = () => this.buyMgFireRate();
    const level = this.purchases.mgFireRateLevel;
    const price = ShopController.upgradeCost(level);
    if (!this.purchases.machineGunOwned) {
      return {
        title: t().card.reload002,
        buy,
        info: t().card.afterInstall,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const delay = this.formatSeconds(MachineGun.fireDelayFor(level, this.bonuses.mgSpeedLevel));
    const next = this.formatSeconds(MachineGun.fireDelayFor(level + 1, this.bonuses.mgSpeedLevel));
    const maxed = level >= MachineGun.maxFireRateLevel(this.bonuses.mgSpeedLevel);
    return {
      title: t().card.reload002,
      buy,
      info: this.step(maxed, level, delay, next),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private mgFlightCard(coins: number): ShopCardView {
    const buy = () => this.buyMgFlight();
    const level = this.purchases.mgFlightLevel;
    const price = ShopController.flightCost(level);
    if (!this.purchases.machineGunOwned) {
      return {
        title: t().card.flight01,
        buy,
        info: t().card.afterInstall,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = this.formatSeconds(MachineGun.flightMsFor(level, this.bonuses.mgFlightLevel));
    const next = this.formatSeconds(MachineGun.flightMsFor(level + 1, this.bonuses.mgFlightLevel));
    const maxed = level >= MachineGun.maxShopFlightLevel(this.bonuses.mgFlightLevel);
    return {
      title: t().card.flight01,
      buy,
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private fireRateCard(coins: number): ShopCardView {
    const level = this.purchases.fireRateLevel;
    const price = ShopController.upgradeCost(level);
    const delay = this.formatSeconds(Tank.fireDelayFor(level, this.bonuses.speedLevel));
    const next = this.formatSeconds(Tank.fireDelayFor(level + 1, this.bonuses.speedLevel));
    const maxed = level >= Tank.maxFireRateLevel(this.bonuses.speedLevel);
    return {
      title: t().card.reload002,
      buy: () => this.buyFireRate(),
      info: this.step(maxed, level, delay, next),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private flightCard(coins: number): ShopCardView {
    const level = this.purchases.flightLevel;
    const price = ShopController.flightCost(level);
    const now = this.formatSeconds(Tank.flightMsFor(level, this.bonuses.flightLevel));
    const next = this.formatSeconds(Tank.flightMsFor(level + 1, this.bonuses.flightLevel));
    const maxed = level >= Tank.maxShopFlightLevel(this.bonuses.flightLevel);
    return {
      title: t().card.flight01,
      buy: () => this.buyFlight(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private knockbackCard(coins: number): ShopCardView {
    const level = this.purchases.knockbackLevel;
    const price = ShopController.knockbackCost(level);
    const now = Tank.knockbackPxFor(level, this.bonuses.knockback);
    const next = Tank.knockbackPxFor(level + 1, this.bonuses.knockback);
    const maxed = level >= Tank.maxShopKnockbackLevel(this.bonuses.knockback);
    return {
      title: t().card.knock3,
      buy: () => this.buyKnockback(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private pierceCard(coins: number): ShopCardView {
    const level = this.purchases.pierceLevel;
    const price = ShopController.pierceCost(level);
    const now = Tank.pierceChanceFor(level, this.bonuses.pierce);
    const next = Tank.pierceChanceFor(level + 1, this.bonuses.pierce);
    const maxed = level >= Tank.maxShopPierceLevel(this.bonuses.pierce);
    return {
      title: t().card.pierce1,
      buy: () => this.buyPierce(),
      info: this.pctLine(maxed, level, now, next),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private artilleryCard(coins: number): ShopCardView {
    const offer = ArtilleryStrikeAbilityConfig.shop;
    const price = shopPrice(offer.cost);
    const reload = cooldownLabel(cooldownFor(this.purchases.artilleryCooldownLevel,
      this.bonuses.artilleryCooldownLevel,
      ArtilleryStrikeAbilityConfig));
    if (this.purchases.artilleryOwned) {
      return {
        title: t().card.buy,
        buy: () => this.buyArtillery(),
        info: t().phrase.volley(this.bonuses.artilleryShells, offer.damage + this.bonuses.artilleryDamage, reload),
        cost: '',
        open: false,
        canBuy: false,
        owned: true,
      };
    }
    return {
      title: t().card.buy,
      buy: () => this.buyArtillery(),
      info: t().phrase.volley(this.bonuses.artilleryShells, offer.damage + this.bonuses.artilleryDamage, reload),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  // Та же плоскость, что у завесы в бою: карточка показывает, сколько бомб ляжет на текущую ширину поля.
  private bomberBombCount(): number {
    const pastX = EnergyWall.outerFace(BarbedWire.bounds.face + EnergyWall.ahead);
    return BomberStrike.impacts(pastX, 0).length;
  }

  private bomberCard(coins: number): ShopCardView {
    const offer = BomberStrike.shop;
    const price = shopPrice(offer.cost);
    const reload = cooldownLabel(
      BomberStrike.cooldownFor(this.purchases.bomberCooldownLevel, this.bonuses.bomberCooldownLevel),
    );
    if (this.purchases.bomberOwned) {
      return {
        title: t().card.buy,
        buy: () => this.buyBomber(),
        info: t().phrase.reload(reload),
        cost: '',
        open: false,
        canBuy: false,
        owned: true,
      };
    }
    return {
      title: t().card.buy,
      buy: () => this.buyBomber(),
      info: t().phrase.volley(this.bomberBombCount(), offer.damage + this.bonuses.bomberDamage, reload),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private empCard(coins: number): ShopCardView {
    const price = shopPrice(EmpFlashAbilityConfig.shop.cost);
    const stun = stunLabel(
      EmpFlashAbilityConfig.stunFor(this.purchases.empStunLevel, this.bonuses.empStunLevel),
    );
    const reload = cooldownLabel(
      cooldownFor(this.purchases.empCooldownLevel, this.bonuses.empCooldownLevel, EmpFlashAbilityConfig),
    );
    if (this.purchases.empOwned) {
      return {
        title: t().card.buy,
        buy: () => this.buyEmp(),
        info: t().phrase.stun(stun),
        cost: '',
        open: false,
        canBuy: false,
        owned: true,
      };
    }
    return {
      title: t().card.buy,
      buy: () => this.buyEmp(),
      info: t().phrase.stunReload(stun, reload),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private empCooldownCard(coins: number): ShopCardView {
    const buy = () => this.buyEmpCooldown();
    const level = this.purchases.empCooldownLevel;
    const price = ShopController.empCooldownCost(level);
    if (!this.purchases.empOwned) {
      return {
        title: t().card.reload1,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = cooldownFor(level, this.bonuses.empCooldownLevel, EmpFlashAbilityConfig);
    const next = cooldownFor(level + 1, this.bonuses.empCooldownLevel, EmpFlashAbilityConfig);
    const maxed = level >= EmpFlashAbilityConfig.maxShopCooldownLevel() || next >= now;
    return {
      title: t().card.reload1,
      buy,
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private empStunCard(coins: number): ShopCardView {
    const offer = waveEmpStunOffer(this.purchases, this.bonuses.empStunLevel, coins);
    return {
      title: t().card.stun,
      buy: () => this.buyEmpStun(),
      info: offer.locked
        ? t().card.afterBuy
        : this.step(offer.maxed, offer.level, stunLabel(offer.currentMs), stunLabel(offer.nextMs)),
      cost: offer.maxed ? t().card.max : this.coin(offer.price),
      open: offer.open,
      canBuy: offer.canBuy,
      owned: false,
    };
  }

  private bomberCooldownCard(coins: number): ShopCardView {
    const buy = () => this.buyBomberCooldown();
    const level = this.purchases.bomberCooldownLevel;
    const price = ShopController.bomberCooldownCost(level);
    if (!this.purchases.bomberOwned) {
      return {
        title: t().card.reloadMin,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = BomberStrike.cooldownFor(level, this.bonuses.bomberCooldownLevel);
    const next = BomberStrike.cooldownFor(level + 1, this.bonuses.bomberCooldownLevel);
    const maxed = level >= BomberStrike.maxShopCooldownLevel || next >= now;
    return {
      title: t().card.reloadMin,
      buy,
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private artilleryCooldownCard(coins: number): ShopCardView {
    const buy = () => this.buyArtilleryCooldown();
    const level = this.purchases.artilleryCooldownLevel;
    const price = ShopController.artilleryCooldownCost(level);
    if (!this.purchases.artilleryOwned) {
      return {
        title: t().card.reload1,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = cooldownFor(level,
      this.bonuses.artilleryCooldownLevel,
      ArtilleryStrikeAbilityConfig);
    const next = cooldownFor(level + 1,
      this.bonuses.artilleryCooldownLevel,
      ArtilleryStrikeAbilityConfig);
    const maxed = level >= ArtilleryStrikeAbilityConfig.maxShopCooldownLevel() || next >= now;
    return {
      title: t().card.reload1,
      buy,
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private ionCard(coins: number): ShopCardView {
    const offer = IonCannon.shop;
    const price = shopPrice(offer.cost);
    const reload = cooldownLabel(
      IonCannon.cooldownFor(this.purchases.ionCooldownLevel, this.bonuses.ionCooldownLevel),
    );
    if (this.purchases.ionOwned) {
      return {
        title: t().card.buy,
        buy: () => this.buyIon(),
        info: t().phrase.reload(reload),
        cost: '',
        open: false,
        canBuy: false,
        owned: true,
      };
    }
    return {
      title: t().card.buy,
      buy: () => this.buyIon(),
      info: t().phrase.damageReload(offer.damage + this.bonuses.ionDamage, reload),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private ionCooldownCard(coins: number): ShopCardView {
    const buy = () => this.buyIonCooldown();
    const level = this.purchases.ionCooldownLevel;
    const price = ShopController.ionCooldownCost(level);
    if (!this.purchases.ionOwned) {
      return {
        title: t().card.reload1,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = IonCannon.cooldownFor(level, this.bonuses.ionCooldownLevel);
    const next = IonCannon.cooldownFor(level + 1, this.bonuses.ionCooldownLevel);
    const maxed = level >= IonCannon.maxShopCooldownLevel || next >= now;
    return {
      title: t().card.reload1,
      buy,
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private ionSweepCard(coins: number): ShopCardView {
    const buy = () => this.buyIonSweep();
    const level = this.purchases.ionSweepLevel;
    const price = ShopController.ionSweepCost(level);
    if (!this.purchases.ionOwned) {
      return {
        title: t().card.sweep01,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = IonCannon.sweepFor(level, this.bonuses.ionSweepLevel);
    const next = IonCannon.sweepFor(level + 1, this.bonuses.ionSweepLevel);
    const maxed = level >= IonCannon.maxShopSweepLevel || next >= now;
    return {
      title: t().card.sweep01,
      buy,
      info: this.step(maxed, level, this.formatSeconds(now), this.formatSeconds(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private minesCard(coins: number): ShopCardView {
    const offer = Mines.shop;
    const price = shopPrice(offer.cost);
    const reload = cooldownLabel(
      Mines.cooldownFor(this.purchases.minesCooldownLevel, this.bonuses.minesCooldownLevel),
    );
    if (this.purchases.minesOwned) {
      return {
        title: t().card.buy,
        buy: () => this.buyMines(),
        info: t().phrase.reload(reload),
        cost: '',
        open: false,
        canBuy: false,
        owned: true,
      };
    }
    return {
      title: t().card.buy,
      buy: () => this.buyMines(),
      info: t().phrase.volley(this.bonuses.mineCount, offer.damage + this.bonuses.minesDamage, reload),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private minesCooldownCard(coins: number): ShopCardView {
    const buy = () => this.buyMinesCooldown();
    const level = this.purchases.minesCooldownLevel;
    const price = ShopController.minesCooldownCost(level);
    if (!this.purchases.minesOwned) {
      return {
        title: t().card.reload1,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = Mines.cooldownFor(level, this.bonuses.minesCooldownLevel);
    const next = Mines.cooldownFor(level + 1, this.bonuses.minesCooldownLevel);
    const maxed = level >= Mines.maxShopCooldownLevel || next >= now;
    return {
      title: t().card.reload1,
      buy,
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private nuclearCard(coins: number): ShopCardView {
    const offer = NuclearStrike.shop;
    const price = shopPrice(offer.cost);
    const reload = cooldownLabel(
      NuclearStrike.cooldownFor(this.purchases.nuclearCooldownLevel, this.bonuses.nuclearCooldownLevel),
    );
    if (this.purchases.nuclearOwned) {
      return {
        title: t().card.buy,
        buy: () => this.buyNuclear(),
        info: t().phrase.reload(reload),
        cost: '',
        open: false,
        canBuy: false,
        owned: true,
      };
    }
    return {
      title: t().card.buy,
      buy: () => this.buyNuclear(),
      info: t().phrase.screen(reload),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private nuclearCooldownCard(coins: number): ShopCardView {
    const buy = () => this.buyNuclearCooldown();
    const level = this.purchases.nuclearCooldownLevel;
    const price = ShopController.nuclearCooldownCost(level);
    if (!this.purchases.nuclearOwned) {
      return {
        title: t().card.reload1,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = NuclearStrike.cooldownFor(level, this.bonuses.nuclearCooldownLevel);
    const next = NuclearStrike.cooldownFor(level + 1, this.bonuses.nuclearCooldownLevel);
    const maxed = level >= NuclearStrike.maxShopCooldownLevel(this.bonuses.nuclearCooldownLevel) || next >= now;
    return {
      title: t().card.reload1,
      buy,
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private wallCard(coins: number): ShopCardView {
    const price = shopPrice(EnergyWall.shop.cost);
    const reload = cooldownLabel(
      EnergyWall.cooldownFor(this.purchases.wallCooldownLevel, this.bonuses.wallCooldownLevel),
    );
    const hold = EnergyWall.durationLabel(
      EnergyWall.durationFor(this.purchases.wallDurationLevel, this.bonuses.wallDurationLevel),
    );
    if (this.purchases.wallOwned) {
      return {
        title: t().card.buy,
        buy: () => this.buyWall(),
        info: t().phrase.reload(reload),
        cost: '',
        open: false,
        canBuy: false,
        owned: true,
      };
    }
    return {
      title: t().card.buy,
      buy: () => this.buyWall(),
      info: t().phrase.allDamage(hold, reload),
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  private wallDurationCard(coins: number): ShopCardView {
    const buy = () => this.buyWallDuration();
    const level = this.purchases.wallDurationLevel;
    const price = ShopController.wallDurationCost(level);
    if (!this.purchases.wallOwned) {
      return {
        title: t().card.duration,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = EnergyWall.durationFor(level, this.bonuses.wallDurationLevel);
    const next = EnergyWall.durationFor(level + 1, this.bonuses.wallDurationLevel);
    const maxed = level >= EnergyWall.maxShopDurationLevel || next <= now;
    return {
      title: t().card.duration,
      buy,
      info: this.step(
        maxed,
        level,
        EnergyWall.durationLabel(now),
        EnergyWall.durationLabel(next),
      ),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private wallCooldownCard(coins: number): ShopCardView {
    const buy = () => this.buyWallCooldown();
    const level = this.purchases.wallCooldownLevel;
    const price = ShopController.wallCooldownCost(level);
    if (!this.purchases.wallOwned) {
      return {
        title: t().card.reload01,
        buy,
        info: t().card.afterBuy,
        cost: this.coin(price),
        open: false,
        canBuy: false,
        owned: false,
      };
    }
    const now = EnergyWall.cooldownFor(level, this.bonuses.wallCooldownLevel);
    const next = EnergyWall.cooldownFor(level + 1, this.bonuses.wallCooldownLevel);
    const maxed = level >= EnergyWall.maxShopCooldownLevel || next >= now;
    return {
      title: t().card.reload01,
      buy,
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.max : this.coin(price),
      open: !maxed,
      canBuy: !maxed && coins >= price,
      owned: false,
    };
  }

  private onceCard(
    title: string,
    buy: () => void,
    coins: number,
    owned: boolean,
    price: number,
    ownedInfo: string,
    offerInfo: string,
  ): ShopCardView {
    if (owned) {
      return { title, buy, info: ownedInfo, cost: '', open: false, canBuy: false, owned: true };
    }
    return {
      title,
      buy,
      info: offerInfo,
      cost: this.coin(price),
      open: true,
      canBuy: coins >= price,
      owned: false,
    };
  }

  // Метка монеты. Окно рисует вместо неё белый знак.
  private coin(price: number): string {
    return `${coinCostPrefix}${price}`;
  }

  private formatSeconds(ms: number): string {
    return (ms / 1000).toFixed(2);
  }
}
