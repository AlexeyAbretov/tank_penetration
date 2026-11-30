// Собирает сцену до старта Phaser. В список сцен кладётся готовый объект:
// иначе движок вызовет конструктор без аргументов, и restart() поднимет пустую сцену.
// Дебаг-ветка стоит отдельно. В сборке для игроков и в подарочной isDebugRun() становится false,
// и дебаг-классы из бандла выпадают. Сборка build:html:debug оставляет эту ветку.

import type Phaser from 'phaser';
import { DebugPlayerController } from '../controllers/DebugPlayerController';
import { DebugEnemyFactory } from '../entities/DebugEnemyFactory';
import { EnemyFactory } from '../entities/EnemyFactory';
import { GAME, isDebugRun } from '../gameConfig';
import { BattleMusic } from '../sounds/BattleMusic';
import { DebugCombatSave } from '../saves/DebugCombatSave';
import { CombatSave } from '../saves/CombatSave';
import { ProgressSave } from '../saves/ProgressSave';
import { DebugQuietPause } from '../controllers/DebugQuietPause';
import { PauseStack } from '../controllers/PauseStack';
import { ScreenPause } from '../controllers/ScreenPause';
import { DebugProgressShopController } from '../controllers/DebugProgressShopController';
import { DebugShopController } from '../controllers/DebugShopController';
import { ProgressShopController } from '../controllers/ProgressShopController';
import { DebugWaveManager } from '../systems/DebugWaveManager';
import { WaveManager } from '../systems/WaveManager';
import { GameScene } from './GameScene';
import { DebugCombatSystem } from '../systems/DebugCombatSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { DebugGameHud } from '../ui/huds/DebugGameHud';
import { GameHud } from '../ui/huds/GameHud';
import { DebugSettingsPanel } from '../ui/settings/DebugSettingsPanel';
import { DebugShopPanel } from '../ui/shops/DebugShopPanel';
import { BootScene } from './BootScene';
import { MainMenuScene } from './MainMenuScene';
import { PreloadScene } from './PreloadScene';
import { createCombatSave } from '../saves/campaignResume';

export class GameSceneFactory {
  // Порядок важен: Phaser стартует первую сцену. Бой — готовый объект с зависимостями.
  static scenes(): Phaser.Scene[] {
    const Hud = isDebugRun() ? DebugGameHud : GameHud;
    return [new BootScene(), new PreloadScene(Hud), new MainMenuScene(createCombatSave()), GameSceneFactory.create()];
  }

  static create(): GameScene {
    if (isDebugRun()) {
      const enemies = DebugEnemyFactory;
      
      return new GameScene(
        new DebugCombatSave(),
        new DebugProgressShopController(),
        new DebugWaveManager(enemies, GAME),
        new BattleMusic(enemies),
        DebugGameHud,
        DebugCombatSystem,
        new PauseStack([new ScreenPause(), new DebugQuietPause()]),
        DebugSettingsPanel,
        DebugPlayerController,
        DebugShopPanel,
        DebugShopController,
      );
    }

    const enemies = EnemyFactory;

    return new GameScene(
      new CombatSave(),
      new ProgressShopController(new ProgressSave()),
      new WaveManager(enemies, GAME),
      new BattleMusic(enemies),
      GameHud,
      CombatSystem,
      new PauseStack([new ScreenPause()]),
    );
  }
}
