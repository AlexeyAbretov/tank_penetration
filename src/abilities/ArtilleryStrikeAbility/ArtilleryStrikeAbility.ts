// Каждый залп хранит свои метки до падения снарядов. Очистка поля отменяет все залпы.

import type Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { playArtilleryShot } from '@/sounds/BoomSounds';
import type { WavePurchases } from '@/shops/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import { calculateImpacts } from '@/utils';
import { cooldownFor } from '../Ability.utils';
import { AutoAbility } from '../BattleAbility';
import type { ArtilleryFlight, ArtilleryMark } from './ArtilleryStrikeAbility.types';
import { ArtilleryStrikeAbilityConfig } from './ArtilleryStrikeAbilityConfig';
import { ArtilleryStrikeAbilityEffects } from './ArtilleryStrikeAbilityEffects';

type ArtillerySpot = { x: number; y: number; mark: ArtilleryMark };

export class ArtilleryStrikeAbility extends AutoAbility {
  static readonly effects = new ArtilleryStrikeAbilityEffects(ArtilleryStrikeAbilityConfig);

  // Отступ от правого края холста. На поле 1280 это прежние 1160. Чаша не вылезает за кадр.
  static readonly rightInset = 120;

  // Полоса по вертикали. Левый край сюда не кладётся: его считает бой от проволоки и передаёт в залп.
  // Правый край читается в момент удара, иначе широкое окно оставляет правую часть поля без снарядов.
  static readonly field = {
    get maxX(): number {
      return GAME.width - ArtilleryStrikeAbility.rightInset;
    },
    minY: 160,
    maxY: 540,
  };

  private flights: ArtilleryFlight[] = [];
  private salvoTimers: Phaser.Time.TimerEvent[] = [];
  // Огни всех ещё летящих залпов. Новый залп старые не гасит: каждый тухнет в свой удар.
  private spots: ArtillerySpot[] = [];
  // Сброс отменяет залп, который ещё ждёт конца хлопка.
  private artilleryToken = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: Readonly<Pick<WavePurchases, 'artilleryOwned' | 'artilleryCooldownLevel'>>,
    private readonly bonuses: Pick<CombatBonuses, 'artilleryCooldownLevel' | 'artilleryShells'>,
    private readonly minX: () => number,
    private readonly onImpact: (x: number, y: number) => void,
  ) { super(); }

  get owned(): boolean {
    return this.purchases.artilleryOwned;
  }

  protected get durationMs(): number {
    return cooldownFor(this.purchases.artilleryCooldownLevel, this.bonuses.artilleryCooldownLevel, ArtilleryStrikeAbilityConfig);
  }

  // Сразу хлопок. Снаряды падают, когда он доиграл: пауза afterShotMs сейчас нулевая.
  protected launch(): void {
    this.startCooldown();
    const token = this.artilleryToken;
    const spots = this.armSpots();
    const armed = playArtilleryShot(this.scene, () => this.queueShells(token, spots));
    if (!armed) {
      this.queueShells(token, spots);
    }
  }

  private queueShells(token: number, spots: ArtillerySpot[]): void {
    if (token !== this.artilleryToken) {
      return;
    }
    const timer = this.scene.time.delayedCall(ArtilleryStrikeAbilityConfig.afterShotMs, () => {
      this.salvoTimers = this.salvoTimers.filter((item) => item !== timer);
      if (token !== this.artilleryToken) {
        return;
      }
      this.releaseShells(spots);
    });
    this.salvoTimers.push(timer);
  }

  // Огни этого залпа. Уже горящие от прошлого вызова не трогаем.
  private armSpots(): ArtillerySpot[] {
    const spots = calculateImpacts(
      this.bonuses.artilleryShells,
      this.minX(),
      ArtilleryStrikeAbilityConfig.blastRadius * 2,
      ArtilleryStrikeAbility.field).map((point) => ({
        x: point.x,
        y: point.y,
        mark: ArtilleryStrikeAbility.effects.mark(this.scene, point.x, point.y),
      }));

    this.spots.push(...spots);

    return spots;
  }

  private releaseShells(spots: ArtillerySpot[]): void {
    const gap = ArtilleryStrikeAbilityConfig.gapMs;
    spots.forEach((spot, index) => {
      const timer = this.scene.time.delayedCall(index * gap, () => {
        this.salvoTimers = this.salvoTimers.filter((item) => item !== timer);
        const flight = ArtilleryStrikeAbility.effects.drop(this.scene, spot.x, spot.y, () => {
          this.flights = this.flights.filter((item) => item !== flight);
          this.retireSpot(spot);
          ArtilleryStrikeAbility.effects.boom(this.scene, spot.x, spot.y);
          this.onImpact(spot.x, spot.y);
        });
        this.flights.push(flight);
      });
      this.salvoTimers.push(timer);
    });
  }

  private retireSpot(spot: ArtillerySpot): void {
    spot.mark.clear();
    this.spots = this.spots.filter((item) => item !== spot);
  }

  override cancel(): void {
    super.cancel();
    this.artilleryToken += 1;
    for (const timer of this.salvoTimers) {
      timer.remove(false);
    }
    this.salvoTimers = [];
    for (const flight of this.flights) {
      flight.cancel();
    }
    this.flights = [];
    for (const spot of this.spots) {
      spot.mark.clear();
    }
    this.spots = [];
  }
}
