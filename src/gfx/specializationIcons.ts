// Знаки специализаций без подписи. Поле, магазин и выбор после босса только вызывают ключ.
import Phaser from 'phaser';
import type { SpecializationId } from '@/specializations/specializationIds';
import { setTextureFilter } from './textureFilter';

export const specializationIconSize = 32;

const KEYS: Record<SpecializationId, string> = {
  he: 'spec-he',
  armorPiercing: 'spec-armor-piercing',
  incendiary: 'spec-incendiary',
  doubleShot: 'spec-double-shot',
  crit: 'spec-crit',
  cassette: 'spec-cassette',
};

export function specializationIconKey(id: SpecializationId): string {
  return KEYS[id];
}

export function preloadSpecializationIcons(scene: Phaser.Scene): void {
  // Путь буквальный: singlefile-сборка подменяет его на data:.
  loadIcon(scene, KEYS.he, 'assets/ui/spec-he.png');
  loadIcon(scene, KEYS.armorPiercing, 'assets/ui/spec-armor-piercing.png');
  loadIcon(scene, KEYS.incendiary, 'assets/ui/spec-incendiary.png');
  loadIcon(scene, KEYS.doubleShot, 'assets/ui/spec-double-shot.png');
  loadIcon(scene, KEYS.crit, 'assets/ui/spec-crit.png');
  loadIcon(scene, KEYS.cassette, 'assets/ui/spec-cassette.png');
}

export function ensureSpecializationIcons(scene: Phaser.Scene): void {
  for (const key of Object.values(KEYS)) {
    if (!scene.textures.exists(key)) {
      continue;
    }
    setTextureFilter(scene.textures.get(key), Phaser.Textures.FilterMode.NEAREST);
  }
}

function loadIcon(scene: Phaser.Scene, key: string, path: string): void {
  if (scene.textures.exists(key)) {
    return;
  }
  scene.load.image(key, path);
}
