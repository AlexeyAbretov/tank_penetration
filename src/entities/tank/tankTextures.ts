// Предзагрузка картинок танка, фильтры и текстуры свечения снаряда и луча.
import Phaser from 'phaser';
import { bake } from '@/gfx/bake';
import { SHELL_FRAME, SHELL_PAINT, type ShellPaint } from '@/gfx/looks';
import { setTextureFilter } from '@/gfx/textureFilter';
import { critBeamBakePx, critLook } from './tankGeometry';

export const critBeamKey = 'tank-crit-beam';

// Пути в public/. Строки буквальные: singlefile-сборка подменяет их на data:.
const images = {
  'tank-hull': 'assets/tank/tank-hull.png',
  'tank-turret': 'assets/tank/tank-turret.png',
  'tank-gun': 'assets/tank/tank-gun.png',
  'tank-wreck': 'assets/tank/tank-wreck.png',
  'tank-crit-barrel': 'assets/tank/tank-crit-barrel.png',
  'tank-crit-designator': 'assets/tank/tank-crit-designator.png',
  'tank-double-shot-barrel': 'assets/tank/tank-double-shot-barrel.png',
  'tank-cassette-barrel': 'assets/tank/tank-cassette-barrel.png',
  'tank-he-barrel': 'assets/tank/tank-he-barrel.png',
  'tank-ap-barrel': 'assets/tank/tank-ap-barrel.png',
  'tank-incendiary-barrel': 'assets/tank/tank-incendiary-barrel.png',
  'tank-incendiary-cans': 'assets/tank/tank-incendiary-cans.png',
  'tank-incendiary-stripe': 'assets/tank/tank-incendiary-stripe.png',
  'tank-he-mark': 'assets/tank/tank-he-mark.png',
  'tank-ap-mark': 'assets/tank/tank-ap-mark.png',
  'tank-shell': 'assets/tank/tank-shell.png',
  'tank-shell-crit': 'assets/tank/tank-shell-crit.png',
  'tank-shell-fire': 'assets/tank/tank-shell-fire.png',
  'tank-shell-he': 'assets/tank/tank-shell-he.png',
  'tank-shell-ap': 'assets/tank/tank-shell-ap.png',
  'tank-shell-cassette': 'assets/tank/tank-shell-cassette.png',
} as const;

export function preload(scene: Phaser.Scene): void {
  for (const [key, path] of Object.entries(images)) {
    scene.load.image(key, path);
  }
}

// Свечение печётся здесь. Болванка уже лежит файлом. Корпус, башня, ствол и обломки — ближайший пиксель, чтобы поворот не мылил.
export function ensureTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('shell')) {
    createShell(scene);
  }
  ensureCritBeam(scene);
  for (const key of Object.keys(images)) {
    if (scene.textures.exists(key)) {
      // Линейный фильтр сглаживает металл летящего снаряда на косом угле.
      const filter = key.startsWith('tank-shell') ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST;
      setTextureFilter(scene.textures.get(key), filter);
    }
  }
}

// Широкое окно удлиняет поле. Старую короткую текстуру снимаем и печём заново.
// true — текстура появилась или выросла, картинке нужен новый кадр.
export function ensureCritBeam(scene: Phaser.Scene): boolean {
  const need = critBeamBakePx();
  if (scene.textures.exists(critBeamKey)) {
    const width = scene.textures.get(critBeamKey).get().width;
    if (width >= need) {
      return false;
    }
    scene.textures.remove(critBeamKey);
  }
  createCritBeam(scene);
  // Линейный фильтр сглаживает тонкий луч на косом угле. Корпус остаётся на ближайшем пикселе.
  setTextureFilter(scene.textures.get(critBeamKey), Phaser.Textures.FilterMode.LINEAR);
  return true;
}

// Зелёный луч целеуказателя: яркое ядро, свечение и сход на нет. Пули его не ловят.
function createCritBeam(scene: Phaser.Scene): void {
  const look = critLook;
  const beamPx = critBeamBakePx();
  bake(scene, critBeamKey, beamPx, look.beamH, (g) => {
    const mid = (look.beamH - 1) / 2;
    g.fillStyle(0xd8ffb0, 0.95);
    g.fillCircle(2, mid, 3);
    g.fillStyle(0x5cff28, 0.45);
    g.fillCircle(3, mid, 4);
    for (let x = 0; x < beamPx; x += 1) {
      const t = beamPx <= 1 ? 0 : x / (beamPx - 1);
      const glow = Math.max(1, Math.round(look.beamH * (1 - t * 0.72)));
      const halo = Math.max(1, Math.round((look.beamH - 4) * (1 - t * 0.6)));
      g.fillStyle(0x39ff14, 0.2 + 0.22 * (1 - t));
      g.fillRect(x, Math.floor((look.beamH - glow) / 2), 1, glow);
      g.fillStyle(0x7cff4a, 0.75);
      g.fillRect(x, Math.floor((look.beamH - halo) / 2), 1, halo);
      g.fillStyle(t < 0.14 ? 0xf4ffe8 : 0xc8ff9a, 1);
      g.fillRect(x, mid, 1, 1);
    }
  });
}

// Прежнее свечение. 54×22. Болванка его не заменяет: вид выбирает Tank.shellLook.
function createShell(scene: Phaser.Scene): void {
  bake(scene, 'shell', SHELL_FRAME.w, SHELL_FRAME.h, (g) => renderShell(g));
}

export function renderShell(g: Phaser.GameObjects.Graphics, paint: ShellPaint = SHELL_PAINT): void {
  g.fillStyle(paint.outer, 0.35); // внешнее красное гало
  g.fillEllipse(27, 11, 54, 22);
  g.fillStyle(paint.mid, 0.8); // оранжевая середина, чуть смещена вправо — туда летит снаряд
  g.fillEllipse(30, 11, 40, 14);
  g.fillStyle(paint.core); // жёлтое ядро
  g.fillEllipse(34, 11, 26, 8);
  g.fillStyle(paint.tip); // белый кончик
  g.fillEllipse(40, 11, 12, 4);
}
