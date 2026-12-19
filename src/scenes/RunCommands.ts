// Команды одной партии связывают клавиши и HUD с боем и переключателями прогресса.
import Phaser from 'phaser';
import { ABILITY_IDS, AUTO_APPLY_IDS, type AutoApplyId } from '@/abilities/Ability.definitions';
import type { ProgressShopController } from '@/controllers/ProgressShopController';
import type { CombatPort } from '@/systems/combat/CombatPort';
import type { GameHud } from '@/ui/huds/GameHud';

export type CommandActions = {
  blocksPlay(): boolean;
  cycleHaste(): void;
  openSettings(): void;
  askDifficulty(): void;
  mainMenu(): void;
  autoShopChanged(): void;
  forfeit(): void;
  restartWave(): void;
};

export type CommandBindings = {
  scene: Phaser.Scene;
  hud: GameHud;
  combat: CombatPort;
  progress: ProgressShopController;
  actions: CommandActions;
};

export class RunCommands {
  private readonly hud: GameHud;
  private readonly combat: CombatPort;
  private readonly progress: ProgressShopController;
  private readonly hasteKey?: Phaser.Input.Keyboard.Key;
  private readonly hasteNumpad?: Phaser.Input.Keyboard.Key;
  private readonly pauseKey?: Phaser.Input.Keyboard.Key;

  constructor({ scene, hud, combat, progress, actions }: CommandBindings) {
    this.hud = hud;
    this.combat = combat;
    this.progress = progress;
    const keyboard = scene.input.keyboard;
    const codes = Phaser.Input.Keyboard.KeyCodes;
    this.hasteKey = keyboard?.addKey(codes.PLUS);
    this.hasteNumpad = keyboard?.addKey(codes.NUMPAD_ADD);
    this.pauseKey = keyboard?.addKey(codes.ESC);

    hud.onHasteCycle(actions.cycleHaste);
    hud.onSettings(actions.openSettings);
    hud.pauseScreen.onNewGame(actions.askDifficulty);
    hud.pauseScreen.onMainMenu(actions.mainMenu);

    const row = hud.abilityRow;
    for (const id of ABILITY_IDS) {
      row.onAbility(id, () => {
        if (!actions.blocksPlay()) {
          combat.abilities.request(id);
        }
      });
    }
    for (const id of AUTO_APPLY_IDS) {
      row.onAutoApply(id, () => {
        if (actions.blocksPlay()) {
          return;
        }
        progress.toggleAutoApply(id);
        combat.abilities.setAuto(id, progress.autoApplyEnabled(id));
        this.paintAutoApply(id);
      });
    }
    row.autoFire.onClick(() => {
      if (!actions.blocksPlay()) {
        progress.toggleAutoFire();
        this.syncAutoFire();
      }
    });
    row.autoAim.onClick(() => {
      if (!actions.blocksPlay()) {
        progress.toggleAutoAim();
        row.autoAim.set(progress.autoAimOwned(), progress.autoAimEnabled());
      }
    });
    row.autoShop.onClick(() => {
      if (!actions.blocksPlay()) {
        progress.toggleAutoShop();
        row.autoShop.set(progress.autoShopOwned(), progress.autoShopEnabled());
        actions.autoShopChanged();
      }
    });

    hud.setAutoFireMode(progress.autoFireEnabled());
    this.syncToggles();
    this.applyAuto();
  }

  hastePressed(): boolean {
    const down = (key?: Phaser.Input.Keyboard.Key) => !!key && Phaser.Input.Keyboard.JustDown(key);
    return down(this.hasteKey) || down(this.hasteNumpad);
  }

  pausePressed(): boolean {
    return !!this.pauseKey && Phaser.Input.Keyboard.JustDown(this.pauseKey);
  }

  forfeitPressed(): boolean {
    return false;
  }

  // Перед шагом боя читаем положение выключателей, после шага рисуем уже новый остаток.
  applyAuto(): void {
    for (const id of AUTO_APPLY_IDS) {
      this.combat.abilities.setAuto(id, this.progress.autoApplyEnabled(id));
    }
  }

  paintAbilities(): void {
    for (const id of ABILITY_IDS) {
      const { owned, remainingMs, durationMs } = this.combat.abilities.status(id);
      this.hud.abilityRow.setAbility(id, owned, remainingMs, durationMs);
    }
    for (const id of AUTO_APPLY_IDS) {
      this.paintAutoApply(id);
    }
    this.syncToggles();
  }

  private paintAutoApply(id: AutoApplyId): void {
    this.hud.abilityRow.setAutoApply(id, this.progress.autoApplyOwned(id), this.progress.autoApplyEnabled(id));
  }

  private syncToggles(): void {
    const { abilityRow } = this.hud;
    abilityRow.autoAim.set(this.progress.autoAimOwned(), this.progress.autoAimEnabled());
    abilityRow.autoShop.set(this.progress.autoShopOwned(), this.progress.autoShopEnabled());
    this.syncAutoFire();
  }

  syncAutoFire(): void {
    const enabled = this.progress.autoFireEnabled();
    this.hud.abilityRow.autoFire.set(this.progress.autoFireOwned(), enabled);
    this.combat.setAutoFire(enabled);
  }
}
