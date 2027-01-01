// Память поля за партию. Высота постоянна, поэтому номера ячеек идут по столбцам.
import { baseBlastRadius } from '@/entities/tank/tankUpgrades';
import { GAME } from '@/gameConfig';

export const cellSize = 8;
const rows = Math.ceil(GAME.bannerY / cellSize);
const maxColumns = 2048;
const levels = 4;
const shades = levels * levels;
// Вытаптывание занимает старшие разряды. Без него код ячейки совпадает со старой записью.
const wearStep = maxColumns * rows * shades;
// Форма следа снаряда. Высота к ширине как 14 к 32. Масштаб картинки воронки калиброван на ширину 32.
export const shellRadius = { x: 32, y: 14 };
const fireRadius = { x: 25, y: 34 };

// Пятно грунта повторяет текущий радиус взрыва. Без радиуса остаётся стартовый след.
export function shellCraterSize(radius = baseBlastRadius): { x: number; y: number } {
  const reach = radius > 0 ? radius : baseBlastRadius;
  return { x: reach, y: reach * (shellRadius.y / shellRadius.x) };
}
type Paint = (x: number, y: number, dirt: number, ash: number, wear: number) => void;

function cellIndex(n: number): number {
  return Math.floor((n % wearStep) / shades);
}

// Старое широкое поле может выходить за правый край текущего окна.
export function readGround(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) return;
  const cells = new Map<number, number>();
  for (const n of value) {
    if (Number.isInteger(n) && n > 0 && n < levels * wearStep && (n >= wearStep || n % shades)) {
      cells.set(cellIndex(n), n);
    }
  }
  return [...cells.values()];
}

export class GroundDamage {
  private readonly cells = new Map<number, number>();

  constructor(private readonly paint: Paint) {}

  capture(): number[] {
    return Array.from(this.cells, ([index, shade]) => index * shades + shade);
  }

  restore(saved: readonly number[]): void {
    for (const n of saved) {
      const index = cellIndex(n);
      this.set(index, n - index * shades);
    }
  }

  private set(index: number, shade: number): void {
    if (this.cells.get(index) === shade) return;
    this.cells.set(index, shade);
    this.paint(Math.floor(index / rows) * cellSize, (index % rows) * cellSize,
      shade % levels, Math.floor(shade / levels) % levels, Math.floor(shade / wearStep));
  }

  // Один проход по ячейке. Пройденный путь определяет владелец следа.
  trample(x: number, y: number): void {
    if (!(x >= 0 && x < Math.min(GAME.width, maxColumns * cellSize) && y >= 0 && y < GAME.bannerY)) return;
    const index = Math.floor(x / cellSize) * rows + Math.floor(y / cellSize);
    const old = this.cells.get(index) ?? 0;
    if (Math.floor(old / wearStep) < levels - 1) this.set(index, old + wearStep);
  }

  stamp(kind: 'shell' | 'fire', x: number, y: number, radius?: number): boolean {
    const width = Math.min(GAME.width, maxColumns * cellSize);
    if (!(x >= 0 && x < width && y >= 0 && y < GAME.bannerY)) return false;
    const { x: rx, y: ry } = kind === 'shell' ? shellCraterSize(radius) : fireRadius;
    const left = Math.max(0, Math.floor((x - rx) / cellSize));
    const top = Math.max(0, Math.floor((y - ry) / cellSize));
    const right = Math.min(width, x + rx);
    const bottom = Math.min(GAME.bannerY, y + ry);
    for (let col = left; col * cellSize < right; col++) {
      for (let row = top; row * cellSize < bottom; row++) {
        const dx = ((col + 0.5) * cellSize - x) / rx;
        const dy = ((row + 0.5) * cellSize - y) / ry;
        const distance = dx * dx + dy * dy;
        if (distance > 1) continue;
        const index = col * rows + row;
        const old = this.cells.get(index) ?? 0;
        // По два бита на грунт и гарь. Край остаётся светлым даже под частым огнём.
        const step = kind === 'shell' ? 1 : levels;
        const current = Math.floor(old / step) % levels;
        const limit = distance < 0.45 ? 3 : distance < 0.75 ? 2 : 1;
        if (current < limit) this.set(index, old + step);
      }
    }
    return true;
  }
}
