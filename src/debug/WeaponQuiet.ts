// Глушение стрельбы техники в дебаг-партии.
// Двойной щелчок пишет флаг. Бой читает его каждый кадр.
// Свой ключ, не ключ партии: «новая игра» стирает бой, а выключатели остаются.
// Пока ключа нет, вся техника стреляет.
// У танка круг из трёх шагов: сначала пулемёт, затем ещё пушка, затем оба снова стреляют.

const STORAGE_KEY = 'tank-penetration-weapon-quiet:debug';

const WEAPONS = ['tank', 'machineGun', 'laser', 'flame', 'salvo'] as const;

export type QuietWeapon = (typeof WEAPONS)[number];
export type ToggleWeapon = Exclude<QuietWeapon, 'tank' | 'machineGun'>;

export class WeaponQuiet {
  private static silenced = /* @__PURE__ */ readSilenced();

  static isQuiet(weapon: QuietWeapon): boolean {
    return this.silenced[weapon];
  }

  static toggle(weapon: ToggleWeapon): boolean {
    this.silenced[weapon] = !this.silenced[weapon];
    writeSilenced(this.silenced);
    return this.silenced[weapon];
  }

  // Первое двойное нажатие глушит пулемёт, второе ещё пушку, третье включает оба.
  static cycleTank(): void {
    if (!this.silenced.machineGun && !this.silenced.tank) {
      this.silenced.machineGun = true;
    } else if (this.silenced.machineGun && !this.silenced.tank) {
      this.silenced.tank = true;
    } else {
      this.silenced.tank = false;
      this.silenced.machineGun = false;
    }
    writeSilenced(this.silenced);
  }
}

function empty(): Record<QuietWeapon, boolean> {
  return { tank: false, machineGun: false, laser: false, flame: false, salvo: false };
}

function readSilenced(): Record<QuietWeapon, boolean> {
  const flags = empty();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return flags;
    }
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) {
      return flags;
    }
    const record = data as Record<string, unknown>;
    for (const weapon of WEAPONS) {
      flags[weapon] = record[weapon] === true;
    }
    // Старая запись глушила пушку и пулемёт одним флагом танка.
    if (record.machineGun !== true && record.machineGun !== false && flags.tank) {
      flags.machineGun = true;
    }
    return flags;
  } catch {
    return empty();
  }
}

function writeSilenced(flags: Record<QuietWeapon, boolean>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(flags));
  } catch {
    // Приватный режим: флаги работают, пока открыта вкладка.
  }
}
