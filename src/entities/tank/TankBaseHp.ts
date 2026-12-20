// Запас обычной партии вычисляется из уровня здоровья в прогрессе.

export class TankBaseHp {
  static readonly step = 10;
  protected static readonly shopMax: number = 500;
  static readonly minHp = 100;
  protected static current = this.minHp;
  protected static onApply: ((hp: number) => void) | null = null;

  static get min(): number {
    return this.minHp;
  }

  static get max(): number {
    return this.shopMax;
  }

  // Сколько покупок отделяют базу от потолка магазина.
  static get maxLevel(): number {
    return (TankBaseHp.shopMax - this.minHp) / TankBaseHp.step;
  }

  // Запас после level покупок. Уровень выше потолка число не поднимает.
  static hpForLevel(level: number): number {
    const steps = Math.min(TankBaseHp.maxLevel, Math.max(0, Math.round(level)));
    return this.minHp + steps * TankBaseHp.step;
  }

  static currentOf(): number {
    return this.current;
  }

  // Старт партии и сброс кампании применяют сохранённый уровень до создания полоски.
  static syncProgress(level: number): void {
    this.set(this.hpForLevel(level));
  }

  // Повтор того же числа не трогает танк: слушатель не зовётся и полоска не лечится.
  static set(hp: number): void {
    const whole = Math.trunc(hp);

    if (!Number.isFinite(whole)) {
      return;
    }

    const next = Math.min(this.max, Math.max(this.min, whole));
    if (next === this.current) {
      return;
    }

    this.current = next;
    this.onApply?.(next);
  }

  static watch(apply: (hp: number) => void): () => void {
    this.onApply = apply;
    return () => {
      if (this.onApply === apply) {
        this.onApply = null;
      }
    };
  }
}
