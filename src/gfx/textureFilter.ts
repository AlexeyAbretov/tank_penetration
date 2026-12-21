// Режим фильтра текстуры. Повтор того же режима снова заливает картинку в GPU.

import type Phaser from 'phaser';

export function setTextureFilter(
  texture: Phaser.Textures.Texture,
  filter: Phaser.Textures.FilterMode,
): void {
  const sources = [
    ...(texture.source ?? []),
    ...(texture.dataSource ?? []),
  ];
  if (sources.length > 0 && sources.every((source) => source.scaleMode === filter)) {
    return;
  }
  texture.setFilter(filter);
}
