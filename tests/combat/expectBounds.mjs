// Габарит касается крайних частей фигуры со всех четырёх сторон.
import assert from 'node:assert/strict';

export function expectBounds(unit, parts) {
  assert.deepEqual(unit.hitRect(), {
    left: Math.min(...parts.map(p => p.left)),
    top: Math.min(...parts.map(p => p.top)),
    right: Math.max(...parts.map(p => p.right)),
    bottom: Math.max(...parts.map(p => p.bottom)),
  });
}
