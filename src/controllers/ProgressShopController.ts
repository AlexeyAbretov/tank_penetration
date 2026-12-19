// Магазин после поражения списывает очки, сохраняет покупки и обновляет интерфейс.

import type Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import type { Campaign } from '@/saves/campaignResume';
import type { SavedProgress } from '@/saves/ProgressSave';
import type { WavePurchases } from '@/shops/WavePurchases';
import {
  autoOffer, defeatLevels, progressUpgrade, type AutoMode, type DefeatLevels, type ProgressLevel,
} from '@/shops/progress/progressOffers';
import { ProgressShopPanel, type ProgressShopDelegate, type ProgressShopView } from '@/ui/shops/ProgressShopPanel';
import { progressShopView } from './progressShopView';

const SCORE_MAX = 100_000_000;

export class ProgressShopController {
  private wave!: DefeatLevels;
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
    private readonly campaign: Pick<Campaign, 'progressSave' | 'baseHp'>,
    private readonly Panel: new (
      scene: Phaser.Scene,
      shop: ProgressShopDelegate,
      screen: { width: number; height: number },
    ) => ProgressShopPanel = ProgressShopPanel,
  ) {
    this.progress = this.campaign.progressSave.load();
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
  }

  // Витрина читает число заново: иначе кнопки остаются по старому числу.
  protected addScore(amount: number): void {
    const gained = Math.max(0, Math.round(amount));
    this.progress.score = Math.min(SCORE_MAX, this.progress.score + gained);
    this.campaign.progressSave.save(this.progress);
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
    this.campaign.progressSave.save(this.progress);
    this.panel.hide();
    this.onContinue();
  }

  // До выбора сложности игрок ещё может вернуться к магазину.
  requestNewGame(): void {
    this.onNewGame();
  }

  private buyLevel(key: ProgressLevel): void {
    if (this.paused) {
      return;
    }
    const offer = progressUpgrade(key, this.progress, this.wave);
    if (!offer.canBuy) {
      return;
    }
    this.progress.score -= offer.price;
    this.progress[key] = offer.level + 1;
    if (key === 'hp') {
      this.campaign.baseHp.set(offer.next);
    }
    this.campaign.progressSave.save(this.progress);
    this.panel.refresh(this.view());
  }

  private buyAuto(key: AutoMode): void {
    if (this.paused) {
      return;
    }
    const offer = autoOffer(key, this.progress);
    if (!offer.canBuy) {
      return;
    }
    this.progress.score -= offer.price;
    this.progress[key] = true;
    this.progress[`${key}On`] = true;
    this.campaign.progressSave.save(this.progress);
    if (key === 'autoFire') {
      this.scene?.paintAutoFire();
    }
    this.panel.refresh(this.view());
  }

  private view(): ProgressShopView {
    return progressShopView(this.progress, this.wave, key => this.buyLevel(key), key => this.buyAuto(key));
  }
}
