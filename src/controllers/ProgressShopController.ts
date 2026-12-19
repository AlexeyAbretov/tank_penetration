// Покупки после проигрыша. Score копится между партиями, уровни не сбрасываются.

import type Phaser from 'phaser';
import type { AbilityConfig } from '@/abilities/Ability.definitions';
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
import { TankBaseHp } from '@/entities/Tank/TankBaseHp';
import { GAME } from '@/gameConfig';
import { t } from '@/locale';
import { shopPrice } from '@/shopPrice';
import { progressEmpStunOffer } from '@/shops/empStunOffer';
import type { WavePurchases } from '@/shops/WavePurchases';
import { stunLabel } from '@/ui/shops/stunLabel';
import {
  ProgressShopPanel,
  scoreCostPrefix,
  type ProgressCardView,
  type ProgressShopDelegate,
  type ProgressShopView,
  type ProgressTabView,
} from '@/ui/shops/ProgressShopPanel';
import { ProgressSave, type SavedProgress } from '@/saves/ProgressSave';

const SCORE_MAX = 100_000_000;

type Stat =
  | 'coins'
  | 'points'
  | 'damage'
  | 'blast'
  | 'knockback'
  | 'pierce'
  | 'absorb'
  | 'hp'
  | 'speed'
  | 'flight'
  | 'bullets'
  | 'mgDamage'
  | 'mgSpeed'
  | 'mgFlight'
  | 'laserShots'
  | 'laserCooldown'
  | 'salvoRockets'
  | 'artilleryShells'
  | 'minesCount'
  | 'salvoDamage'
  | 'artilleryDamage'
  | 'ionDamage'
  | 'minesDamage'
  | 'wireDamage'
  | 'flameDamage'
  | 'artilleryCooldown'
  | 'ionCooldown'
  | 'ionSweep'
  | 'ionWidth'
  | 'minesCooldown'
  | 'nuclearCooldown'
  | 'wallDuration'
  | 'wallCooldown'
  | 'bomberDamage'
  | 'bomberCooldown'
  | 'empCooldown';

// Карточки после поражения учитывают уровни прошедшей партии. Постройки вместе с ними не сохраняем.
function defeatLevels(purchases: Readonly<WavePurchases>) {
  return {
    ionCooldownLevel: purchases.ionCooldownLevel,
    ionSweepLevel: purchases.ionSweepLevel,
    wallCooldownLevel: purchases.wallCooldownLevel,
    wallDurationLevel: purchases.wallDurationLevel,
    nuclearCooldownLevel: purchases.nuclearCooldownLevel,
    minesCooldownLevel: purchases.minesCooldownLevel,
    bomberCooldownLevel: purchases.bomberCooldownLevel,
  };
}

export class ProgressShopController {
  private wave!: ReturnType<typeof defeatLevels>;
  // Панель и интерфейс живут только пока жива сцена. restart() их уничтожает, bind() собирает заново.
  private panel!: ProgressShopPanel;
  private scene?: Phaser.Scene & { paintAutoFire: () => void };
  private readonly progress: SavedProgress;
  // Пауза сцены. Покупки очков ждут продолжения. «В бой» паузу не спрашивает.
  private paused = false;
  private onContinue: () => void = () => {};
  private onNewGame: () => void = () => {};

  // Контроллер переживает restart() и держит ссылку на прогресс той же кампании, что и меню.
  constructor(
    private readonly progressSave: ProgressSave,
    private readonly Panel: new (
      scene: Phaser.Scene,
      shop: ProgressShopDelegate,
      screen: { width: number; height: number },
    ) => ProgressShopPanel = ProgressShopPanel,
  ) {
    this.progress = this.progressSave.load();
  }

  // До create() нет scene.add. Сюда сцена приходит уже запущенной и отдаёт свежий интерфейс.
  // «В бой» продолжает ту же сложность. «Новая игра» сначала спрашивает её у сцены.
  bind(
    scene: Phaser.Scene & { paintAutoFire: () => void },
    onContinue: () => void,
    onNewGame: () => void,
  ): void {
    this.onContinue = onContinue;
    this.onNewGame = onNewGame;
    this.paused = false;
    this.scene = scene;
    this.panel = new this.Panel(scene, this, GAME);
  }

  layout(): void {
    this.panel.layout();
  }

  autoFireOwned(): boolean {
    return this.progress.autoFire;
  }

  // Куплено и не выключено иконкой справа.
  autoFireEnabled(): boolean {
    return this.progress.autoFire && this.progress.autoFireOn;
  }

  toggleAutoFire(): void {
    if (this.paused || !this.progress.autoFire) {
      return;
    }
    this.progress.autoFireOn = !this.progress.autoFireOn;
    this.progressSave.save(this.progress);
  }

  autoAimOwned(): boolean {
    return this.progress.autoAim;
  }

  // Куплено и не выключено кнопкой над лентой.
  autoAimEnabled(): boolean {
    return this.progress.autoAim && this.progress.autoAimOn;
  }

  toggleAutoAim(): void {
    if (this.paused || !this.progress.autoAim) {
      return;
    }
    this.progress.autoAimOn = !this.progress.autoAimOn;
    this.progressSave.save(this.progress);
  }

  autoShopOwned(): boolean {
    return this.progress.autoShop;
  }

  // Куплено и не выключено иконкой справа. Магазин волны тогда тратит монеты сам.
  autoShopEnabled(): boolean {
    return this.progress.autoShop && this.progress.autoShopOn;
  }

  toggleAutoShop(): void {
    if (this.paused || !this.progress.autoShop) {
      return;
    }
    this.progress.autoShopOn = !this.progress.autoShopOn;
    this.progressSave.save(this.progress);
  }

  autoArtilleryOwned(): boolean {
    return this.progress.autoArtillery;
  }

  // Куплено и включено выключателем на иконке удара.
  autoArtilleryEnabled(): boolean {
    return this.progress.autoArtillery && this.progress.autoArtilleryOn;
  }

  toggleAutoArtillery(): void {
    if (this.paused || !this.progress.autoArtillery) {
      return;
    }
    this.progress.autoArtilleryOn = !this.progress.autoArtilleryOn;
    this.progressSave.save(this.progress);
  }

  autoMinesOwned(): boolean {
    return this.progress.autoMines;
  }

  // Куплено и включено выключателем на иконке мин.
  autoMinesEnabled(): boolean {
    return this.progress.autoMines && this.progress.autoMinesOn;
  }

  toggleAutoMines(): void {
    if (this.paused || !this.progress.autoMines) {
      return;
    }
    this.progress.autoMinesOn = !this.progress.autoMinesOn;
    this.progressSave.save(this.progress);
  }

  autoIonOwned(): boolean {
    return this.progress.autoIon;
  }

  // Куплено и включено выключателем на иконке луча.
  autoIonEnabled(): boolean {
    return this.progress.autoIon && this.progress.autoIonOn;
  }

  toggleAutoIon(): void {
    if (this.paused || !this.progress.autoIon) {
      return;
    }
    this.progress.autoIonOn = !this.progress.autoIonOn;
    this.progressSave.save(this.progress);
  }

  autoBomberOwned(): boolean {
    return this.progress.autoBomber;
  }

  // Куплено и включено выключателем на иконке бомбардировщика.
  autoBomberEnabled(): boolean {
    return this.progress.autoBomber && this.progress.autoBomberOn;
  }

  toggleAutoBomber(): void {
    if (this.paused || !this.progress.autoBomber) {
      return;
    }
    this.progress.autoBomberOn = !this.progress.autoBomberOn;
    this.progressSave.save(this.progress);
  }

  autoWallOwned(): boolean {
    return this.progress.autoWall;
  }

  // Куплено и включено выключателем на иконке стены.
  autoWallEnabled(): boolean {
    return this.progress.autoWall && this.progress.autoWallOn;
  }

  toggleAutoWall(): void {
    if (this.paused || !this.progress.autoWall) {
      return;
    }
    this.progress.autoWallOn = !this.progress.autoWallOn;
    this.progressSave.save(this.progress);
  }

  isAwaitingShop(): boolean {
    return this.progress.awaitingShop;
  }

  bank(runScore: number): void {
    if (this.progress.awaitingShop) {
      return;
    }
    const gained = Math.max(0, Math.round(runScore));
    this.progress.score = Math.min(SCORE_MAX, this.progress.score + gained);
    this.progress.awaitingShop = true;
    this.progressSave.save(this.progress);
  }

  // Витрина читает число заново: иначе кнопки остаются по старому числу.
  protected addScore(amount: number): void {
    const gained = Math.max(0, Math.round(amount));
    this.progress.score = Math.min(SCORE_MAX, this.progress.score + gained);
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  // До bind() панели ещё нет: досыпка тогда не к чему привязана.
  protected isShown(): boolean {
    return this.panel?.container.visible ?? false;
  }

  // Заголовок окна и, если витрина открыта, карточки на новом языке.
  applyLanguage(): void {
    this.panel.applyLanguage();
    if (this.isShown()) {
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

  private timesLine(maxed: boolean, level: number, now: string, next: string): string {
    const line = t().line;
    return maxed ? line.times(level, now) : line.timesStep(level, now, next);
  }

  open(purchases: Readonly<WavePurchases>): void {
    this.wave = defeatLevels(purchases);
    this.panel.show(this.view());
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.panel.setPaused(paused);
  }

  closeAndRestart(): void {
    this.progress.awaitingShop = false;
    this.progressSave.save(this.progress);
    this.panel.hide();
    this.onContinue();
  }

  // До выбора сложности игрок ещё может вернуться к магазину.
  requestNewGame(): void {
    this.onNewGame();
  }

  private buyCoins(): void {
    this.buy('coins');
  }

  private buyPoints(): void {
    this.buy('points');
  }

  private buyDamage(): void {
    this.buy('damage');
  }

  private buyBlast(): void {
    this.buy('blast');
  }

  private buyKnockback(): void {
    this.buy('knockback');
  }

  private buyPierce(): void {
    this.buy('pierce');
  }

  private buyAbsorb(): void {
    this.buy('absorb');
  }

  private buyHp(): void {
    this.buy('hp');
  }

  private buySpeed(): void {
    this.buy('speed');
  }

  private buyFlight(): void {
    this.buy('flight');
  }

  private buyBullets(): void {
    this.buy('bullets');
  }

  private buyMgDamage(): void {
    this.buy('mgDamage');
  }

  private buyMgSpeed(): void {
    this.buy('mgSpeed');
  }

  private buyMgFlight(): void {
    this.buy('mgFlight');
  }

  private buyLaserShots(): void {
    this.buy('laserShots');
  }

  private buyLaserCooldown(): void {
    this.buy('laserCooldown');
  }

  private buySalvoRockets(): void {
    this.buy('salvoRockets');
  }

  private buyArtilleryShells(): void {
    this.buy('artilleryShells');
  }

  private buyMinesCount(): void {
    this.buy('minesCount');
  }

  private buySalvoDamage(): void {
    this.buy('salvoDamage');
  }

  private buyArtilleryDamage(): void {
    this.buy('artilleryDamage');
  }

  private buyBomberDamage(): void {
    this.buy('bomberDamage');
  }

  private buyBomberCooldown(): void {
    this.buy('bomberCooldown');
  }

  private buyIonDamage(): void {
    this.buy('ionDamage');
  }

  private buyMinesDamage(): void {
    this.buy('minesDamage');
  }

  private buyWireDamage(): void {
    this.buy('wireDamage');
  }

  private buyFlameDamage(): void {
    this.buy('flameDamage');
  }

  private buyArtilleryCooldown(): void {
    this.buy('artilleryCooldown');
  }

  private buyEmpCooldown(): void {
    this.buy('empCooldown');
  }

  private buyEmpStun(): void {
    if (this.isPaused()) {
      return;
    }
    const offer = progressEmpStunOffer(this.progress);
    if (!offer.canBuy) {
      return;
    }
    this.progress.score -= offer.price;
    this.progress.empStun = offer.level + 1;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyIonCooldown(): void {
    this.buy('ionCooldown');
  }

  private buyIonSweep(): void {
    this.buy('ionSweep');
  }

  private buyIonWidth(): void {
    this.buy('ionWidth');
  }

  private buyMinesCooldown(): void {
    this.buy('minesCooldown');
  }

  private buyNuclearCooldown(): void {
    this.buy('nuclearCooldown');
  }

  private buyWallDuration(): void {
    this.buy('wallDuration');
  }

  private buyWallCooldown(): void {
    this.buy('wallCooldown');
  }

  private buyAutoFire(): void {
    if (this.isPaused() || this.progress.autoFire) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoFireCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoFire = true;
    this.progress.autoFireOn = true;
    this.progressSave.save(this.progress);
    this.scene?.paintAutoFire();
    this.panel.refresh(this.view());
  }

  private buyAutoAim(): void {
    if (this.isPaused() || this.progress.autoAim) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoAimCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoAim = true;
    this.progress.autoAimOn = true;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyAutoShop(): void {
    if (this.isPaused() || this.progress.autoShop) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoShopCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoShop = true;
    this.progress.autoShopOn = true;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyAutoArtillery(): void {
    if (this.isPaused() || this.progress.autoArtillery) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoArtilleryCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoArtillery = true;
    this.progress.autoArtilleryOn = true;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyAutoMines(): void {
    if (this.isPaused() || this.progress.autoMines) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoMinesCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoMines = true;
    this.progress.autoMinesOn = true;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyAutoIon(): void {
    if (this.isPaused() || this.progress.autoIon) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoIonCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoIon = true;
    this.progress.autoIonOn = true;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyAutoBomber(): void {
    if (this.isPaused() || this.progress.autoBomber) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoBomberCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoBomber = true;
    this.progress.autoBomberOn = true;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyAutoWall(): void {
    if (this.isPaused() || this.progress.autoWall) {
      return;
    }
    const cost = shopPrice(ProgressSave.autoWallCost());
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress.autoWall = true;
    this.progress.autoWallOn = true;
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  progressCooldownShortens(progressLevel: number, shopCooldownLevel: number, config: AbilityConfig): boolean {
    return cooldownFor(
      shopCooldownLevel,
      progressLevel + 1,
      config) < cooldownFor(
        shopCooldownLevel,
        progressLevel,
        config);
  }

  private buy(stat: Stat): void {
    if (this.isPaused()) {
      return;
    }
    const level = this.progress[stat];
    if (stat === 'blast' && level >= Tank.maxProgressBlastLevel) {
      return;
    }
    if (stat === 'knockback' && level >= Tank.maxProgressKnockbackLevel) {
      return;
    }
    if (stat === 'pierce' && level >= Tank.maxProgressPierceLevel) {
      return;
    }
    if (stat === 'absorb' && level >= Tank.maxAbsorbChance) {
      return;
    }
    if (stat === 'hp' && level >= TankBaseHp.maxLevel) {
      return;
    }
    if (stat === 'speed' && level >= Tank.maxProgressSpeedLevel) {
      return;
    }
    if (stat === 'flight' && level >= Tank.maxProgressFlightLevel) {
      return;
    }
    if (stat === 'bullets' && level >= MachineGun.maxBulletLevel) {
      return;
    }
    if (stat === 'mgSpeed' && level >= MachineGun.maxProgressSpeedLevel) {
      return;
    }
    if (stat === 'mgFlight' && level >= MachineGun.maxProgressFlightLevel) {
      return;
    }
    if (stat === 'laserShots' && level >= LaserDefense.maxShotLevel) {
      return;
    }
    if (stat === 'laserCooldown' && !LaserDefense.progressCooldownShortens(level)) {
      return;
    }
    if (stat === 'salvoRockets' && level >= RocketSalvo.maxRocketLevel) {
      return;
    }
    if (stat === 'artilleryShells' && level >= ArtilleryStrikeAbilityConfig.maxShellLevel()) {
      return;
    }
    if (stat === 'minesCount' && level >= Mines.maxMineLevel) {
      return;
    }
    if (stat === 'artilleryCooldown' && !this.progressCooldownShortens(level, 0, ArtilleryStrikeAbilityConfig)) {
      return;
    }
    if (stat === 'ionCooldown' && !IonCannon.progressCooldownShortens(level, this.wave.ionCooldownLevel)) {
      return;
    }
    if (stat === 'ionSweep' && !IonCannon.progressSweepShortens(level, this.wave.ionSweepLevel)) {
      return;
    }
    if (stat === 'ionWidth' && !IonCannon.progressWidthGrows(level)) {
      return;
    }
    if (stat === 'minesCooldown' && !Mines.progressCooldownShortens(level, this.wave.minesCooldownLevel)) {
      return;
    }
    if (stat === 'nuclearCooldown' && !NuclearStrike.progressCooldownShortens(level, this.wave.nuclearCooldownLevel)) {
      return;
    }
    if (stat === 'wallDuration' && !EnergyWall.progressDurationLengthens(level, this.wave.wallDurationLevel)) {
      return;
    }
    if (stat === 'wallCooldown' && !EnergyWall.progressCooldownShortens(level, this.wave.wallCooldownLevel)) {
      return;
    }
    if (stat === 'bomberCooldown' && !BomberStrike.progressCooldownShortens(level, this.wave.bomberCooldownLevel)) {
      return;
    }
    if (stat === 'empCooldown' && !this.progressCooldownShortens(level, 0, EmpFlashAbilityConfig)) {
      return;
    }
    const cost = this.costFor(stat, level);
    if (this.progress.score < cost) {
      return;
    }
    this.progress.score -= cost;
    this.progress[stat] += 1;
    if (stat === 'hp') {
      this.progressSave.applyHp(this.progress.hp);
    }
    this.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private view(): ProgressShopView {
    const score = this.progress.score;
    return {
      score,
      tabs: [
        this.tab('tank', t().tabs.tank, [
          this.damageCard(score),
          this.blastCard(score),
          this.speedCard(score),
          this.flightCard(score),
          this.knockbackCard(score),
          this.pierceCard(score),
          this.absorbCard(score),
          this.hpCard(score),
          this.autoFireCard(score),
          this.autoAimCard(score),
        ]),
        this.tab('gun', t().tabs.gun, [
          this.bulletsCard(score),
          this.mgDamageCard(score),
          this.mgSpeedCard(score),
          this.mgFlightCard(score),
        ]),
        this.tab('wire', t().tabs.wire, [this.wireDamageCard(score)]),
        this.tab('flame', t().tabs.flame, [this.flameDamageCard(score)]),
        this.tab('laser', t().tabs.laser, [this.laserCard(score), this.laserCooldownCard(score)]),
        this.tab('salvo', t().tabs.salvo, [this.salvoRocketsCard(score), this.salvoDamageCard(score)]),
        this.tab('artillery', t().tabs.artillery, [
          this.artilleryShellsCard(score),
          this.artilleryDamageCard(score),
          this.artilleryCooldownCard(score),
          this.autoArtilleryCard(score),
        ]),
        this.tab('ion', t().tabs.ion, [
          this.ionDamageCard(score),
          this.ionCooldownCard(score),
          this.ionSweepCard(score),
          this.ionWidthCard(score),
          this.autoIonCard(score),
        ]),
        this.tab('mines', t().tabs.mines, [
          this.minesCountCard(score),
          this.minesDamageCard(score),
          this.minesCooldownCard(score),
          this.autoMinesCard(score),
        ]),
        this.tab('nuclear', t().tabs.nuclear, [this.nuclearCooldownCard(score)]),
        this.tab('wall', t().tabs.wall, [
          this.wallDurationCard(score),
          this.wallCooldownCard(score),
          this.autoWallCard(score),
        ]),
        this.tab('bomber', t().tabs.bomber, [
          this.bomberDamageCard(score),
          this.bomberCooldownCard(score),
          this.autoBomberCard(score),
        ]),
        this.tab('emp', t().tabs.emp, [this.empCooldownCard(score), this.empStunCard()]),
        this.tab('resources', t().tabs.resources, [
          this.coinsCard(score),
          this.pointsCard(score),
          this.autoShopCard(score),
        ]),
      ],
    };
  }

  private tab(id: string, label: string, cards: ProgressCardView[]): ProgressTabView {
    return { id, label, cards };
  }

  private autoFireCard(score: number): ProgressCardView {
    const owned = this.progress.autoFire;
    const price = shopPrice(ProgressSave.autoFireCost());
    return {
      title: t().auto.fire,
      buy: () => this.buyAutoFire(),
      info: t().auto.fireInfo,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private autoAimCard(score: number): ProgressCardView {
    const owned = this.progress.autoAim;
    const price = shopPrice(ProgressSave.autoAimCost());
    return {
      title: t().auto.aim,
      buy: () => this.buyAutoAim(),
      info: owned ? t().auto.aimHeld : t().auto.aimOffer,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private autoShopCard(score: number): ProgressCardView {
    const owned = this.progress.autoShop;
    const price = shopPrice(ProgressSave.autoShopCost());
    return {
      title: t().auto.shop,
      buy: () => this.buyAutoShop(),
      info: owned ? t().auto.shopHeld : t().auto.shopOffer,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private autoArtilleryCard(score: number): ProgressCardView {
    const owned = this.progress.autoArtillery;
    const price = shopPrice(ProgressSave.autoArtilleryCost());
    return {
      title: t().auto.use,
      buy: () => this.buyAutoArtillery(),
      info: t().auto.strike,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private autoIonCard(score: number): ProgressCardView {
    const owned = this.progress.autoIon;
    const price = shopPrice(ProgressSave.autoIonCost());
    return {
      title: t().auto.use,
      buy: () => this.buyAutoIon(),
      info: t().auto.beam,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private autoBomberCard(score: number): ProgressCardView {
    const owned = this.progress.autoBomber;
    const price = shopPrice(ProgressSave.autoBomberCost());
    return {
      title: t().auto.use,
      buy: () => this.buyAutoBomber(),
      info: t().auto.flyover,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private autoWallCard(score: number): ProgressCardView {
    const owned = this.progress.autoWall;
    const price = shopPrice(ProgressSave.autoWallCost());
    return {
      title: t().auto.use,
      buy: () => this.buyAutoWall(),
      info: t().auto.wall,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private autoMinesCard(score: number): ProgressCardView {
    const owned = this.progress.autoMines;
    const price = shopPrice(ProgressSave.autoMinesCost());
    return {
      title: t().auto.use,
      buy: () => this.buyAutoMines(),
      info: t().auto.mines,
      cost: this.coin(price),
      open: !owned,
      owned,
      canBuy: !owned && score >= price,
    };
  }

  private coinsCard(score: number): ProgressCardView {
    const level = this.progress.coins;
    const price = this.price(level);
    return {
      title: t().card.coin,
      buy: () => this.buyCoins(),
      info: t().line.plus(level),
      cost: this.coin(price),
      open: true,
      canBuy: score >= price,
    };
  }

  private pointsCard(score: number): ProgressCardView {
    const level = this.progress.points;
    const price = this.price(level);
    return {
      title: t().card.point,
      buy: () => this.buyPoints(),
      info: t().line.plus(level),
      cost: this.coin(price),
      open: true,
      canBuy: score >= price,
    };
  }

  private damageCard(score: number): ProgressCardView {
    const level = this.progress.damage;
    const price = this.price(level);
    const now = Infantry.shellDamage + level;
    return {
      title: t().card.damage,
      buy: () => this.buyDamage(),
      info: t().line.step(level, now, now + 1),
      cost: this.coin(price),
      open: true,
      canBuy: score >= price,
    };
  }

  private blastCard(score: number): ProgressCardView {
    const level = this.progress.blast;
    const price = this.price(level);
    const now = Tank.blastRadiusFor(level);
    const next = Tank.blastRadiusFor(level + 1);
    const maxed = level >= Tank.maxProgressBlastLevel;
    return {
      title: t().card.blast,
      buy: () => this.buyBlast(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private speedCard(score: number): ProgressCardView {
    const level = this.progress.speed;
    const price = this.price(level);
    const now = Tank.fireDelayFor(0, level);
    const next = Tank.fireDelayFor(0, level + 1);
    const maxed = level >= Tank.maxProgressSpeedLevel || next >= now;
    const delay = this.formatSeconds(now);
    const ahead = this.formatSeconds(next);
    return {
      title: t().card.reload001,
      buy: () => this.buySpeed(),
      info: this.step(maxed, level, delay, ahead),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private flightCard(score: number): ProgressCardView {
    const level = this.progress.flight;
    const price = this.price(level);
    const now = Tank.flightMsFor(0, level);
    const next = Tank.flightMsFor(0, level + 1);
    const maxed = level >= Tank.maxProgressFlightLevel || next >= now;
    const flight = this.formatSeconds(now);
    const ahead = this.formatSeconds(next);
    return {
      title: t().card.flight01,
      buy: () => this.buyFlight(),
      info: this.step(maxed, level, flight, ahead),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private knockbackCard(score: number): ProgressCardView {
    const level = this.progress.knockback;
    const price = this.knockbackPrice(level);
    const now = Tank.knockbackPxFor(0, level);
    const next = Tank.knockbackPxFor(0, level + 1);
    const maxed = level >= Tank.maxProgressKnockbackLevel;
    return {
      title: t().card.knock1,
      buy: () => this.buyKnockback(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private pierceCard(score: number): ProgressCardView {
    const level = this.progress.pierce;
    const price = this.piercePrice(level);
    const now = Tank.pierceChanceFor(0, level);
    const next = Tank.pierceChanceFor(0, level + 1);
    const maxed = level >= Tank.maxProgressPierceLevel;
    return {
      title: t().card.pierce1,
      buy: () => this.buyPierce(),
      info: this.pctLine(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private absorbCard(score: number): ProgressCardView {
    const level = this.progress.absorb;
    const price = this.absorbPrice(level);
    const now = Tank.absorbChanceFor(level);
    const next = Tank.absorbChanceFor(level + 1);
    const maxed = level >= Tank.maxAbsorbChance;
    return {
      title: t().card.absorb,
      buy: () => this.buyAbsorb(),
      info: this.pctLine(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private hpCard(score: number): ProgressCardView {
    const level = this.progress.hp;
    const price = this.hpPrice(level);
    const now = TankBaseHp.hpForLevel(level);
    const next = TankBaseHp.hpForLevel(level + 1);
    const maxed = level >= TankBaseHp.maxLevel;
    return {
      title: t().card.hp,
      buy: () => this.buyHp(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private bulletsCard(score: number): ProgressCardView {
    const level = this.progress.bullets;
    const price = this.bulletPrice(level);
    const now = MachineGun.bulletCount(level);
    const next = MachineGun.bulletCount(level + 1);
    const maxed = level >= MachineGun.maxBulletLevel;
    return {
      title: t().card.bullet,
      buy: () => this.buyBullets(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private mgSpeedCard(score: number): ProgressCardView {
    const level = this.progress.mgSpeed;
    const price = this.price(level);
    const now = MachineGun.fireDelayFor(0, level);
    const next = MachineGun.fireDelayFor(0, level + 1);
    const maxed = level >= MachineGun.maxProgressSpeedLevel || next >= now;
    const delay = this.formatSeconds(now);
    const ahead = this.formatSeconds(next);
    return {
      title: t().card.reload001,
      buy: () => this.buyMgSpeed(),
      info: this.step(maxed, level, delay, ahead),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private mgFlightCard(score: number): ProgressCardView {
    const level = this.progress.mgFlight;
    const price = this.price(level);
    const now = MachineGun.flightMsFor(0, level);
    const next = MachineGun.flightMsFor(0, level + 1);
    const maxed = level >= MachineGun.maxProgressFlightLevel || next >= now;
    const flight = this.formatSeconds(now);
    const ahead = this.formatSeconds(next);
    return {
      title: t().card.flight01,
      buy: () => this.buyMgFlight(),
      info: this.step(maxed, level, flight, ahead),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private laserCard(score: number): ProgressCardView {
    const level = this.progress.laserShots;
    const price = this.price(level);
    const now = LaserDefense.shotCount(level);
    const next = LaserDefense.shotCount(level + 1);
    const maxed = level >= LaserDefense.maxShotLevel;
    return {
      title: t().card.beam,
      buy: () => this.buyLaserShots(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private laserCooldownCard(score: number): ProgressCardView {
    const level = this.progress.laserCooldown;
    const price = this.laserCooldownPrice(level);
    const now = LaserDefense.fireIntervalFor(level);
    const next = LaserDefense.fireIntervalFor(level + 1);
    const maxed = !LaserDefense.progressCooldownShortens(level);
    return {
      title: t().card.reload1,
      buy: () => this.buyLaserCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private salvoRocketsCard(score: number): ProgressCardView {
    const level = this.progress.salvoRockets;
    const price = this.countPrice(level);
    const now = RocketSalvo.rocketCount(level);
    const next = RocketSalvo.rocketCount(level + 1);
    const maxed = level >= RocketSalvo.maxRocketLevel;
    return {
      title: t().card.rocket,
      buy: () => this.buySalvoRockets(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private salvoDamageCard(score: number): ProgressCardView {
    return this.damageCardFor(
      this.progress.salvoDamage,
      RocketSalvo.shop.damage,
      score,
      () => this.buySalvoDamage(),
    );
  }

  private bomberDamageCard(score: number): ProgressCardView {
    return this.damageCardFor(
      this.progress.bomberDamage,
      BomberStrike.shop.damage,
      score,
      () => this.buyBomberDamage(),
    );
  }

  private bomberCooldownCard(score: number): ProgressCardView {
    const level = this.progress.bomberCooldown;
    const price = this.bomberCooldownPrice(level);
    const now = BomberStrike.cooldownFor(this.wave.bomberCooldownLevel, level);
    const next = BomberStrike.cooldownFor(this.wave.bomberCooldownLevel, level + 1);
    const maxed = !BomberStrike.progressCooldownShortens(level, this.wave.bomberCooldownLevel);
    return {
      title: t().card.reloadMin,
      buy: () => this.buyBomberCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private artilleryDamageCard(score: number): ProgressCardView {
    return this.damageCardFor(
      this.progress.artilleryDamage,
      ArtilleryStrikeAbilityConfig.shop.damage,
      score,
      () => this.buyArtilleryDamage(),
    );
  }

  private ionDamageCard(score: number): ProgressCardView {
    return this.damageCardFor(
      this.progress.ionDamage,
      IonCannon.shop.damage,
      score,
      () => this.buyIonDamage(),
    );
  }

  private minesDamageCard(score: number): ProgressCardView {
    return this.damageCardFor(this.progress.minesDamage, Mines.shop.damage, score, () => this.buyMinesDamage());
  }

  private wireDamageCard(score: number): ProgressCardView {
    return this.damageCardFor(this.progress.wireDamage, BarbedWire.shop.damage, score, () => this.buyWireDamage());
  }

  private flameDamageCard(score: number): ProgressCardView {
    return this.damageCardFor(
      this.progress.flameDamage,
      FlameTank.shop.streamDamage,
      score,
      () => this.buyFlameDamage(),
    );
  }

  // Потолка нет. Лестница та же, что у урона пули: 300, 600, 900…
  private damageCardFor(level: number, base: number, score: number, buy: () => void): ProgressCardView {
    const price = this.mgDamagePrice(level);
    const now = base + level;
    return {
      title: t().card.damage,
      buy,
      info: t().line.step(level, now, now + 1),
      cost: this.coin(price),
      open: true,
      canBuy: score >= price,
    };
  }

  private artilleryShellsCard(score: number): ProgressCardView {
    const level = this.progress.artilleryShells;
    const price = this.countPrice(level);
    const now = ArtilleryStrikeAbilityConfig.shellCount(level);
    const next = ArtilleryStrikeAbilityConfig.shellCount(level + 1);
    const maxed = level >= ArtilleryStrikeAbilityConfig.maxShellLevel();
    return {
      title: t().card.shell,
      buy: () => this.buyArtilleryShells(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private minesCountCard(score: number): ProgressCardView {
    const level = this.progress.minesCount;
    const price = this.countPrice(level);
    const now = Mines.mineCount(level);
    const next = Mines.mineCount(level + 1);
    const maxed = level >= Mines.maxMineLevel;
    return {
      title: t().card.mine,
      buy: () => this.buyMinesCount(),
      info: this.step(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  // Ноль вместо отката магазина волны: партия к этому экрану уже стёрта, следующая начнёт его заново.
  private empCooldownCard(score: number): ProgressCardView {
    const level = this.progress.empCooldown;
    const price = this.empCooldownPrice(level);
    const now = cooldownFor(0, level, EmpFlashAbilityConfig);
    const next = cooldownFor(0, level + 1, EmpFlashAbilityConfig);
    const maxed = !this.progressCooldownShortens(level, 0, EmpFlashAbilityConfig);
    return {
      title: t().card.reload1,
      buy: () => this.buyEmpCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private empStunCard(): ProgressCardView {
    const offer = progressEmpStunOffer(this.progress);
    return {
      title: t().card.stun,
      buy: () => this.buyEmpStun(),
      info: this.step(offer.maxed, offer.level, stunLabel(offer.currentMs), stunLabel(offer.nextMs)),
      cost: offer.maxed ? t().card.maxShort : this.coin(offer.price),
      open: offer.open,
      canBuy: offer.canBuy,
    };
  }

  private artilleryCooldownCard(score: number): ProgressCardView {
    const level = this.progress.artilleryCooldown;
    const price = this.artilleryCooldownPrice(level);
    const now = cooldownFor(
      0,
      level,
      ArtilleryStrikeAbilityConfig);
    const next = cooldownFor(
      0,
      level + 1,
      ArtilleryStrikeAbilityConfig);
    const maxed = !this.progressCooldownShortens(level, 0, ArtilleryStrikeAbilityConfig);
    return {
      title: t().card.reload1,
      buy: () => this.buyArtilleryCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private ionCooldownCard(score: number): ProgressCardView {
    const level = this.progress.ionCooldown;
    const price = this.ionCooldownPrice(level);
    const now = IonCannon.cooldownFor(this.wave.ionCooldownLevel, level);
    const next = IonCannon.cooldownFor(this.wave.ionCooldownLevel, level + 1);
    const maxed = !IonCannon.progressCooldownShortens(level, this.wave.ionCooldownLevel);
    return {
      title: t().card.reload1,
      buy: () => this.buyIonCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private ionSweepCard(score: number): ProgressCardView {
    const level = this.progress.ionSweep;
    const price = this.price(level);
    const now = IonCannon.sweepFor(this.wave.ionSweepLevel, level);
    const next = IonCannon.sweepFor(this.wave.ionSweepLevel, level + 1);
    const maxed = !IonCannon.progressSweepShortens(level, this.wave.ionSweepLevel);
    const sweep = this.formatSeconds(now);
    const ahead = this.formatSeconds(next);
    return {
      title: t().card.sweep02,
      buy: () => this.buyIonSweep(),
      info: this.step(maxed, level, sweep, ahead),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private ionWidthCard(score: number): ProgressCardView {
    const level = this.progress.ionWidth;
    const price = this.ionWidthPrice(level);
    const now = IonCannon.widthScale(level).toFixed(1);
    const next = IonCannon.widthScale(level + 1).toFixed(1);
    const maxed = !IonCannon.progressWidthGrows(level);
    return {
      title: t().card.width,
      buy: () => this.buyIonWidth(),
      info: this.timesLine(maxed, level, now, next),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private minesCooldownCard(score: number): ProgressCardView {
    const level = this.progress.minesCooldown;
    const price = this.minesCooldownPrice(level);
    const now = Mines.cooldownFor(this.wave.minesCooldownLevel, level);
    const next = Mines.cooldownFor(this.wave.minesCooldownLevel, level + 1);
    const maxed = !Mines.progressCooldownShortens(level, this.wave.minesCooldownLevel);
    return {
      title: t().card.reload1,
      buy: () => this.buyMinesCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private nuclearCooldownCard(score: number): ProgressCardView {
    const level = this.progress.nuclearCooldown;
    const price = this.nuclearCooldownPrice(level);
    const now = NuclearStrike.cooldownFor(this.wave.nuclearCooldownLevel, level);
    const next = NuclearStrike.cooldownFor(this.wave.nuclearCooldownLevel, level + 1);
    const maxed = !NuclearStrike.progressCooldownShortens(level, this.wave.nuclearCooldownLevel);
    return {
      title: t().card.reload1,
      buy: () => this.buyNuclearCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private wallDurationCard(score: number): ProgressCardView {
    const level = this.progress.wallDuration;
    const price = this.wallDurationPrice(level);
    const now = EnergyWall.durationFor(this.wave.wallDurationLevel, level);
    const next = EnergyWall.durationFor(this.wave.wallDurationLevel, level + 1);
    const maxed = !EnergyWall.progressDurationLengthens(level, this.wave.wallDurationLevel);
    return {
      title: t().card.duration,
      buy: () => this.buyWallDuration(),
      info: this.step(
        maxed,
        level,
        EnergyWall.durationLabel(now),
        EnergyWall.durationLabel(next),
      ),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private wallCooldownCard(score: number): ProgressCardView {
    const level = this.progress.wallCooldown;
    const price = this.wallCooldownPrice(level);
    const now = EnergyWall.cooldownFor(this.wave.wallCooldownLevel, level);
    const next = EnergyWall.cooldownFor(this.wave.wallCooldownLevel, level + 1);
    const maxed = !EnergyWall.progressCooldownShortens(level, this.wave.wallCooldownLevel);
    return {
      title: t().card.reload01,
      buy: () => this.buyWallCooldown(),
      info: this.step(maxed, level, cooldownLabel(now), cooldownLabel(next)),
      cost: maxed ? t().card.maxShort : this.coin(price),
      open: !maxed,
      canBuy: !maxed && score >= price,
    };
  }

  private mgDamageCard(score: number): ProgressCardView {
    const level = this.progress.mgDamage;
    const price = this.mgDamagePrice(level);
    const now = MachineGun.shop.damage + level;
    return {
      title: t().card.bulletDamage,
      buy: () => this.buyMgDamage(),
      info: t().line.step(level, now, now + 1),
      cost: this.coin(price),
      open: true,
      canBuy: score >= price,
    };
  }

  // Формула остаётся в ProgressSave. Здесь только подмена для сборки племянника.
  private price(level: number): number {
    return shopPrice(ProgressSave.cost(level));
  }

  private bulletPrice(level: number): number {
    return shopPrice(ProgressSave.bulletCost(level));
  }

  private mgDamagePrice(level: number): number {
    return shopPrice(ProgressSave.mgDamageCost(level));
  }

  private knockbackPrice(level: number): number {
    return shopPrice(ProgressSave.knockbackCost(level));
  }

  private piercePrice(level: number): number {
    return shopPrice(ProgressSave.pierceCost(level));
  }

  private absorbPrice(level: number): number {
    return shopPrice(ProgressSave.absorbCost(level));
  }

  private hpPrice(level: number): number {
    return shopPrice(ProgressSave.hpCost(level));
  }

  private countPrice(level: number): number {
    return shopPrice(ProgressSave.countCost(level));
  }

  private artilleryCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.cost(level));
  }

  private empCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.cost(level));
  }

  // Та же лестница, что у отката артиллерии: 500, 1000, 1500…
  private bomberCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.cost(level));
  }

  private ionCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.cost(level));
  }

  private ionWidthPrice(level: number): number {
    return shopPrice(ProgressSave.ionWidthCost(level));
  }

  private minesCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.cost(level));
  }

  private nuclearCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.cost(level));
  }

  private wallDurationPrice(level: number): number {
    return shopPrice(ProgressSave.wallDurationCost(level));
  }

  private wallCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.wallCooldownCost(level));
  }

  private laserCooldownPrice(level: number): number {
    return shopPrice(ProgressSave.laserCooldownCost(level));
  }

  private costFor(stat: Stat, level: number): number {
    if (stat === 'bullets') {
      return this.bulletPrice(level);
    }
    if (
      stat === 'mgDamage' ||
      stat === 'salvoDamage' ||
      stat === 'artilleryDamage' ||
      stat === 'ionDamage' ||
      stat === 'minesDamage' ||
      stat === 'wireDamage' ||
      stat === 'flameDamage' ||
      stat === 'bomberDamage'
    ) {
      return this.mgDamagePrice(level);
    }
    if (stat === 'knockback') {
      return this.knockbackPrice(level);
    }
    if (stat === 'pierce') {
      return this.piercePrice(level);
    }
    if (stat === 'absorb') {
      return this.absorbPrice(level);
    }
    if (stat === 'hp') {
      return this.hpPrice(level);
    }
    if (stat === 'salvoRockets' || stat === 'artilleryShells' || stat === 'minesCount') {
      return this.countPrice(level);
    }
    if (stat === 'artilleryCooldown') {
      return this.artilleryCooldownPrice(level);
    }
    if (stat === 'empCooldown') {
      return this.empCooldownPrice(level);
    }
    if (stat === 'bomberCooldown') {
      return this.bomberCooldownPrice(level);
    }
    if (stat === 'ionCooldown') {
      return this.ionCooldownPrice(level);
    }
    if (stat === 'ionSweep') {
      return this.price(level);
    }
    if (stat === 'ionWidth') {
      return this.ionWidthPrice(level);
    }
    if (stat === 'minesCooldown') {
      return this.minesCooldownPrice(level);
    }
    if (stat === 'nuclearCooldown') {
      return this.nuclearCooldownPrice(level);
    }
    if (stat === 'wallDuration') {
      return this.wallDurationPrice(level);
    }
    if (stat === 'wallCooldown') {
      return this.wallCooldownPrice(level);
    }
    if (stat === 'laserCooldown') {
      return this.laserCooldownPrice(level);
    }
    return this.price(level);
  }

  private coin(price: number): string {
    return `${scoreCostPrefix}${price}`;
  }

  private formatSeconds(ms: number): string {
    return (ms / 1000).toFixed(2);
  }

  private isPaused(): boolean {
    return this.paused;
  }
}
