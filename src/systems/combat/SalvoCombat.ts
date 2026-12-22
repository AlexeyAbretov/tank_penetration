// Залп РСЗО одного боя: откат и пуск ракет в случайные точки.
// Разрыв и урон по врагам считает бой: установка только сообщает точку падения.

import { RocketSalvo } from '@/entities/RocketSalvo';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from './combatBonuses';

export class SalvoCombat {
  private cooldown = 0;

  constructor(
    private readonly purchases: Readonly<WavePurchases>,
    private readonly bonuses: CombatBonuses,
    private readonly impact: (x: number, y: number) => void,
    private readonly live: () => boolean,
  ) {}

  // Раз в fireIntervalMs три ракеты в случайные точки. Сейчас это 5 с. Дуга и огонь в шахтах — у установки.
  tick(delta: number): void {
    const salvo = this.purchases.salvo;
    if (!salvo) {
      return;
    }
    this.cooldown = Math.max(0, this.cooldown - delta);
    if (this.cooldown > 0 || !this.live()) {
      return;
    }
    salvo.fire(RocketSalvo.impacts(this.bonuses.salvoRockets), (x, y) => this.impact(x, y));
    this.cooldown = RocketSalvo.shop.fireIntervalMs;
  }
}
