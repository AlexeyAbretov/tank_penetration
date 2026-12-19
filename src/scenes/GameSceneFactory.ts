// Собирает сцену до старта Phaser. В список сцен кладётся готовый объект:
// иначе движок вызовет конструктор без аргументов, и restart() поднимет пустую сцену.
// Дебаг-ветка стоит отдельно. В сборке для игроков и в подарочной isDebugRun() становится false,
// и дебаг-классы из бандла выпадают. Сборка build:html:debug оставляет эту ветку.

import type Phaser from 'phaser';
import { DebugPlayerController } from '@/controllers/DebugPlayerController';
import { DebugEnemyFactory } from '@/entities/DebugEnemyFactory';
import { EnemyFactory } from '@/entities/EnemyFactory';
import { TankDebugBaseHp } from '@/entities/Tank/TankDebugBaseHp';
import { GAME, isDebugRun } from '@/gameConfig';
import { BattleEffects } from '@/sounds/BattleEffects';
import { BattleMusic } from '@/sounds/BattleMusic';
import { EffectsVolume } from '@/sounds/EffectsVolume';
import { MusicVolume } from '@/sounds/MusicVolume';
import { Campaign } from '@/saves/campaignResume';
import { DebugCombatSave } from '@/saves/DebugCombatSave';
import { DebugProgressSave } from '@/saves/DebugProgressSave';
import { CombatSave } from '@/saves/CombatSave';
import { ProgressSave } from '@/saves/ProgressSave';
import { DebugQuietPause } from '@/controllers/DebugQuietPause';
import { PauseStack } from '@/controllers/PauseStack';
import { ScreenPause } from '@/controllers/ScreenPause';
import { DebugProgressShopController } from '@/controllers/DebugProgressShopController';
import { DebugShopController } from '@/controllers/DebugShopController';
import { ProgressShopController } from '@/controllers/ProgressShopController';
import { DebugWaveManager } from '@/systems/DebugWaveManager';
import { WaveManager } from '@/systems/WaveManager';
import { DebugCombatSystem } from '@/systems/DebugCombatSystem';
import { CombatSystem } from '@/systems/CombatSystem';
import { DebugGameHud } from '@/ui/huds/DebugGameHud';
import { GameHud } from '@/ui/huds/GameHud';
import { DebugSettingsPanel } from '@/ui/settings/DebugSettingsPanel';
import { DebugShopPanel } from '@/ui/shops/DebugShopPanel';
import { GameScene } from './GameScene';
import { BootScene } from './BootScene';
import { MainMenuScene } from './MainMenuScene';
import { PreloadScene } from './PreloadScene';

export class GameSceneFactory {
  // Порядок важен: Phaser стартует первую сцену. Бой — готовый объект с зависимостями.
  static scenes(): Phaser.Scene[] {
    const debug = isDebugRun();
    const campaign = debug
      ? new Campaign(new DebugCombatSave(), new DebugProgressSave(), TankDebugBaseHp)
      : new Campaign(new CombatSave(), new ProgressSave());
    const Hud = debug ? DebugGameHud : GameHud;
    const enemies = debug ? DebugEnemyFactory : EnemyFactory;
    // Ползунки общие даже без localStorage. Клипы принадлежат одному запуску боя.
    const musicGain = new MusicVolume();
    const effectsGain = new EffectsVolume();
    const createAudio = (scene: Phaser.Scene) => ({
      music: new BattleMusic(scene, enemies, musicGain),
      effects: new BattleEffects(scene, effectsGain),
    });
    let game: GameScene;
    if (debug) {
      game = new GameScene(
        campaign,
        new DebugProgressShopController(campaign),
        new DebugWaveManager(enemies, GAME),
        createAudio,
        Hud,
        DebugCombatSystem,
        new PauseStack([new ScreenPause(), new DebugQuietPause()]),
        DebugSettingsPanel,
        DebugPlayerController,
        DebugShopPanel,
        DebugShopController,
      );
    } else {
      game = new GameScene(
        campaign,
        new ProgressShopController(campaign),
        new WaveManager(enemies, GAME),
        createAudio,
        Hud,
        CombatSystem,
        new PauseStack([new ScreenPause()]),
      );
    }
    const menu = new MainMenuScene(campaign, musicGain, effectsGain);
    return [new BootScene(), new PreloadScene(Hud), menu, game];
  }
}
