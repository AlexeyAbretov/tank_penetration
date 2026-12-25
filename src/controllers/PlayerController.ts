// Танк игрока, здоровье базы и сценарий поражения.

import Phaser from 'phaser';
import { Tank } from '@/entities/tank/Tank';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import { tankBoom } from '@/gfx/tankBoom';
import type { GameHud } from '@/ui/hud/GameHud';
import type { TankDeath } from '@/sounds/TankDeath';

type DefeatDeps = {
  enemyShots: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  stopCombat: () => void;
  clearPlayerCombat: () => void;
};

export class PlayerController {
  // После того как спрайт взрыва базы уже погас, магазин ещё ждёт эту паузу.
  // Огонь и дым над обломками к этому моменту можно рассмотреть.
  static readonly defeatShopDelayMs = 2400;

  readonly tank: Tank;
  private hp: number;
  private baseHp: number;
  private gameOver = false;
  private unwatch = (): void => {};
  // Ожидание магазина после взрыва. SHUTDOWN снимает его, чтобы старая партия не открыла витрину.
  private defeatTimer?: Phaser.Time.TimerEvent;

  // Запас новой партии. Дебаг-наследник подставляет число из настроек.
  static baseHp(): number {
    return TankBaseHp.currentOf();
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hud: GameHud,
    private readonly defeatDeps: DefeatDeps,
    private readonly onDefeated: () => void,
    private readonly deathSound: TankDeath,
  ) {
    this.baseHp = (this.constructor as typeof PlayerController).baseHp();
    this.hp = this.baseHp;
    this.tank = new Tank(scene, Tank.spawn.x, Tank.spawn.y);
    this.unwatch = this.watchBaseHp();
    this.tank.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unwatch();
      this.defeatTimer?.remove(false);
      this.defeatTimer = undefined;
    });
  }

  // Покупка запаса меняет и полоску, и текущее здоровье. Дебаг слушает своё число.
  protected watchBaseHp(): () => void {
    return TankBaseHp.watch((hp) => this.setBaseHp(hp));
  }

  get isGameOver(): boolean {
    return this.gameOver;
  }

  get health(): number {
    return this.hp;
  }

  get healthRatio(): number {
    return this.hp / this.baseHp;
  }

  reset(): void {
    this.hp = this.baseHp;
    this.gameOver = false;
    this.hud.setHp(this.hp);
  }

  restoreHealth(hp: number): void {
    // Дробный остаток урона сложности сохраняем: округление снова подняло бы 0,6 до 1.
    this.hp = Math.min(this.baseHp, Math.max(0, hp));
    this.gameOver = false;
    this.hud.setHp(this.hp);
  }

  // Запас целиком: и потолок полоски, и текущее здоровье.
  protected setBaseHp(hp: number): void {
    this.baseHp = hp;
    this.hp = hp;
    this.hud.setMaxHp(hp);
    this.hud.setHp(this.hp);
  }

  tick(delta: number, aimX: number, aimY: number, aimSpeedDeg: number): void {
    this.tank.tick(delta);
    this.tank.aimAt(aimX, aimY, delta, aimSpeedDeg);
  }

  damage(amount: number): void {
    if (this.gameOver) {
      return;
    }
    const before = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    // Дробный множитель иногда оставляет хвост меньше тысячной. Такой запас уже ноль.
    if (this.hp < 1e-9) {
      this.hp = 0;
    }
    if (before > this.hp) {
      this.onDamage?.(amount, before - this.hp);
    }
    this.hud.setHp(this.hp);
    if (this.hp <= 0) {
      this.defeat();
    }
  }

  // Последнее попадание показываем до взрыва базы. При сдаче удара нет.
  protected onDamage?(amount: number, lost: number): void;

  // F в дебаге. Та же гибель: полоска на нуле, взрыв и та же пауза до магазина очков.
  forfeit(): void {
    if (this.gameOver) {
      return;
    }
    this.hp = 0;
    this.hud.setHp(this.hp);
    this.defeat();
  }

  private defeat(): void {
    this.gameOver = true;
    this.defeatDeps.stopCombat();
    this.defeatDeps.clearPlayerCombat();
    this.defeatDeps.enemyShots.clear(true, true);
    this.defeatDeps.enemies.getChildren().forEach((obj) => {
      (obj as Phaser.Physics.Arcade.Sprite).body?.stop();
    });
    this.deathSound.play();
    this.tank.die();
    this.scene.cameras.main.shake(680, 0.014);
    // Сначала доигрывает взрыв, затем пауза на разбитую позицию.
    this.defeatTimer = this.scene.time.delayedCall(
      tankBoom.goneMs + PlayerController.defeatShopDelayMs,
      () => {
        this.defeatTimer = undefined;
        this.onDefeated();
      },
    );
  }
}
