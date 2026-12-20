// Базовое здоровье танка в дебаг-партии.
// Танк это число не читает: его берёт дебаг-игрок.
// Поле в настройках пишет число и зовёт слушателя только с кнопки «Готово».
// Потолок поля выше потолка покупки: магазин это поле не зажимает.
// Свой ключ, не ключ партии: «новая игра» стирает бой, а запас остаётся.

import { TankBaseHp } from './TankBaseHp';

export class TankDebugBaseHp extends TankBaseHp {
  private static readonly storageKey = 'tank-penetration-tank-hp:debug';
  protected static override readonly shopMax = 10_000;
  protected static override current = /* @__PURE__ */ this.readHp();
  protected static override onApply: ((hp: number) => void) | null = null;

  private static readHp(): number {
    const fallback = 500;
    try {
      const raw = localStorage.getItem(this.storageKey);
      const hp = Number(raw);
      return raw !== null && Number.isFinite(hp)
        ? Math.min(this.max, Math.max(this.min, Math.trunc(hp)))
        : fallback;
    } catch {
      return fallback;
    }
  }

  static override set(hp: number): void {
    const previous = this.current;
    super.set(hp);
    if (previous === this.current) {
      return;
    }
    try {
      localStorage.setItem(this.storageKey, String(this.current));
    } catch {
      // В приватном режиме запас действует до закрытия вкладки.
    }
  }

  // Старт и сброс оставляют запас из настроек. Покупка по-прежнему меняет его через set().
  static override syncProgress(_level: number): void {}
}
