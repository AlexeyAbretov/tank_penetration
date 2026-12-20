// Иконка автонаведения. Покупка и выключатель живут в прогрессе, точку башне отдаёт бой.
// Картинка — assets/abilities/auto-aim-icon.png.

import { AbilityIconBase } from './AbilityIconBase';

export class AutoAimAbilityIcon extends AbilityIconBase {
  static override iconKey = 'auto-aim-icon';
  // Путь буквальный: singlefile-сборка подменяет его на data:.
  static override iconPath = 'assets/abilities/auto-aim-icon.png';
}
