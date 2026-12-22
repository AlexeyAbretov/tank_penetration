// Фигура попадания врага: корпус, круг, шаг снаряда и видимость на поле.
// Снаряд, пуля, рикошет, взрыв, мина, напалм, огонь и зажигательный спрашивают одну и ту же фигуру.

import Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { GAME } from '@/gameConfig';
import { rectAlong, type ShellHitbox } from './resolveShellHits';

type Step = { x0: number; y0: number; x1: number; y1: number };

export function unitHitbox(unit: EnemyUnit): ShellHitbox<EnemyUnit> {
  const rect = unit.hitRect();
  if (rect) {
    return { target: unit, ...rect };
  }
  return { target: unit, ...unit.hitCenter(), radius: unit.shellRadius() };
}

// Ширину берём из setSize и масштаба спрайта: body.width до первого шага физики ещё без масштаба.
export function hullSpanX(unit: EnemyUnit): { left: number; right: number } {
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
  if (unit.hitRect()) {
    return blastReaches(unit, x, y, radius);
  }
  const gap = hullGapX(unit, x);
  const torso = unit.hitCenter();
  return Math.hypot(gap, unit.y - y) <= radius || Math.hypot(gap, torso.y - y) <= radius;
}

// Доля пути до фигуры попадания. У прямоугольного корпуса круг по ширине не используем.
export function hitAlong(step: Step, unit: EnemyUnit, radius: number): number | null {
  const rect = unit.hitRect();
  if (rect) {
    return rectAlong(step, rect);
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
// край круга попадания или грань прямоугольника корпуса.
export function blastReaches(unit: EnemyUnit, x: number, y: number, radius: number): boolean {
  const rect = unit.hitRect();
  if (rect) {
    const cx = Math.min(rect.right, Math.max(rect.left, x));
    const cy = Math.min(rect.bottom, Math.max(rect.top, y));
    return Math.hypot(x - cx, y - cy) <= radius;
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

// Правее кадра враг ещё не вошёл: взрыв его не берёт. Труп уже не боец.
export function onScreen(unit: EnemyUnit): boolean {
  if (!unit.active || unit.outOfCombat) {
    return false;
  }
  const left = unit.x - unit.displayWidth * unit.originX;
  const right = left + unit.displayWidth;
  const top = unit.y - unit.displayHeight * unit.originY;
  const bottom = top + unit.displayHeight;
  return right > 0 && left < GAME.width && bottom > 0 && top < GAME.bannerY;
}
