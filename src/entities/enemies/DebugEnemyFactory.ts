// Отладочная фабрика меняет очередь, рост врагов и подписи здоровья.
import { EnemyHealthOverlay } from '@/debug/EnemyHealthOverlay';
import { t } from '@/locale';
import { debugAppearance, debugBoss, planDebugWave } from '@/systems/waves/planDebugWave';
import type { EnemySaveKind } from '@/types/EnemySave';
import type { SpawnContext } from '@/types/SpawnContext';
import { EnemyFactory, type EnemyKind } from './EnemyFactory';
import { EnemyUnit } from './EnemyUnit';

// Свой ключ, не ключ партии: «новая игра» стирает бой, а размер волны остаётся.
const WAVE_COUNT_KEY = 'tank-penetration-wave-count:debug';
const DEFAULT_REGULAR_COUNT = 3;
const REGULAR_MAX = 120;

export class DebugEnemyFactory extends EnemyFactory {
  // Потолок обычной волны. Поле в настройках выше не ставит.
  // Клавиша A останавливается здесь же и может перейти число из поля.
  // Ниже одного обычная волна не опускается: пустой выход сразу бы её закрыл.
  static readonly regularMax = REGULAR_MAX;
  private static regularCount = /* @__PURE__ */ readRegularCount();

  static regularCountOf(): number {
    return this.regularCount;
  }

  static setRegularCount(count: number): void {
    const whole = Math.trunc(count);
    if (!Number.isFinite(whole)) {
      return;
    }
    this.regularCount = Math.min(this.regularMax, Math.max(1, whole));
    writeRegularCount(this.regularCount);
  }

  // Пауза между выходами не сжимается: следующий круг такой же, как первый.
  static override spawnGap(_wave: number): number {
    return this.timing.spawnGap;
  }

  // Номера ознакомительных волн партии в дебаге заняты волнами круга.
  protected static override meetAt(_wave: number) {
    return null;
  }

  // Урон дрономатки и БТР считает сам номер волны круга, без сдвига партии на 40.
  protected static override statWave(wave: number): number {
    return wave;
  }

  static override isBossWave(wave: number): boolean {
    return debugBoss(wave) !== null;
  }

  protected static override meatGrinder(_wave: number): boolean {
    return false;
  }

  static override bossTitle(wave: number): string | null {
    return debugBoss(wave) === 'all' ? t().boss.all : super.bossTitle(wave);
  }

  protected static override roster(wave: number): EnemySaveKind[] {
    return planDebugWave(wave, this.regularCount, this.kinds.carrier.maxOnField);
  }

  // Клавиша A продолжает круг смешанной волны и после последнего места в очереди.
  protected static override kindAt(wave: number, index: number): EnemySaveKind {
    const units = this.roster(wave);
    return units[index % units.length] ?? 'assault';
  }

  // За пропущенное место платим столько же, сколько за вышедшего врага.
  static rewardAt(wave: number, index: number): { coins: number; score: number } {
    const kind = this.kinds[this.kindAt(wave, index)];
    return {
      coins: kind.coinReward,
      score: 'scoreReward' in kind ? kind.scoreReward : EnemyUnit.killScore,
    };
  }

  // Общий путь для очереди волны, восстановления из записи и десанта БТР.
  protected static override spawnUnit(kind: EnemyKind, ctx: SpawnContext, slot = 0, dropped = 0): EnemyUnit {
    const unit = super.spawnUnit(kind, ctx, slot, dropped);
    unit.attachHealthOverlay(new EnemyHealthOverlay(unit));
    return unit;
  }

  // pace из сохранения не нужен: ранг уже посчитан по номеру волны.
  // Текущее hp ставим поверх этого запаса, чтобы полоска помнила урон.
  // slot — место в очереди. Награда босса от места не зависит. Старое сохранение без места даёт 0.
  static override restore(
    kind: EnemySaveKind,
    ctx: SpawnContext,
    hp: number,
    _pace: number,
    slot = 0,
    dropped = 0,
  ): EnemyUnit {
    const unit = this.spawnUnit(this.kinds[kind], ctx, slot, dropped);
    unit.setHealth(hp);
    return unit;
  }

  // Дебют обычной партии здесь не при чём: стрелок выходит на 2-й волне, пикап на 3-й.
  // Ранг равен номеру волны, поэтому 7-я быстрее и толще 2-й.
  protected static override growthRank(wave: number, _debutWave: number): number {
    return Math.max(1, wave);
  }

  // Номер выхода у всех боссов одного круга общий.
  protected static override bossAppearance(wave: number): number {
    return debugAppearance(wave);
  }

  // В дебаге выход танка и дрономатки считает круги, а не десятки партии.
  protected static override tankShowing(wave: number): number {
    return this.bossAppearance(wave);
  }

  protected static override carrierShowing(wave: number): number {
    return this.bossAppearance(wave);
  }

  protected static override btrShowing(wave: number): number {
    return this.bossAppearance(wave);
  }
}

function readRegularCount(): number {
  try {
    const raw = localStorage.getItem(WAVE_COUNT_KEY);
    if (raw === null) {
      return DEFAULT_REGULAR_COUNT;
    }
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      return DEFAULT_REGULAR_COUNT;
    }
    return Math.min(REGULAR_MAX, Math.max(1, Math.trunc(value)));
  } catch {
    return DEFAULT_REGULAR_COUNT;
  }
}

function writeRegularCount(count: number): void {
  try {
    localStorage.setItem(WAVE_COUNT_KEY, String(count));
  } catch {
    // Приватный режим: число работает, пока открыта вкладка.
  }
}
