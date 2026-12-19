// Дебаг-игрок. Запас берёт из настройки, танк это число не читает.
// «Готово» в настройках меняет и полоску, и текущее здоровье.
import { EnemyDamageDebugAbility } from '@/abilities/EnemyDamageDebugAbility/EnemyDamageDebugAbility';
import { TankDebugBaseHp } from '@/entities/Tank/TankDebugBaseHp';
import { floatDamage } from '@/gfx/damageFloat';
import { PlayerController } from './PlayerController';

export class DebugPlayerController extends PlayerController {
  static override baseHp(): number {
    return TankDebugBaseHp.currentOf();
  }

  // Настройки пишут своё число. Обычный запас дебаг-танк не слушает.
  protected override watchBaseHp(): () => void {
    return TankDebugBaseHp.watch((hp) => this.setBaseHp(hp));
  }

  // Выключенный урон врагов не трогает полоску. Искры и взрывы остаются: их считает снаряд.
  override damage(amount: number): void {
    if (!EnemyDamageDebugAbility.isEnabled) {
      return;
    }

    super.damage(amount);
  }

  // Цифра над башней должна быть выше танка и его выхлопа.
  protected override onDamage(amount: number, lost: number): void {
    const top = this.tank.topPoint();
    floatDamage(this.tank.scene, top.x, top.y, amount, lost, 32);
  }
}
