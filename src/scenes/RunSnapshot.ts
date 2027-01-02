// Снимок одной партии объединяет изменения кадра и восстанавливает их в порядке зависимостей.
// Счётчики партии пишутся вместе со снимком и после загрузки продолжают тот же счёт.
import type Phaser from 'phaser';
import type { PlayerController } from '@/controllers/PlayerController';
import type { ShopController } from '@/shops/wave/ShopController';
import { ENEMY_HASTE, enemyHasteOf } from '@/gameConfig';
import { captureAbilityCooldowns, restoreAbilityCooldowns } from '@/saves/abilityCooldowns';
import type { CombatSave, SavedRun } from '@/saves/CombatSave';
import type { WaveManager } from '@/systems/waves/WaveManager';
import type { SpecializationBuild } from '@/specializations/SpecializationBuild';
import type { CombatPort } from '@/systems/combat/CombatPort';
import type { Landmarks } from '@/systems/combat/Landmarks';
import type { GameHud } from '@/ui/hud/GameHud';
import type { RunStats } from './RunStats';
import type { RunWallet } from './RunWallet';

type RunState = {
  registry: Phaser.Data.DataManager;
  player: PlayerController;
  shop: ShopController;
  combat: CombatPort;
  base?: { capture(): number; restore(count: number): void };
  ground?: { capture(): number[]; restore(saved: number[]): void };
  landmarks?: Pick<Landmarks, 'capture' | 'restore'>;
  waves: WaveManager;
  hud: GameHud;
  wallet: RunWallet;
  specializations: SpecializationBuild;
  stats?: RunStats;
};

export class RunSnapshot {
  private enabled = false;
  private pending = false;
  private elapsedMs = 0;

  constructor(private readonly store: CombatSave, private readonly state: RunState) {}

  restore(saved: SavedRun): void {
    const { wallet, player, shop, combat, registry, hud } = this.state;
    wallet.setBalance(saved.score, saved.coins);
    player.restoreHealth(saved.hp);
    // Пределы откатов зависят от уже восстановленных покупок.
    shop.restore(saved.shop);
    this.state.specializations.restore({
      specializations: saved.specializations,
      specializationChoice: saved.specializationChoice,
      specializationPool: saved.specializationPool,
      specializationAnsweredWave: saved.specializationAnsweredWave,
    });
    this.state.base?.restore(saved.baseCasings ?? 0);
    shop.syncTankStats();
    restoreAbilityCooldowns(combat.abilities, saved);
    combat.setFlameCooldown(saved.flameCooldownMs);
    combat.restoreMines(saved.plantedMines);
    this.state.ground?.restore(saved.ground ?? []);
    this.state.landmarks?.restore(saved.landmarks ?? {});
    combat.restoreFlameWall(saved.flameWall);
    const { stats, specializations } = this.state;
    if (stats) {
      stats.restore(saved.stats);
      // Старый снимок мог быть записан до первого боевого кадра после покупки.
      for (const slot of specializations.owned()) {
        stats.noteSpecialization(slot.id);
      }
      if (saved.shop.machineGun) {
        stats.noteMachineGun();
      }
    }
    registry.set(ENEMY_HASTE.key, saved.haste);
    hud.setHaste?.(saved.haste);
  }

  enable(): void {
    this.enabled = true;
  }

  // Между очисткой и restart() страница ещё может прислать pagehide.
  stop(): void {
    this.enabled = false;
    this.pending = false;
    this.elapsedMs = 0;
  }

  request(): void {
    this.pending = this.enabled;
  }

  advance(delta: number): void {
    this.elapsedMs += delta;
  }

  // Физика и таймеры могут нанести урон ещё до update, даже если пауза прервёт кадр.
  endFrame(): void {
    if (this.pending || this.elapsedMs >= 400) {
      this.write();
    }
  }

  readonly write = (): void => {
    this.pending = false;
    this.elapsedMs = 0;
    const { player, waves, wallet, registry, combat, shop } = this.state;
    if (!this.enabled || player.isGameOver) {
      return;
    }
    // До объявления первой волны снимок восстановился бы как пустой магазин.
    const wave = waves.capture();
    if (!wave) {
      return;
    }
    this.store.save({
      version: 1,
      score: wallet.score,
      coins: wallet.getCoins(),
      hp: player.health,
      haste: enemyHasteOf(registry),
      ...captureAbilityCooldowns(combat.abilities),
      flameCooldownMs: Math.round(combat.flameCooldown),
      flameWall: combat.captureFlameWall(),
      baseCasings: this.state.base?.capture(),
      ground: this.state.ground?.capture(),
      landmarks: this.state.landmarks?.capture(),
      plantedMines: combat.captureMines(),
      ...wave,
      shop: shop.capture(),
      ...this.state.specializations.capture(),
      stats: this.state.stats?.capture(),
    });
  };
}
