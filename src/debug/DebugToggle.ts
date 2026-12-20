// Каждый переключатель дебага переживает «Новую игру» под своим ключом.
export class DebugToggle {
  private enabled = true;

  constructor(private readonly storageKey: string) {
    try {
      this.enabled = localStorage.getItem(storageKey) !== '0';
    } catch {
      // Без доступа к настройкам действуют значения первого запуска.
    }
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(this.storageKey, this.enabled ? '1' : '0');
    } catch {
      // При запрете записи выбор действует до перезагрузки страницы.
    }
    return this.enabled;
  }
}
