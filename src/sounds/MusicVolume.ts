// Громкость лупа волны и босса. Меню и бой читают одно число.

import { StoredVolume } from './StoredVolume';

export class MusicVolume extends StoredVolume {
  constructor() {
    super('tank-penetration-music:v1', 0.45);
  }
}
