// Круг ЭМИ над лентой. Покупка открывает слот клавиши и эту иконку.

import { AbilityIconBase } from './AbilityIconBase';

export class EmpIcon extends AbilityIconBase {
  static readonly iconKey = 'emp-flash-icon';
  // Путь буквальный: singlefile-сборка подменяет его на data:.
  static readonly iconPath = 'assets/abilities/emp-flash-icon.png';
}
