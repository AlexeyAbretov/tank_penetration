// Иконка вызова артиллерии на ленте способностей.

import { AbilityIconBase } from './AbilityIconBase';

export class ArtilleryIcon extends AbilityIconBase {
  static readonly iconKey = 'artillery-icon';
  // Путь буквальный: singlefile-сборка подменяет его на data:.
  static readonly iconPath = 'assets/abilities/artillery-icon.png';
}
