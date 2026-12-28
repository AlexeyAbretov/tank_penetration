// При каждом create() собирает объекты партии и связывает их с общими для кампании службами.
import Phaser from 'phaser';
import { BattleClock } from '@/controllers/BattleClock';
import { FocusPause } from '@/controllers/FocusPause';
import type { PauseStack } from '@/controllers/PauseStack';
import type { PlayerController } from '@/controllers/PlayerController';
import type { ProgressShopController } from '@/shops/progress/ProgressShopController';
import type { ShopController } from '@/shops/wave/ShopController';
import type { EnemyShot } from '@/entities/projectiles/EnemyShot';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { Tank } from '@/entities/tank/Tank';
import { ENEMY_HASTE, GAME, enemyHasteOf } from '@/gameConfig';
import { isSandbox } from '@/difficulty';
import { createBaseDecor } from '@/gfx/baseDecor';
import { createBattlefield } from '@/gfx/battlefield';
import { createFieldStages } from '@/gfx/fieldStages';
import { createGroundMarks } from '@/gfx/groundMarks';
import { createLandmarkLayer } from '@/gfx/landmarkLayer';
import { ensureGameTextures } from '@/gfx/ensureGameTextures';
import { createAmbientEmbers } from '@/gfx/particles';
import { onLanguage } from '@/locale';
import type { Campaign } from '@/saves/campaignResume';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import { SpecializationBuild } from '@/specializations/specializationBuild';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { BattleMusic } from '@/sounds/BattleMusic';
import { combatBonuses, type CombatBonuses } from '@/systems/combat/combatBonuses';
import { ProjectileSystem } from '@/systems/combat/ProjectileSystem';
import type { WaveManager } from '@/systems/waves/WaveManager';
import type { CombatCallbacks } from '@/systems/combat/CombatCallbacks';
import type { CombatPort } from '@/systems/combat/CombatPort';
import { DefeatReportPanel } from '@/ui/DefeatReportPanel';
import { DemoEndPanel } from '@/ui/DemoEndPanel';
import { DifficultyPanel } from '@/ui/difficulty/DifficultyPanel';
import type { GameHud } from '@/ui/hud/GameHud';
import type { SettingsPanel } from '@/ui/settings/SettingsPanel';
import type { ShopPanel } from '@/ui/shops/ShopPanel';
import { SpecializationChoicePanel } from '@/ui/SpecializationChoicePanel';
import type { CommandActions, RunCommands } from './RunCommands';
import type { RunRules } from './runRules';
import { RunSnapshot } from './RunSnapshot';
import { RunStats } from './RunStats';
import { RunWallet } from './RunWallet';

export type GameProfile = {
  campaign: Campaign;
  progressShop: ProgressShopController;
  waves: WaveManager;
  createAudio: (scene: Phaser.Scene) => { music: BattleMusic; effects: BattleEffects };
  Hud: typeof GameHud;
  Combat: new (
    scene: Phaser.Scene,
    tank: Tank,
    enemies: Phaser.Physics.Arcade.Group,
    purchases: Readonly<WavePurchases>,
    bonuses: CombatBonuses,
    enemyShots: Phaser.Physics.Arcade.Group,
    callbacks: CombatCallbacks,
    effects: BattleEffects,
    specializations?: SpecializationBuild,
  ) => CombatPort;
  pauses: PauseStack;
  SettingsView: typeof SettingsPanel;
  Player: typeof PlayerController;
  ShopView: typeof ShopPanel;
  Shop: typeof ShopController;
  Commands: typeof RunCommands;
  // Только дебаг. Поле читает эти флаги вместо покупок, магазин их не видит.
  fieldLook?(purchases: Readonly<WavePurchases>): {
    machineGunOwned: boolean;
    wireOwned: boolean;
    flameOwned: boolean;
    laserOwned: boolean;
    salvoOwned: boolean;
  };
  rules: RunRules;
};

type RunActions = CommandActions & {
  syncMode(): void;
  closeSettings(): void;
  openDefeatShop(): void;
  continueAfterDefeat(): void;
  openWaveShop(): void;
  nextWave(): void;
  onBaseHit(amount: number): void;
  applyChoiceLanguage(): void;
  closeReportToShop(): void;
  pressReport(): void;
  dismissReport(): void;
  applyReportLanguage(): void;
};

export type RunEndScreen = {
  hide(): void;
  isOpen(): boolean;
  layout(): void;
  applyLanguage(view?: unknown): void;
  show(view: unknown, live?: boolean): void;
};

export type GameRun = ReturnType<typeof createRun>;

export function createRun(scene: Phaser.Scene, profile: GameProfile, actions: RunActions) {
  const { campaign, progressShop, waves, Hud, Player, Shop, ShopView, Combat, Commands } = profile;
  ensureGameTextures(scene);
  scene.registry.set(ENEMY_HASTE.key, 1);
  // Полоска и игрок должны получить один и тот же запас уже с учётом прогресса.
  campaign.syncHp();
  const bonuses = combatBonuses(campaign.progressSave.load());
  const field = createBattlefield(scene, GAME.width);
  const layer = createLandmarkLayer(scene, isSandbox());
  const landmarks = layer?.landmarks;
  const ground = createGroundMarks(scene, isSandbox());
  createAmbientEmbers(scene);
  scene.input.mouse?.disableContextMenu();
  const enemyShots = scene.physics.add.group();
  const enemies = scene.physics.add.group();

  const hud = new Hud(scene, GAME, Player.baseHp());
  hud.bindFieldStages(createFieldStages(scene, isSandbox() || !profile.rules.fieldStages));
  const difficulty = new DifficultyPanel(scene, GAME);
  const choice = new SpecializationChoicePanel(scene, GAME);
  const report = profile.rules.endScreen === 'demo'
    ? new DemoEndPanel(scene, { press: () => actions.pressReport() }, GAME)
    : new DefeatReportPanel(scene, {
      press: () => actions.pressReport(),
      dismiss: () => actions.dismissReport(),
    }, GAME);
  progressShop.bind(scene, actions.continueAfterDefeat, actions.askDifficulty, () => commands.syncAutoFire());
  hud.setHaste?.(1);

  const { music, effects: fx } = profile.createAudio(scene);
  const clock = new BattleClock(scene, music, fx);
  const player = new Player(scene, hud, {
    enemyShots, enemies,
    stopCombat: actions.syncMode,
    clearPlayerCombat: () => {
      combat.clearProjectiles();
      combat.wreckGear();
      base?.ruin();
    },
  }, actions.openDefeatShop, fx.tankDeath);
  player.reset();

  // Покупка и досыпка монет пишутся сразу. Награды за всех убитых за кадр попадут в один снимок.
  const save = (): void => snapshot.write();
  const requestSave = (): void => snapshot.request();
  const wallet = new RunWallet(hud, bonuses, requestSave, save, () => campaign.progressSave.load().score);
  // Старт новой партии сразу рисует ноль и запас прогресса.
  wallet.setBalance(0, 0);
  const specializations = new SpecializationBuild();
  const stats = new RunStats();
  const shop = new Shop(scene, hud, player.tank, wallet, bonuses, actions.nextWave, () => {
    base?.sync();
    save();
  }, actions.syncMode, ShopView, () => waves.nextShopBrief(), specializations);
  const base = createBaseDecor(scene, isSandbox(), profile.fieldLook?.(shop.purchases) ?? shop.purchases);
  const combat = new Combat(scene, player.tank, enemies, shop.purchases, bonuses, enemyShots,
    { onKill: wallet.reward, onBaseHit: actions.onBaseHit, baseHealthRatio: () => player.healthRatio,
      onTankShot: base?.shot, markGround: ground?.mark, onFieldImpact: landmarks?.impact, stats }, fx,
    specializations);
  const snapshot = new RunSnapshot(campaign.combatSave, {
    registry: scene.registry, wallet, player, shop, combat, waves, hud, ground, base, landmarks,
    specializations, stats,
  });
  const settings = createSettings(scene, profile.SettingsView, music, fx, actions.closeSettings);
  const commands = new Commands({ scene, hud, combat, progress: progressShop, actions });
  waves.bind(
    scene, enemies, enemyShots, Tank.aimPoint(), () => player.isGameOver || progressShop.isAwaitingShop(),
    actions.openWaveShop, requestSave,
    (wave, banner) => {
      hud.setWave(wave);
      if (banner) {
        hud.showWaveBanner(wave, banner.boss, banner.title);
      }
      music.playForWave(wave);
    },
    wallet.reward,
  );
  const projectiles = new ProjectileSystem(
    scene, player.tank, enemyShots, bonuses.absorbChance, actions.onBaseHit, fx,
    () => combat.shieldFace(), y => combat.shieldGlint(y), stats,
  );
  applyCameraFx(scene);

  function cycleHaste(): void {
    const current = enemyHasteOf(scene.registry);
    const next = current >= ENEMY_HASTE.max ? 1 : current + 1;
    scene.registry.set(ENEMY_HASTE.key, next);
    hud.setHaste?.(next);
    snapshot.request();
    for (const unit of enemies.getChildren() as EnemyUnit[]) {
      if (unit.active) {
        unit.syncPace();
      }
    }
    for (const shot of enemyShots.getChildren() as EnemyShot[]) {
      if (shot.active) {
        shot.syncPace();
      }
    }
  }

  let fieldWidth = GAME.width;
  function layout(): void {
    const previous = fieldWidth;
    fieldWidth = GAME.width;
    field.resize(fieldWidth);
    hud.layout();
    difficulty.layout();
    choice.layout();
    report.layout();
    settings.layout();
    shop.panel.place();
    progressShop.layout();
    combat.pullMines();
    combat.pullField(previous);
  }

  const stopLanguage = onLanguage(() => {
    hud.applyLanguage();
    difficulty.applyLanguage();
    settings.applyLanguage();
    shop.applyLanguage();
    progressShop.applyLanguage();
    actions.applyChoiceLanguage();
    actions.applyReportLanguage();
  });
  scene.scale.on(Phaser.Scale.Events.RESIZE, layout);
  // Настройки держат кадр боя, а декор должен смениться сразу после скрытия покупок.
  const syncDecor = (): void => {
    base?.sync();
  };
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, syncDecor);
  window.addEventListener('pagehide', snapshot.write);
  window.addEventListener('beforeunload', snapshot.write);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    stopLanguage();
    scene.scale.off(Phaser.Scale.Events.RESIZE, layout);
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, syncDecor);
    window.removeEventListener('pagehide', snapshot.write);
    window.removeEventListener('beforeunload', snapshot.write);
    snapshot.stop();
    ground?.destroy();
    layer?.destroy();
    base?.destroy();
    clock.shutdown();
    music.destroy();
    fx.destroy();
  });

  return {
    hud, player, combat, projectiles, shop, settings, difficulty, clock, music, fx,
    commands, snapshot, wallet, cycleHaste, specializations, choice, stats,
    report: report as RunEndScreen,
  };
}

function createSettings(
  scene: Phaser.Scene,
  View: typeof SettingsPanel,
  music: BattleMusic,
  effects: BattleEffects,
  close: () => void,
): SettingsPanel {
  let previewAt = 0;
  const settings = new View(scene, GAME, level => music.setVolume(level), level => {
    effects.setVolume(level);
    // Во время перетаскивания ползунка даём предыдущему удару прозвучать.
    const now = performance.now();
    if (now - previewAt >= 180) {
      previewAt = now;
      effects.impacts.play();
    }
  }, on => FocusPause.setEnabled(on), close);
  settings.setMusic(music.volume);
  settings.setEffects(effects.volume);
  settings.setFocusPause(FocusPause.enabled);
  return settings;
}

function applyCameraFx(scene: Phaser.Scene): void {
  const camera = scene.cameras.main;
  try {
    camera.filters.internal.addVignette(0.5, 0.5, 0.85, 0.18);
  } catch {
    // Виньетка необязательна.
  }
  try {
    Phaser.Actions.AddEffectBloom(camera, {
      threshold: 0.62,
      blurRadius: 1.2,
      blurSteps: 3,
    });
  } catch {
    // Bloom необязателен.
  }
}
