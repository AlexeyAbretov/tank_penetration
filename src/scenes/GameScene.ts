// Сцена выбирает переходы между режимами и задаёт порядок одного кадра.
import Phaser from 'phaser';
import { difficultyChosen, setDifficulty, type SaveSlotId } from '@/difficulty';
import { boom } from '@/gfx/boom';
import type { SavedRun } from '@/saves/CombatSave';
import { shopAutoBuyDelayMs } from '@/shops/wave/ShopController';
import { createRun, type GameProfile, type GameRun } from './createRun';
import { GAME_SCENE, MENU_SCENE } from './sceneKeys';

export class GameScene extends Phaser.Scene {
  private run!: GameRun;
  private settingsOpen = false;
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
    this.shopAutoTimer = undefined;
    this.waveShopTimer = undefined;
    this.run = createRun(this, this.profile, {
      syncMode: () => this.syncMode(),
      blocksPlay: () => this.blocksPlay(),
      openSettings: () => this.openSettings(),
      closeSettings: () => this.closeSettings(),
      askDifficulty: () => this.askDifficulty(),
      mainMenu: () => this.goToMainMenu(),
      continueAfterDefeat: () => this.continueAfterDefeat(),
      onWaveCleared: () => this.onWaveCleared(),
      cancelShopTimers: () => this.cancelShopTimers(),
      openShopAfterChoice: () => this.openShopAfterChoice(),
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
    this.continueRun(this.profile.campaign.combatSave.load());
    // Пока партия на экране, перезагрузка вкладки вернёт этот слот, а не меню.
    this.profile.campaign.holdRun();
    if (!this.run.result.finished) {
      this.run.snapshot.enable();
    }
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.onTabHidden, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cancelShopTimers();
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
    if (this.run.result.finished) {
      return;
    }

    // Живая статистика держит бой так же, как окно характеристик. Esc закрывает её раньше паузы.
    if (this.run.result.liveStats) {
      if (commands.pausePressed()) {
        this.run.result.closeLiveStats();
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
      this.run.choice.reset();
    }
    if (commands.openSpecializationChoicePressed()) {
      this.run.choice.openDebug();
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
    this.run.result.markOwned();
  }

  private attachPauses(): void {
    this.profile.pauses.attach(this, this.run.hud, this.input.keyboard ?? null, {
      // Магазин между волнами уже остановил поле. Пауза поверх карточек не нужна.
      canPause: () =>
        !this.run.difficulty.isOpen() &&
        !this.settingsOpen &&
        !this.run.hud.buildCardOpen?.() &&
        !this.run.hud.combatInfoOpen?.() &&
        !this.run.hud.difficultyDiffOpen?.() &&
        !this.run.result.liveStats &&
        !this.run.result.finished &&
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
    if (this.run.result.finished) {
      this.run.clock.setMode('defeat');
    } else if (this.holdDepth > 0) {
      this.run.clock.setMode('pause');
    } else if (this.settingsOpen) {
      this.run.clock.setMode('settings');
    } else if (this.run.hud.buildCardOpen?.()) {
      this.run.clock.setMode('build');
    } else if (this.run.hud.combatInfoOpen?.() || this.run.hud.difficultyDiffOpen?.() || this.run.result.liveStats) {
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
      this.run.result.liveStats ||
      this.run.result.finished
    );
  }

  private openSettings(): void {
    if (this.blocksPlay()) {
      return;
    }
    this.run.hud.closeBuildCard?.();
    this.run.hud.closeCombatInfo?.();
    this.run.hud.closeDifficultyDiff?.();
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
    if (this.run.result.finished) {
      return;
    }
    // Настройки уже держат бой. Плашку паузы не ставим: иначе по возврату вместо громкости «ПАУЗА».
    if (!this.settingsOpen) {
      this.profile.pauses.onHidden();
    }
    // Скрытая вкладка может не получить следующий кадр.
    this.run.snapshot.write();
  }

  private onWaveCleared(): void {
    // Уже в конце этого кадра снимок получит фазу shop. Только окно ждёт конца эффектов.
    this.run.stats.noteWaveCleared();
    this.waveShopTimer?.remove(false);
    const wait = Math.max(boom.goneMs, this.run.combat.nuclearCloudLeft(), this.run.combat.bomberBlastLeft());
    this.waveShopTimer = this.time.delayedCall(wait, () => {
      this.waveShopTimer = undefined;
      if (this.run.result.finished || this.run.shop.shopOpen || this.run.choice.isOpen()) {
        return;
      }
      this.run.snapshot.write();
      this.showWaveResult();
    });
  }

  private showWaveResult(): void {
    if (this.profile.campaign.isFinalWave(this.profile.waves.wave)) {
      this.run.result.finish('victory');
      return;
    }
    // После босса сначала выбор. Пока окно открыто, магазин и следующая волна ждут.
    if (this.run.choice.afterWave()) {
      return;
    }
    this.openShopAfterChoice();
  }

  private openShopAfterChoice(): void {
    this.run.shop.open();
    this.armShopAutoBuy();
  }

  private cancelShopTimers(): void {
    this.cancelShopAutoBuy();
    this.waveShopTimer?.remove(false);
    this.waveShopTimer = undefined;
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
      if (this.run.result.finished) {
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
    if (this.run.result.finished || this.time.paused) {
      return;
    }
    this.cancelShopTimers();
    this.run.choice.cancel();
    this.run.shop.dismiss();
  }

  // Сдача в дебаге: хп 0, очки в копилку, партия стёрта. Магазин ждёт взрыв, как при обычной гибели.
  private forfeitRun(): void {
    if (this.run.result.finished) {
      return;
    }
    this.profile.pauses.yieldAll();
    this.run.result.finish('forfeit');
    this.run.player.forfeit();
  }

  private onBaseHit(amount: number): boolean {
    if (this.run.player.isGameOver) {
      return true;
    }
    this.run.player.damage(amount);
    if (this.run.player.isGameOver) {
      this.run.result.finish('defeat');
      return true;
    }
    this.run.snapshot.request();
    return false;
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

  private continueRun(saved: SavedRun | null): void {
    if (this.run.result.restore()) {
      return;
    }
    if (!saved) {
      this.run.shop.syncTankStats();
      this.run.choice.syncTankLook();
      // Первая партия ещё без выбора. Волна ждёт строку, стирать пока нечего.
      if (!difficultyChosen()) {
        this.run.difficulty.open((id) => this.beginChosenRun(id), undefined, this.difficultyPlay());
        return;
      }
      this.profile.waves.scheduleFirstWave();
      return;
    }

    this.profile.waves.prepareResume(saved);
    if (saved.wave > this.profile.campaign.waveLimit) {
      this.run.shop.syncTankStats();
      this.run.choice.syncTankLook();
      this.profile.waves.scheduleFirstWave();
      return;
    }
    this.run.snapshot.restore(saved);
    this.run.choice.syncTankLook();
    if (saved.phase === 'shop') {
      this.profile.waves.resumeShop(saved.wave);
      this.showWaveResult();
      return;
    }
    this.profile.waves.resumeCombat(saved.wave, saved.spawned, saved.enemies);
    this.run.choice.restoreCombat();
  }
}
