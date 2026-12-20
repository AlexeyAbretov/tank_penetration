// Смещение от крепления оружия в пикселях поля. На текстуре положительный X направлен назад.
export function weaponOffset(
  rotation: number,
  localX: number,
  localY: number,
  scale: number,
): { x: number; y: number } {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return {
    x: (localX * cos - localY * sin) * scale,
    y: (localX * sin + localY * cos) * scale,
  };
}
