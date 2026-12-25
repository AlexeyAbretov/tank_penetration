// Очки и монеты принадлежат одной партии. Постоянные прибавки фиксируются при её запуске.
import { difficultyReward } from '@/difficulty';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import type { GameHud } from '@/ui/hud/GameHud';

export class RunWallet {
  score = 0;
  private coins = 0;

  constructor(
    private readonly hud: Pick<GameHud, 'setScore' | 'setCoins'>,
    private readonly bonuses: Pick<CombatBonuses, 'points' | 'coins'>,
    private readonly onReward: () => void,
    private readonly onGrant: () => void,
    // Непотраченные очки прошлых партий. HUD показывает их вместе с текущим заработком.
    private readonly bankedScore: () => number = () => 0,
  ) {}

  setBalance(score: number, coins: number): void {
    this.score = score;
    this.coins = coins;
    this.paintScore();
    this.hud.setCoins(coins);
  }

  private paintScore(): void {
    this.hud.setScore(this.score, this.score + this.bankedScore());
  }

  readonly reward = (coinReward: number, scoreReward: number): void => {
    this.setBalance(
      this.score + difficultyReward(scoreReward) + this.bonuses.points,
      this.coins + difficultyReward(coinReward) + this.bonuses.coins,
    );
    this.onReward();
  };

  getCoins(): number {
    return this.coins;
  }

  // После серии покупок магазин сам обновит счёт и запросит запись один раз.
  spendCoins(amount: number): boolean {
    // Дробная цена и дробный остаток награды могут чуть разойтись в двоичной дроби.
    if (this.coins + 1e-9 < amount) {
      return false;
    }
    this.coins -= amount;
    if (this.coins < 1e-9) {
      this.coins = 0;
    }
    return true;
  }

  addCoins(amount: number): void {
    this.coins += Math.max(0, Math.round(amount));
    this.hud.setCoins(this.coins);
    this.onGrant();
  }
}
