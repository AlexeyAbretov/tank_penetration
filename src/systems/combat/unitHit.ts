// Фигура попадания врага: прямоугольник, составная фигура, круг, шаг снаряда и видимость на поле.
// Снаряд, пуля, рикошет, взрыв, мина, напалм, огонь, зажигательный и луч крита спрашивают одну и ту же фигуру.

import Phaser from 'phaser';
import type { EnemyUnit, HitRect } from '@/entities/enemies/EnemyUnit';
import { GAME } from '@/gameConfig';
import { rectAlong, type ShellHitbox } from './resolveShellHits';

type Step = { x0: number; y0: number; x1: number; y1: number };

// Части фигуры. Заглушка теста может отдать только hitRect: тогда это один прямоугольник.
export function figureRects(unit: EnemyUnit): readonly HitRect[] | null {
  const parts = typeof unit.hitRects === 'function' ? unit.hitRects() : null;
  if (parts?.length) {
    return parts;
  }
  const rect = unit.hitRect();
  return rect ? [rect] : null;
}

export function unitHitbox(unit: EnemyUnit): ShellHitbox<EnemyUnit> {
  const parts = figureRects(unit);
  if (parts) {
    if (parts.length === 1) {
      return { target: unit, ...parts[0] };
    }
    return { target: unit, rects: parts };
  }
  return { target: unit, ...unit.hitCenter(), radius: unit.shellRadius() };
}

// Ширина фигуры попадания. Прямоугольник уже в пикселях поля. Иначе берём setSize:
// body.width до первого шага физики ещё без масштаба.
export function hullSpanX(unit: EnemyUnit): { left: number; right: number } {
  const rect = unit.hitRect();
  if (rect) {
    return { left: rect.left, right: rect.right };
  }
  const body = unit.body as Phaser.Physics.Arcade.Body;
  const left = unit.x + unit.scaleX * (body.offset.x - unit.displayOriginX);
  return { left, right: left + body.sourceWidth * Math.abs(unit.scaleX) };
}

// 0 — вертикаль точки уже над силуэтом. Иначе расстояние до ближайшего края хитбокса.
export function hullGapX(unit: EnemyUnit, x: number): number {
  const { left, right } = hullSpanX(unit);
  if (x < left) {
    return left - x;
  }
  if (x > right) {
    return x - right;
  }
  return 0;
}

// Полоса напалма берёт корпус: нос уже в огне, пока якорь спрайта ещё снаружи.
export function hullOverlapsStrip(unit: EnemyUnit, left: number, right: number): boolean {
  const hull = hullSpanX(unit);
  return hull.right >= left && hull.left <= right;
}

// Круг до корпуса, не до одной точки торса. Нос пикапа впереди якоря и иначе выпадает из взрыва.
export function inBlast(unit: EnemyUnit, x: number, y: number, radius: number): boolean {
  if (figureRects(unit)) {
    return blastReaches(unit, x, y, radius);
  }
  const gap = hullGapX(unit, x);
  const torso = unit.hitCenter();
  return Math.hypot(gap, unit.y - y) <= radius || Math.hypot(gap, torso.y - y) <= radius;
}

// Доля пути до фигуры попадания. У прямоугольного корпуса круг по ширине не используем.
export function hitAlong(step: Step, unit: EnemyUnit, radius: number): number | null {
  const parts = figureRects(unit);
  if (parts) {
    let best: number | null = null;
    for (const rect of parts) {
      const along = rectAlong(step, rect);
      if (along !== null && (best === null || along < best)) {
        best = along;
      }
    }
    return best;
  }
  const center = unit.hitCenter();
  return reachAlong(step, center.x, center.y, radius);
}

// Доля пути от 0 до 1, где отрезок ближе всего к центру круга. null — круг не задет.
export function reachAlong(step: Step, cx: number, cy: number, radius: number): number | null {
  const abx = step.x1 - step.x0;
  const aby = step.y1 - step.y0;
  const acx = cx - step.x0;
  const acy = cy - step.y0;
  const lenSq = abx * abx + aby * aby;
  const t = lenSq === 0 ? 0 : Phaser.Math.Clamp((acx * abx + acy * aby) / lenSq, 0, 1);
  const dx = cx - (step.x0 + abx * t);
  const dy = cy - (step.y0 + aby * t);
  if (dx * dx + dy * dy > radius * radius) {
    return null;
  }
  return t;
}

// Осколки достают ближайшую точку той же фигуры, в которую входит снаряд:
// край круга попадания, грань прямоугольника или ближайшую часть составной фигуры.
export function blastReaches(unit: EnemyUnit, x: number, y: number, radius: number): boolean {
  const parts = figureRects(unit);
  if (parts) {
    let nearest = Infinity;
    for (const rect of parts) {
      const cx = Math.min(rect.right, Math.max(rect.left, x));
      const cy = Math.min(rect.bottom, Math.max(rect.top, y));
      nearest = Math.min(nearest, Math.hypot(x - cx, y - cy));
    }
    return nearest <= radius;
  }
  const torso = unit.hitCenter();
  return Phaser.Math.Distance.Between(x, y, torso.x, torso.y) <= radius + unit.shellRadius();
}

// До postUpdate спрайт ещё в начале пути. Arcade прибавит к нему сдвиг тела за весь кадр.
// Разность координат не зависит от смещения тела относительно спрайта. У дула она равна нулю.
export function projectileStep(bullet: Phaser.Physics.Arcade.Image): Step {
  const body = bullet.body as Phaser.Physics.Arcade.Body;
  const dx = body.position.x - body.prevFrame.x;
  const dy = body.position.y - body.prevFrame.y;
  return { x0: bullet.x, y0: bullet.y, x1: bullet.x + dx, y1: bullet.y + dy };
}

// Кадр считает фигуру попадания. Пустой край картинки ещё не вход:
// у САУ ствол сидит внутри холста, и автонаведение иначе берёт её до появления.
// Круглая цель без прямоугольника остаётся на габарите спрайта. Труп уже не боец.
export function onScreen(unit: EnemyUnit): boolean {
  if (!unit.active || unit.outOfCombat) {
    return false;
  }
  const box = frameBox(unit);
  return box.right > 0 && box.left < GAME.width && box.bottom > 0 && box.top < GAME.bannerY;
}

function frameBox(unit: EnemyUnit): HitRect {
  const rect = typeof unit.hitRect === 'function' ? unit.hitRect() : null;
  if (rect) {
    return rect;
  }
  const left = unit.x - unit.displayWidth * unit.originX;
  const top = unit.y - unit.displayHeight * unit.originY;
  return {
    left,
    top,
    right: left + unit.displayWidth,
    bottom: top + unit.displayHeight,
  };
}
