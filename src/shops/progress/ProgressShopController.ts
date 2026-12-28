// Магазин после поражения списывает очки, сохраняет покупки и обновляет интерфейс.

import type Phaser from 'phaser';
import type { AutoApplyId } from '@/abilities/abilityIds';
import { GAME } from '@/gameConfig';
import type { Campaign } from '@/saves/campaignResume';
import type { SavedProgress } from '@/saves/ProgressSave';
import type { DefeatReport } from '@/saves/runStatsSave';
import { ProgressShopPanel, type ProgressShopDelegate, type ProgressShopView } from '@/ui/shops/ProgressShopPanel';
import type { WavePurchases } from '../wave/WavePurchases';
import {
  autoOffer, defeatLevels, progressUpgrade, type AutoMode, type DefeatLevels, type ProgressLevel,
} from './progressOffers';
import { progressShopView } from './progressShopView';

// Названия в записи v1 отличаются от идентификаторов боевых способностей.
const autoApplyKeys = {
  artillery: 'autoArtillery',
  mines: 'autoMines',
  ion: 'autoIon',
  wall: 'autoWall',
  bomber: 'autoBomber',
  nuclear: 'autoNuclear',
  emp: 'autoEmp',
  push: 'autoPush',
  napalm: 'autoNapalm',
} as const satisfies Record<AutoApplyId, AutoMode>;

const SCORE_MAX = 100_000_000;

export class ProgressShopController {
  private wave!: DefeatLevels;
  // Панель и интерфейс живут только пока жива сцена. restart() их уничтожает, bind() собирает заново.
  private panel!: ProgressShopPanel;
  private onAutoFire?: () => void;
  private get progress(): SavedProgress {
    return this.campaign.progressSave.load();
  }
  // Пауза сцены. Покупки очков ждут продолжения. «В бой» паузу не спрашивает.
  private paused = false;
  private onContinue: () => void = () => {};
  private onNewGame: () => void = () => {};

  // После смены режима читаем прогресс выбранной кампании.
  constructor(
    private readonly campaign: Pick<Campaign, 'progressSave' | 'baseHp'>,
    private readonly Panel: new (
      scene: Phaser.Scene,
      shop: ProgressShopDelegate,
      screen: { width: number; height: number },
    ) => ProgressShopPanel = ProgressShopPanel,
  ) {}

  // До create() нет scene.add. Сюда сцена приходит уже запущенной и отдаёт свежий интерфейс.
  // «В бой» продолжает ту же сложность. «Новая игра» сначала спрашивает её у сцены.
  bind(
    scene: Phaser.Scene,
    onContinue: () => void,
    onNewGame: () => void,
    onAutoFire: () => void,
  ): void {
    this.onContinue = onContinue;
    this.onNewGame = onNewGame;
    this.paused = false;
    this.onAutoFire = onAutoFire;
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

  autoApplyOwned(id: AutoApplyId): boolean {
    return this.progress[autoApplyKeys[id]];
  }

  autoApplyEnabled(id: AutoApplyId): boolean {
    const key = autoApplyKeys[id];
    return this.progress[key] && this.progress[`${key}On`];
  }

  toggleAutoApply(id: AutoApplyId): void {
    if (this.paused || !this.autoApplyOwned(id)) {
      return;
    }
    const flag = `${autoApplyKeys[id]}On` as const;
    this.progress[flag] = !this.progress[flag];
    this.campaign.progressSave.save(this.progress);
  }

  isAwaitingShop(): boolean {
    return this.progress.awaitingShop;
  }

  isVictory(): boolean {
    return this.progress.victory;
  }

  isReportOpen(): boolean {
    return this.progress.awaitingShop && this.progress.reportOpen && this.progress.defeatReport !== null;
  }

  // Демо держит тот же флаг, что отчёт: перезагрузка снова открывает экран конца, а не магазин.
  isEndScreenOpen(): boolean {
    return this.progress.awaitingShop && this.progress.reportOpen;
  }

  openEndScreen(): void {
    this.progress.reportOpen = true;
    this.campaign.progressSave.save(this.progress);
  }

  defeatReport(): DefeatReport | null {
    return this.progress.defeatReport;
  }

  storeReport(report: DefeatReport): void {
    this.progress.defeatReport = report;
    this.progress.reportOpen = true;
    this.progress.recordWave = report.recordWave;
    this.progress.bestScore = report.bestScore;
    this.progress.previousRun = {
      wave: report.wave,
      fightMs: report.fightMs,
      kills: report.kills,
      score: report.score,
    };
    this.campaign.progressSave.save(this.progress);
  }

  closeReport(): void {
    this.progress.reportOpen = false;
    this.campaign.progressSave.save(this.progress);
  }

  bank(runScore: number, victory = false): void {
    if (this.progress.awaitingShop) {
      return;
    }
    const gained = Math.max(0, runScore);
    this.progress.score = Math.min(SCORE_MAX, this.progress.score + gained);
    this.progress.awaitingShop = true;
    this.progress.victory = victory;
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
    this.progress.victory = false;
    this.progress.reportOpen = false;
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
    if (this.progress.score < 1e-9) {
      this.progress.score = 0;
    }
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
    if (this.progress.score < 1e-9) {
      this.progress.score = 0;
    }
    this.progress[key] = true;
    this.progress[`${key}On`] = true;
    this.campaign.progressSave.save(this.progress);
    if (key === 'autoFire') {
      this.onAutoFire?.();
    }
    this.panel.refresh(this.view());
  }

  private view(): ProgressShopView {
    return progressShopView(this.progress, this.wave, key => this.buyLevel(key), key => this.buyAuto(key));
  }
}
