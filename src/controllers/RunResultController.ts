// Результат одной партии и просмотр текущей статистики на той же панели.
import { isSandbox, storedCampaignSlot } from '@/difficulty';
import type { Campaign } from '@/saves/campaignResume';
import { defeatReportView } from '@/scenes/defeatReportView';
import type { RunSnapshot } from '@/scenes/RunSnapshot';
import type { RunStats } from '@/scenes/RunStats';
import type { RunWallet } from '@/scenes/RunWallet';
import type { ProgressShopController } from '@/shops/progress/ProgressShopController';
import type { ShopController } from '@/shops/wave/ShopController';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { BattleMusic } from '@/sounds/BattleMusic';
import type { SpecializationBuild } from '@/specializations/specializationBuild';
import type { WaveManager } from '@/systems/waves/WaveManager';
import type { DefeatReportPanel } from '@/ui/DefeatReportPanel';
import type { GameHud } from '@/ui/hud/GameHud';
import type { PlayerController } from './PlayerController';
import type { SpecializationChoiceController } from './SpecializationChoiceController';

type ResultRun = {
  stats: RunStats;
  wallet: RunWallet;
  player: PlayerController;
  specializations: SpecializationBuild;
  shop: ShopController;
  choice: SpecializationChoiceController;
  snapshot: RunSnapshot;
  report: DefeatReportPanel;
  hud: GameHud;
  music: BattleMusic;
  fx: BattleEffects;
};

type ResultActions = {
  blocksPlay(): boolean;
  cancelShopTimers(): void;
  closeSettings(): void;
  syncMode(): void;
};

type Outcome = 'defeat' | 'forfeit' | 'victory';

export class RunResultController {
  private screen: 'none' | 'live' | 'report' | 'shop' | 'shutdown' = 'none';

  constructor(
    private readonly run: ResultRun,
    private readonly profile: { campaign: Campaign; progressShop: ProgressShopController; waves: WaveManager },
    private readonly actions: ResultActions,
  ) {}

  get liveStats(): boolean {
    return this.screen === 'live';
  }

  get finished(): boolean {
    return this.run.player.isGameOver || this.screen === 'report' || this.screen === 'shop';
  }

  shutdown(): void {
    // После restart() профиль общий, но старые кнопки и таймер взрыва уже не действуют.
    this.screen = 'shutdown';
  }

  finish(outcome: Outcome): void {
    const { campaign, progressShop } = this.profile;
    // После записи отчёта previousRun и рекорды уже относятся к завершённой партии.
    if (this.screen === 'shutdown' || progressShop.isAwaitingShop()) {
      return;
    }
    this.closeLiveStats();
    this.run.choice.hide();
    this.run.snapshot.stop();
    const report = this.assembleReport(outcome);
    progressShop.bank(this.run.wallet.score, report.victory);
    progressShop.storeReport(report);
    campaign.combatSave.clear();
    // При поражении окно откроет PlayerController после взрыва.
    if (outcome === 'victory') {
      this.openResult();
    }
  }

  restore(): boolean {
    if (this.screen === 'shutdown' || !this.profile.progressShop.isAwaitingShop()) {
      return false;
    }
    this.profile.campaign.combatSave.clear();
    this.run.shop.syncTankStats();
    this.openResult();
    return true;
  }

  openResult(): void {
    if (this.screen !== 'none') {
      return;
    }
    const { progressShop } = this.profile;
    const saved = progressShop.isReportOpen() ? progressShop.defeatReport() : null;
    // Старый прогресс без отчёта сразу открывает магазин.
    this.screen = saved ? 'report' : 'shop';
    this.actions.cancelShopTimers();
    if (!saved) {
      this.run.report.hide();
    }
    this.hideHudCards();
    this.actions.closeSettings();
    this.run.music.stop();
    // Взрыв базы доигрывает отдельно от остальных звуков боя.
    this.run.fx.stop();
    this.run.snapshot.stop();
    this.run.choice.hide();
    this.run.shop.dismiss();
    this.actions.syncMode();
    if (saved) {
      this.run.report.show(defeatReportView(saved));
    } else {
      progressShop.open(this.run.shop.purchases);
    }
  }

  pressReport(): void {
    if (this.liveStats) {
      this.closeLiveStats();
    } else if (this.screen === 'report') {
      this.profile.progressShop.closeReport();
      this.screen = 'shop';
      this.run.report.hide();
      this.profile.progressShop.open(this.run.shop.purchases);
    }
  }

  toggleLiveStats(): void {
    if (this.liveStats) {
      this.closeLiveStats();
    } else if (this.screen === 'none' && !this.actions.blocksPlay()) {
      this.hideHudCards();
      this.screen = 'live';
      this.run.report.show(defeatReportView(this.assembleReport(), true));
      this.actions.syncMode();
    }
  }

  closeLiveStats(): void {
    if (this.liveStats) {
      this.screen = 'none';
      this.run.report.hide();
      this.actions.syncMode();
    }
  }

  applyLanguage(): void {
    if (this.liveStats) {
      this.run.report.applyLanguage(defeatReportView(this.assembleReport(), true));
    } else if (this.screen === 'report') {
      const saved = this.profile.progressShop.defeatReport();
      if (saved) {
        this.run.report.applyLanguage(defeatReportView(saved));
      }
    }
  }

  private hideHudCards(): void {
    this.run.hud.hideKeys();
    this.run.hud.closeBuildCard?.();
    this.run.hud.closeCombatInfo?.();
    this.run.hud.closeDifficultyDiff?.();
  }

  // Учитываем и покупки между последним боевым кадром и открытием отчёта.
  markOwned() {
    const build = this.run.specializations.owned();
    this.run.stats.markOwned({
      incendiary: build.some(slot => slot.id === 'incendiary'),
      crit: build.some(slot => slot.id === 'crit'),
      pierce: build.some(slot => slot.id === 'armorPiercing'),
      doubleShot: build.some(slot => slot.id === 'doubleShot'),
      cassette: build.some(slot => slot.id === 'cassette'),
      machineGun: this.run.shop.purchases.machineGun !== undefined,
    });
    return build;
  }

  private assembleReport(outcome?: Outcome) {
    const progress = this.profile.campaign.progressSave.load();
    const { wallet, player, shop, stats } = this.run;
    const build = this.markOwned();
    return stats.buildReport({
      victory: outcome === 'victory',
      forfeit: outcome === 'forfeit',
      difficulty: isSandbox() ? 'sandbox' : storedCampaignSlot(),
      wave: this.profile.waves.wave,
      score: wallet.score,
      coins: wallet.getCoins(),
      hp: player.health,
      recordWave: progress.recordWave,
      bestScore: progress.bestScore,
      build,
      ownedAbilities: shop.purchases.ownedAbilities(),
      laserOwned: shop.purchases.laser !== undefined,
      previous: progress.previousRun,
    });
  }
}
