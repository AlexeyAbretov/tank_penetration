// Гарантированный крит на время проверки. Обычная партия этот модуль не импортирует.
// Боевой шанс ранга не меняется: флаг только подменяет бросок в дебаг-бою.
export const GuaranteedCrit = {
  on: false,
  toggle(): boolean {
    this.on = !this.on;
    return this.on;
  },
};
