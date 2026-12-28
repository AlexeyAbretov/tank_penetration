// Сцена выбирает переходы между режимами и задаёт порядок одного кадра.
import Phaser from 'phaser';
import { difficultyChosen, isSandbox, setDifficulty, storedCampaignSlot, type SaveSlotId } from '@/difficulty';
import { tankLookIds } from '@/entities/tank/tankLook';
import { boom } from '@/gfx/boom';
import type { SavedRun } from '@/saves/CombatSave';
import type { PreviousRunSave } from '@/saves/runStatsSave';
import { shopAutoBuyDelayMs } from '@/shops/wave/ShopController';
import type { SpecializationId } from '@/specializations/specializationIds';
import { offerForOwned, type SpecializationOffer } from '@/specializations/specializationRules';
import { specializationChoiceView } from '@/ui/specializationChoiceView';
import { defeatReportView } from './defeatReportView';
import { createRun, type GameProfile, type GameRun } from './createRun';
import { GAME_SCENE, MENU_SCENE } from './sceneKeys';

export class GameScene extends Phaser.Scene {
  private run!: GameRun;
  private settingsOpen = false;
  private defeatShop = false;
  private defeatReport = false;
  private liveStats = false;
  private forfeit = false;
  // При смене вида паузы верхняя берёт часы раньше, чем нижняя их отпустит.
  private holdDepth = 0;
  // Секунда автопокупки после открытия магазина волны. Снятие выключателя её убирает.
  private shopAutoTimer?: Phaser.Time.TimerEvent;
  // Ожидание, пока доиграет разрыв, и только потом витрина. Перезапуск волны его снимает.
  private waveShopTimer?: Phaser.Time.TimerEvent;

  // Phaser вызывает create() заново на том же объекте сцены. Профиль переживает restart().
  constructor(private readonly profile: GameProfile) {
    super(GAME_SCENE);
  }

  create(): void {
    this.holdDepth = 0;
    this.settingsOpen = false;
    this.defeatShop = false;
    this.defeatReport = false;
    this.liveStats = false;
    this.forfeit = false;
    this.shopAutoTimer = undefined;
    this.waveShopTimer = undefined;
    this.run = createRun(this, this.profile, {
      syncMode: () => this.syncMode(),
      blocksPlay: () => this.blocksPlay(),
      openSettings: () => this.openSettings(),
      closeSettings: () => this.closeSettings(),
      askDifficulty: () => this.askDifficulty(),
      mainMenu: () => this.goToMainMenu(),
      openDefeatShop: () => this.openAfterDefeat(),
      continueAfterDefeat: () => this.continueAfterDefeat(),
      openWaveShop: () => this.openWaveShop(),
      applyChoiceLanguage: () => this.applyChoiceLanguage(),
      closeReportToShop: () => this.closeReportToShop(),
      pressReport: () => this.pressReport(),
      dismissReport: () => this.dismissReport(),
      applyReportLanguage: () => this.applyReportLanguage(),
      autoShopChanged: () => this.armShopAutoBuy(),
      nextWave: () => {
        this.cancelShopAutoBuy();
        this.profile.waves.beginNextWave();
      },
      cycleHaste: () => {
        if (!this.blocksPlay()) {
          this.run.cycleHaste();
        }
      },
      onBaseHit: amount => this.onBaseHit(amount),
      forfeit: () => this.forfeitRun(),
      restartWave: () => this.onDebugRestartWave(),
    });

    this.run.hud.onBuildCard(() => this.syncMode());
    this.run.hud.onCombatInfo(() => this.syncMode());
    this.run.hud.onDifficultyDiff(() => this.syncMode());
    if (this.profile.rules.liveStats) {
      this.run.hud.onStats(() => this.toggleLiveStats());
    }
    this.continueRun(this.profile.campaign.combatSave.load());
    // Пока партия на экране, перезагрузка вкладки вернёт этот слот, а не меню.
    this.profile.campaign.holdRun();
    if (!this.defeatShop && !this.defeatReport) {
      this.run.snapshot.enable();
    }
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.onTabHidden, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.onTabHidden, this);
    });
    this.attachPauses();
    if (document.hidden) {
      this.profile.pauses.onHidden();
    }
  }

  update(_time: number, delta: number): void {
    this.updateFrame(delta);
    this.run.snapshot.endFrame();
  }

  private updateFrame(delta: number): void {
    const { difficulty, commands, player, clock, combat, hud, projectiles, snapshot, shop } = this.run;
    const { pauses, progressShop, waves } = this.profile;
    // Выбор сложности перекрывает паузу, поражение и бой. Esc сначала закрывает справку, затем окно, если назад есть куда.
    if (difficulty.isOpen()) {
      if (commands.pausePressed()) {
        difficulty.back();
      }
      return;
    }

    // Раньше магазинов и паузы: иначе F молчит, пока витрина открыта.
    if (commands.forfeitPressed()) {
      this.forfeitRun();
    }

    // Отчёт и магазин очков живут своими кнопками. Кадр боя им не нужен.
    if (player.isGameOver || this.defeatShop || this.defeatReport) {
      return;
    }

    // Живая статистика держит бой так же, как окно характеристик. Esc закрывает её раньше паузы.
    if (this.liveStats) {
      if (commands.pausePressed()) {
        this.closeLiveStats();
      }
      return;
    }

    // Esc закрывает настройки и не ставит паузу тем же нажатием.
    if (this.settingsOpen) {
      if (commands.pausePressed()) {
        this.closeSettings();
      }
      return;
    }

    // Карточка сборки держит бой. Esc сначала закрывает её, паузу тем же нажатием не ставит.
    if (hud.buildCardOpen?.()) {
      if (commands.pausePressed()) {
        hud.closeBuildCard?.();
      }
      return;
    }

    // Окно характеристик тоже держит бой. Esc закрывает его раньше паузы.
    if (hud.combatInfoOpen?.()) {
      if (commands.pausePressed()) {
        hud.closeCombatInfo?.();
      }
      return;
    }

    // Окно отличия сложности держит бой так же. Esc закрывает его раньше паузы.
    if (hud.difficultyDiffOpen?.()) {
      if (commands.pausePressed()) {
        hud.closeDifficultyDiff?.();
      }
      return;
    }

    const held = pauses.blocking;
    pauses.tick(commands.pausePressed());
    if (held || pauses.blocking) {
      return;
    }

    if (commands.hastePressed()) {
      this.run.cycleHaste();
    }
    if (commands.resetSpecializationsPressed()) {
      this.resetSpecializations();
    }
    if (commands.openSpecializationChoicePressed()) {
      this.openDebugSpecializationChoice();
    }

    const fighting = clock.fighting;
    // В магазине доигрывают начатые эффекты, а перезарядка ждёт боя.
    commands.applyAuto();
    combat.abilities.tick(delta, fighting);
    commands.paintAbilities();
    if (!fighting) {
      combat.dropPendingShot();
      return;
    }

    // worldX/worldY — курсор в координатах поля, а не окна браузера.
    // Включённое автонаведение подставляет живую цель в кадре и не бросает её, пока она не погибла.
    const pointer = this.input.activePointer;
    const locked = progressShop.autoAimEnabled() ? combat.aimPoint() : null;
    player.tick(delta, locked?.x ?? pointer.worldX, locked?.y ?? pointer.worldY, shop.aimSpeed());
    combat.tick(delta, !hud.coversPointer(pointer), progressShop.autoFireEnabled());
    projectiles.tick();
    waves.tick();
    snapshot.advance(delta);
    this.run.stats.addFightMs(delta);
    this.run.stats.markOwned({
      incendiary: this.run.specializations.owned().some((slot) => slot.id === 'incendiary'),
      crit: this.run.specializations.owned().some((slot) => slot.id === 'crit'),
      pierce: this.run.specializations.owned().some((slot) => slot.id === 'armorPiercing'),
      doubleShot: this.run.specializations.owned().some((slot) => slot.id === 'doubleShot'),
      cassette: this.run.specializations.owned().some((slot) => slot.id === 'cassette'),
      machineGun: this.run.shop.purchases.machineGun !== undefined,
    });
  }

  private attachPauses(): void {
    this.profile.pauses.attach(this, this.run.hud, this.input.keyboard ?? null, {
      // Магазин между волнами уже остановил поле. Пауза поверх карточек не нужна.
      // Магазин очков закрыт флагом defeatShop.
      canPause: () =>
        !this.run.difficulty.isOpen() &&
        !this.settingsOpen &&
        !this.run.hud.buildCardOpen?.() &&
        !this.run.hud.combatInfoOpen?.() &&
        !this.run.hud.difficultyDiffOpen?.() &&
        !this.liveStats &&
        !this.run.player.isGameOver &&
        !this.defeatShop &&
        !this.defeatReport &&
        !this.run.shop.shopOpen &&
        !this.run.choice.isOpen(),
      acquire: () => this.acquireClock(),
      release: () => this.releaseClock(),
      save: () => this.run.snapshot.request(),
      showPlate: (on) => this.run.hud.setPaused(on),
      coverShop: (on) => this.run.shop.panel.coverForPause(on),
    });
  }

  // Закрытие окна возвращает режим того, что осталось под ним.
  private syncMode(): void {
    if (this.run.player.isGameOver || this.defeatShop || this.defeatReport) {
      this.run.clock.setMode('defeat');
    } else if (this.holdDepth > 0) {
      this.run.clock.setMode('pause');
    } else if (this.settingsOpen) {
      this.run.clock.setMode('settings');
    } else if (this.run.hud.buildCardOpen?.()) {
      this.run.clock.setMode('build');
    } else if (this.run.hud.combatInfoOpen?.() || this.run.hud.difficultyDiffOpen?.() || this.liveStats) {
      this.run.clock.setMode('info');
    } else if (this.run.choice.isOpen()) {
      this.run.clock.setMode('choice');
    } else {
      this.run.clock.setMode(this.run.shop.shopOpen ? 'shop' : 'combat');
    }
  }

  private acquireClock(): void {
    this.holdDepth += 1;
    if (this.holdDepth > 1) {
      return;
    }
    this.run.shop.setPaused(true);
    this.profile.progressShop.setPaused(true);
    this.syncMode();
  }

  private releaseClock(): void {
    if (this.holdDepth === 0) {
      return;
    }
    this.holdDepth -= 1;
    if (this.holdDepth > 0) {
      return;
    }
    this.run.shop.setPaused(false);
    this.profile.progressShop.setPaused(false);
    this.syncMode();
  }

  private blocksPlay(): boolean {
    return (
      this.run.difficulty.isOpen() ||
      this.profile.pauses.blocking ||
      this.settingsOpen ||
      this.run.hud.buildCardOpen?.() ||
      this.run.hud.combatInfoOpen?.() ||
      this.run.hud.difficultyDiffOpen?.() ||
      this.liveStats ||
      this.run.player.isGameOver ||
      this.defeatShop ||
      this.defeatReport
    );
  }

  private openSettings(): void {
    if (this.blocksPlay()) {
      return;
    }
    this.run.hud.closeBuildCard?.();
    this.run.hud.closeCombatInfo?.();
    this.run.hud.closeDifficultyDiff?.();
    this.closeLiveStats();
    this.settingsOpen = true;
    this.syncMode();
    this.run.shop.panel.coverForPause(true);
    this.run.settings.setOpen(true);
  }

  private closeSettings(): void {
    if (!this.settingsOpen) {
      return;
    }
    this.settingsOpen = false;
    this.run.settings.setOpen(false);
    this.syncMode();
    this.run.shop.panel.coverForPause(this.profile.pauses.coversShop);
  }

  private onTabHidden(): void {
    if (this.run.player.isGameOver || this.defeatShop || this.defeatReport) {
      return;
    }
    // Настройки уже держат бой. Плашку паузы не ставим: иначе по возврату вместо громкости «ПАУЗА».
    if (!this.settingsOpen) {
      this.profile.pauses.onHidden();
    }
    // Скрытая вкладка может не получить следующий кадр.
    this.run.snapshot.write();
  }

  // Конец волны. Панель выходит, когда последний разрыв доиграл.
  // Гриб и вспышка бомбы, если они ещё стоят дольше разрыва, держат её до своего конца.
  private openWaveShop(): void {
    this.waveShopTimer?.remove(false);
    const wait = Math.max(boom.goneMs, this.run.combat.nuclearCloudLeft(), this.run.combat.bomberBlastLeft());
    this.waveShopTimer = this.time.delayedCall(wait, () => {
      this.waveShopTimer = undefined;
      if (this.run.player.isGameOver || this.defeatShop || this.defeatReport || this.run.shop.shopOpen || this.run.choice.isOpen()) {
        return;
      }
      this.run.stats.noteWaveCleared();
      this.run.snapshot.write();
      this.showWaveResult();
    });
  }

  private showWaveResult(): void {
    if (this.profile.campaign.isFinalWave(this.profile.waves.wave)) {
      this.finishRun(true);
      this.openAfterDefeat();
      return;
    }
    // После босса сначала выбор. Пока окно открыто, магазин и следующая волна ждут.
    if (this.presentSpecializationChoice()) {
      return;
    }
    this.openShopAfterChoice();
  }

  private presentSpecializationChoice(): boolean {
    if (!this.profile.rules.specializations) {
      return false;
    }
    const wave = this.profile.waves.wave;
    let offer = this.run.specializations.pending();
    // Уже взятый или пропущенный выбор этой волны после перезагрузки снова не открывается.
    if (
      !offer &&
      this.profile.waves.isBossWave(wave) &&
      this.run.specializations.answeredWave() !== wave
    ) {
      offer = offerForOwned(this.run.specializations.owned(), Math.random);
      if (offer) {
        this.run.specializations.openChoice(offer);
        this.run.snapshot.write();
      }
    }
    if (!offer) {
      return false;
    }
    this.cancelShopAutoBuy();
    this.openSpecializationPanel(offer);
    this.syncMode();
    return true;
  }

  private openSpecializationPanel(offer: SpecializationOffer): void {
    this.run.choice.open(
      specializationChoiceView(offer),
      (id) => this.pickSpecialization(id),
      () => this.declineSpecialization(),
    );
  }

  private pickSpecialization(id: SpecializationId): void {
    if (!this.run.specializations.choose(id)) {
      return;
    }
    this.run.specializations.markAnswered(this.profile.waves.wave);
    this.run.choice.hide();
    this.run.shop.syncTankStats();
    this.syncTankLook();
    this.run.snapshot.write();
    this.finishSpecializationChoice();
  }

  // Отказ слот не занимает. Следующий босс снова предложит выбор, потому что ответ записан только на эту волну.
  private declineSpecialization(): void {
    this.run.specializations.markAnswered(this.profile.waves.wave);
    this.run.choice.hide();
    this.syncTankLook();
    this.run.snapshot.write();
    this.finishSpecializationChoice();
  }

  private finishSpecializationChoice(): void {
    if (this.profile.waves.awaitingClear) {
      this.openShopAfterChoice();
      return;
    }
    this.syncMode();
  }

  private openShopAfterChoice(): void {
    this.run.shop.open();
    this.armShopAutoBuy();
  }

  private applyChoiceLanguage(): void {
    const offer = this.run.specializations.pending();
    if (offer && this.run.choice.isOpen()) {
      this.run.choice.applyLanguage(specializationChoiceView(offer));
    }
  }

  private resetSpecializations(): void {
    this.run.specializations.reset();
    this.run.choice.hide();
    this.run.shop.syncTankStats();
    this.syncTankLook();
    this.run.snapshot.write();
    if (this.profile.waves.awaitingClear && !this.run.shop.shopOpen && !this.run.player.isGameOver) {
      this.openShopAfterChoice();
    } else {
      this.syncMode();
    }
  }

  // Дебаг открывает выбор по текущей сборке, без прохождения десятка волн.
  // Посреди волны окно держит часы, после карточки или отказа бой продолжается с того же места.
  private openDebugSpecializationChoice(): void {
    if (
      this.run.player.isGameOver ||
      this.defeatShop ||
      this.defeatReport ||
      this.run.choice.isOpen() ||
      this.profile.waves.wave < 1
    ) {
      return;
    }
    let offer = this.run.specializations.pending();
    if (!offer) {
      offer = offerForOwned(this.run.specializations.owned(), Math.random);
      if (!offer) {
        return;
      }
      this.run.specializations.openChoice(offer);
      this.run.snapshot.write();
    }
    this.cancelShopAutoBuy();
    this.waveShopTimer?.remove(false);
    this.waveShopTimer = undefined;
    this.run.shop.dismiss();
    this.openSpecializationPanel(offer);
    this.syncMode();
  }

  // Секунда после появления магазина волны. Выключенная автопокупка секунду не ставит.
  private armShopAutoBuy(): void {
    this.cancelShopAutoBuy();
    if (!this.run.shop.shopOpen || !this.profile.progressShop.autoShopEnabled()) {
      return;
    }
    this.shopAutoTimer = this.time.delayedCall(shopAutoBuyDelayMs, () => {
      this.shopAutoTimer = undefined;
      if (!this.run.shop.shopOpen || !this.profile.progressShop.autoShopEnabled()) {
        return;
      }
      if (this.run.player.isGameOver || this.defeatShop || this.defeatReport) {
        return;
      }
      this.run.shop.spendTankThenGun();
      this.run.shop.closeAndContinue();
    });
  }

  private cancelShopAutoBuy(): void {
    this.shopAutoTimer?.remove(false);
    this.shopAutoTimer = undefined;
  }

  // R и кнопка на дебаг-счёте. Витрина и её отложенное открытие уходят, следующая волна не стартует.
  // Номер заново объявляет DebugWaveManager на том же событии, сразу после этого метода.
  private onDebugRestartWave(): void {
    if (this.run.player.isGameOver || this.defeatShop || this.defeatReport || this.time.paused) {
      return;
    }
    this.cancelShopAutoBuy();
    this.waveShopTimer?.remove(false);
    this.waveShopTimer = undefined;
    this.run.choice.hide();
    this.run.specializations.clearChoice();
    this.run.shop.dismiss();
  }

  // Сдача в дебаге: хп 0, очки в копилку, партия стёрта. Магазин ждёт взрыв, как при обычной гибели.
  private forfeitRun(): void {
    if (this.run.player.isGameOver || this.defeatShop || this.defeatReport) {
      return;
    }
    this.profile.pauses.yieldAll();
    this.forfeit = true;
    this.finishRun();
    this.run.player.forfeit();
  }

  private onBaseHit(amount: number): void {
    this.run.player.damage(amount);
    if (this.run.player.isGameOver) {
      this.finishRun();
      return;
    }
    this.run.snapshot.request();
  }

  private finishRun(victory = false): void {
    this.closeLiveStats();
    this.run.choice.hide();
    this.run.snapshot.stop();
    const progress = this.profile.campaign.progressSave.load();
    this.profile.progressShop.bank(this.run.wallet.score, victory);
    if (this.profile.rules.endScreen === 'demo') {
      this.profile.progressShop.openEndScreen();
    } else {
      const report = this.assembleReport(victory, this.forfeit, progress);
      this.profile.progressShop.storeReport(report);
    }
    this.profile.campaign.combatSave.clear();
  }

  // Сохранить партию, снять паузу и вернуться в меню. Прогресс и сложность не трогаем.
  private goToMainMenu(): void {
    this.profile.pauses.yieldAll();
    this.run.hud.setPaused(false);
    this.run.snapshot.write();
    this.run.snapshot.stop();
    this.profile.campaign.leaveRun();
    this.run.music.stop();
    this.run.fx.stop();
    this.scene.start(MENU_SCENE);
  }

  private continueAfterDefeat(): void {
    // «В бой» оставляет ту же сложность. Старая партия без записи идёт как стандарт.
    if (!difficultyChosen()) {
      setDifficulty('normal');
    }
    this.run.snapshot.stop();
    this.scene.restart();
  }

  // Из паузы и магазина очков можно вернуться без сброса.
  private askDifficulty(): void {
    if (this.run.difficulty.isOpen()) {
      return;
    }
    if (!this.profile.rules.pickDifficulty && this.profile.rules.lockSlot) {
      this.beginChosenRun(this.profile.rules.lockSlot);
      return;
    }
    this.run.difficulty.open((id) => this.beginChosenRun(id), () => this.run.difficulty.hide(), this.difficultyPlay());
  }

  // До restart() старая сцена ещё может получить pagehide и записать прежнюю партию.
  private beginChosenRun(id: SaveSlotId): void {
    this.run.snapshot.stop();
    this.profile.campaign.startNewCampaign(id);
    this.scene.restart();
  }

  private resumeChosenRun(id: SaveSlotId): void {
    this.run.snapshot.stop();
    this.profile.campaign.resume(id);
    this.scene.restart();
  }

  private difficultyPlay() {
    return {
      canResume: (id: SaveSlotId) => this.profile.campaign.canResumeCampaign(id),
      onResume: (id: SaveSlotId) => this.resumeChosenRun(id),
    };
  }

  // После паузы поражения сначала отчёт. Старый прогресс без отчёта сразу открывает магазин.
  private openAfterDefeat(): void {
    if (this.profile.rules.endScreen === 'demo') {
      if (this.profile.progressShop.isEndScreenOpen()) {
        this.openDemoEnd();
        return;
      }
      this.openDefeatShop();
      return;
    }
    if (this.profile.progressShop.isReportOpen()) {
      this.openDefeatReport();
      return;
    }
    this.openDefeatShop();
  }

  private openDemoEnd(): void {
    this.cancelShopAutoBuy();
    this.defeatReport = true;
    this.defeatShop = false;
    this.prepareDefeatScreen();
    this.run.report.show(this.profile.progressShop.isVictory());
  }

  private openDefeatReport(): void {
    const report = this.profile.progressShop.defeatReport();
    if (!report) {
      this.openDefeatShop();
      return;
    }
    this.cancelShopAutoBuy();
    this.defeatReport = true;
    this.defeatShop = false;
    this.prepareDefeatScreen();
    this.run.report.show(defeatReportView(report));
  }

  // Магазин после гибели или победы в песочнице. Партия к этому моменту уже стёрта, здесь только окно очков.
  private openDefeatShop(): void {
    this.cancelShopAutoBuy();
    this.defeatReport = false;
    this.defeatShop = true;
    this.run.report.hide();
    this.prepareDefeatScreen();
    this.profile.progressShop.open(this.run.shop.purchases);
  }

  private prepareDefeatScreen(): void {
    this.run.hud.hideKeys();
    this.run.hud.closeBuildCard?.();
    this.run.hud.closeCombatInfo?.();
    this.run.hud.closeDifficultyDiff?.();
    this.closeLiveStats();
    this.closeSettings();
    this.run.music.stop();
    // Остальные звуки боя здесь уже не нужны. Взрыв базы этот вызов не обрывает.
    this.run.fx.stop();
    this.run.snapshot.stop();
    this.run.choice.hide();
    this.run.shop.dismiss();
    this.syncMode();
  }

  private closeReportToShop(): void {
    this.profile.progressShop.closeReport();
    this.openDefeatShop();
  }

  // Кнопка отчёта после гибели ведёт в магазин. У живой статистики та же кнопка только закрывает окно.
  private pressReport(): void {
    if (this.liveStats) {
      this.closeLiveStats();
      return;
    }
    this.closeReportToShop();
  }

  private dismissReport(): void {
    if (this.liveStats) {
      this.closeLiveStats();
    }
  }

  private toggleLiveStats(): void {
    if (!this.profile.rules.liveStats) {
      return;
    }
    if (this.liveStats) {
      this.closeLiveStats();
      return;
    }
    if (this.blocksPlay() || this.run.player.isGameOver) {
      return;
    }
    this.run.hud.hideKeys();
    this.run.hud.closeBuildCard?.();
    this.run.hud.closeCombatInfo?.();
    this.run.hud.closeDifficultyDiff?.();
    this.liveStats = true;
    this.run.report.show(
      defeatReportView(this.assembleReport(false, false, this.profile.campaign.progressSave.load()), true),
    );
    this.syncMode();
  }

  private closeLiveStats(): void {
    if (!this.liveStats) {
      return;
    }
    this.liveStats = false;
    this.run.report.hide();
    this.syncMode();
  }

  private applyReportLanguage(): void {
    if (!this.run.report.isOpen()) {
      return;
    }
    if (this.profile.rules.endScreen === 'demo') {
      this.run.report.applyLanguage();
      return;
    }
    if (this.liveStats) {
      this.run.report.applyLanguage(defeatReportView(this.assembleReport(false, false, this.profile.campaign.progressSave.load()), true));
      return;
    }
    const savedReport = this.profile.campaign.progressSave.load().defeatReport;
    if (savedReport) {
      this.run.report.applyLanguage(defeatReportView(savedReport));
    }
  }

  private assembleReport(
    victory: boolean,
    forfeit: boolean,
    progress: { recordWave: number; bestScore: number; previousRun: PreviousRunSave | null },
  ) {
    this.run.stats.markOwned({
      incendiary: this.run.specializations.owned().some((slot) => slot.id === 'incendiary'),
      crit: this.run.specializations.owned().some((slot) => slot.id === 'crit'),
      pierce: this.run.specializations.owned().some((slot) => slot.id === 'armorPiercing'),
      doubleShot: this.run.specializations.owned().some((slot) => slot.id === 'doubleShot'),
      cassette: this.run.specializations.owned().some((slot) => slot.id === 'cassette'),
      machineGun: this.run.shop.purchases.machineGun !== undefined,
    });
    return this.run.stats.buildReport({
      victory,
      forfeit,
      difficulty: isSandbox() ? 'sandbox' : storedCampaignSlot(),
      wave: this.profile.waves.wave,
      score: this.run.wallet.score,
      coins: this.run.wallet.getCoins(),
      hp: this.run.player.health,
      recordWave: progress.recordWave,
      bestScore: progress.bestScore,
      build: this.run.specializations.owned(),
      ownedAbilities: this.run.shop.purchases.ownedAbilities(),
      laserOwned: this.run.shop.purchases.laser !== undefined,
      previous: progress.previousRun,
    });
  }

  // Танк сборку не читает: после выбора, отказа, сброса и загрузки получает готовые идентификаторы.
  private syncTankLook(): void {
    this.run.player.tank?.setLook(tankLookIds(this.run.specializations.owned()));
  }

  private continueRun(saved: SavedRun | null): void {
    // Гибель уже случилась, а «В бой» игрок не нажал. Отчёт или магазин открывается снова.
    if (this.profile.progressShop.isAwaitingShop()) {
      this.profile.campaign.combatSave.clear();
      this.run.shop.syncTankStats();
      this.openAfterDefeat();
      return;
    }
    if (!saved) {
      this.run.shop.syncTankStats();
      this.syncTankLook();
      // Первая партия ещё без выбора. Волна ждёт строку, стирать пока нечего.
      if (!difficultyChosen()) {
        if (!this.profile.rules.pickDifficulty && this.profile.rules.lockSlot) {
          this.beginChosenRun(this.profile.rules.lockSlot);
          return;
        }
        this.run.difficulty.open((id) => this.beginChosenRun(id), undefined, this.difficultyPlay());
        return;
      }
      this.profile.waves.scheduleFirstWave();
      return;
    }

    if (saved.wave > this.profile.campaign.waveLimit) {
      this.run.shop.syncTankStats();
      this.syncTankLook();
      this.profile.waves.scheduleFirstWave();
      return;
    }
    this.run.snapshot.restore(saved);
    this.syncTankLook();
    if (saved.phase === 'shop') {
      this.profile.waves.resumeShop(saved.wave);
      this.showWaveResult();
      return;
    }
    this.profile.waves.resumeCombat(saved.wave, saved.spawned, saved.enemies);
    // Дебаг мог открыть выбор посреди волны. После загрузки снова те же карточки, если они ещё в текущем пуле.
    if (this.run.specializations.pending()) {
      this.presentSpecializationChoice();
    }
  }
}
