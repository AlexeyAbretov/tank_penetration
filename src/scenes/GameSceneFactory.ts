// Собирает сцену до старта Phaser. В список сцен кладётся готовый объект:
// иначе движок вызовет конструктор без аргументов, и restart() поднимет пустую сцену.
// Дебаг-ветка стоит отдельно. В сборке для игроков и в подарочной isDebugRun() становится false,
// и дебаг-классы из бандла выпадают. Сборка build:html:debug оставляет эту ветку.
// Демо — своя ветка: фабрика отдаёт правила партии, боевые классы режим сборки не читают.

import type Phaser from 'phaser';
import { PlayerController } from '@/controllers/PlayerController';
import { ShopController } from '@/shops/wave/ShopController';
import { DebugPlayerController } from '@/controllers/DebugPlayerController';
import { DebugEnemyFactory } from '@/entities/enemies/DebugEnemyFactory';
import { EnemyFactory } from '@/entities/enemies/EnemyFactory';
import { TankDebugBaseHp } from '@/entities/tank/TankDebugBaseHp';
import { GAME, isDebugRun, isDemoRun } from '@/gameConfig';
import { BattleEffects } from '@/sounds/BattleEffects';
import { BattleMusic } from '@/sounds/BattleMusic';
import { EffectsVolume } from '@/sounds/EffectsVolume';
import { MusicVolume } from '@/sounds/MusicVolume';
import { Campaign, campaignSlots } from '@/saves/campaignResume';
import { DebugCombatSave } from '@/saves/DebugCombatSave';
import { DebugProgressSave } from '@/saves/DebugProgressSave';
import { DemoCombatSave } from '@/saves/DemoCombatSave';
import { DemoProgressSave } from '@/saves/DemoProgressSave';
import { CombatSave } from '@/saves/CombatSave';
import { ProgressSave } from '@/saves/ProgressSave';
import { DebugQuietPause } from '@/controllers/DebugQuietPause';
import { PauseStack } from '@/controllers/PauseStack';
import { ScreenPause } from '@/controllers/ScreenPause';
import { DebugProgressShopController } from '@/shops/progress/DebugProgressShopController';
import { debugFieldGear } from '@/debug/debugFieldGear';
import { DebugShopController } from '@/shops/wave/DebugShopController';
import { ProgressShopController } from '@/shops/progress/ProgressShopController';
import { DebugWaveManager } from '@/systems/waves/DebugWaveManager';
import { SANDBOX_LAST_WAVE } from '@/systems/waves/planWave';
import { LAST_DEBUG_INTRO } from '@/systems/waves/planDebugWave';
import { WaveManager } from '@/systems/waves/WaveManager';
import { DebugCombatSystem } from '@/systems/combat/DebugCombatSystem';
import { CombatSystem } from '@/systems/combat/CombatSystem';
import { DebugGameHud } from '@/ui/hud/DebugGameHud';
import { DemoGameHud } from '@/ui/hud/DemoGameHud';
import { GameHud } from '@/ui/hud/GameHud';
import { DebugSettingsPanel } from '@/ui/settings/DebugSettingsPanel';
import { DebugShopPanel } from '@/ui/shops/DebugShopPanel';
import { SettingsPanel } from '@/ui/settings/SettingsPanel';
import { ShopPanel } from '@/ui/shops/ShopPanel';
import { setDifficulty } from '@/difficulty';
import { DebugRunCommands } from './DebugRunCommands';
import { RunCommands } from './RunCommands';
import { GameScene } from './GameScene';
import { BootScene } from './BootScene';
import { MainMenuScene } from './MainMenuScene';
import { PreloadScene } from './PreloadScene';
import { campaignRules, demoRules } from './runRules';

export class GameSceneFactory {
  // Порядок важен: Phaser стартует первую сцену. Бой — готовый объект с зависимостями.
  static scenes(): Phaser.Scene[] {
    const debug = isDebugRun();
    const demo = isDemoRun();
    if (demo) {
      setDifficulty('rookie');
    }
    const campaign = new Campaign(
      campaignSlots((id) => ({
        combatSave: debug ? new DebugCombatSave(id) : demo ? new DemoCombatSave(id) : new CombatSave(id),
        progressSave: debug ? new DebugProgressSave(id) : demo ? new DemoProgressSave(id) : new ProgressSave(id),
      }), demo ? ['rookie'] : undefined),
      debug
        ? () => (DebugEnemyFactory.likeGameWaves() ? SANDBOX_LAST_WAVE : LAST_DEBUG_INTRO)
        : SANDBOX_LAST_WAVE,
      debug ? TankDebugBaseHp : undefined,
      demo,
      demo ? 'rookie' : null,
    );
    if (demo) {
      campaign.resume('rookie');
    }
    const Hud = debug ? DebugGameHud : demo ? DemoGameHud : GameHud;
    const enemyWaves = debug ? DebugEnemyFactory : EnemyFactory;
    // Ползунки общие даже без localStorage. Клипы принадлежат одному запуску боя.
    const musicGain = new MusicVolume();
    const effectsGain = new EffectsVolume();
    const createAudio = (scene: Phaser.Scene) => ({
      music: new BattleMusic(scene, enemyWaves, musicGain),
      effects: new BattleEffects(scene, effectsGain),
    });
    const game = new GameScene({
      campaign, createAudio, Hud,
      progressShop: debug ? new DebugProgressShopController(campaign) : new ProgressShopController(campaign),
      waves: debug ? new DebugWaveManager(DebugEnemyFactory, GAME, wave => campaign.isFinalWave(wave)) : new WaveManager(EnemyFactory, GAME),
      pauses: new PauseStack(debug ? [new ScreenPause(), new DebugQuietPause()] : [new ScreenPause()]),
      Combat: debug ? DebugCombatSystem : CombatSystem,
      SettingsView: debug ? DebugSettingsPanel : SettingsPanel,
      Player: debug ? DebugPlayerController : PlayerController,
      ShopView: debug ? DebugShopPanel : ShopPanel,
      Shop: debug ? DebugShopController : ShopController,
      Commands: debug ? DebugRunCommands : RunCommands,
      fieldLook: debug ? debugFieldGear : undefined,
      rules: demo ? demoRules : campaignRules,
    });
    const menu = new MainMenuScene(campaign, musicGain, effectsGain, demo ? demoRules.lockSlot : null);
    return [new BootScene(), new PreloadScene(Hud, campaign), menu, game];
  }
}
