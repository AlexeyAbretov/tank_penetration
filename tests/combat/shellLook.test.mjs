// Вид снаряда танка: параметр выбирает болванку или прежнее свечение.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { Tank } = await load('./src/entities/tank/Tank.ts');

function sceneWith(keys) {
  const have = new Set(keys);
  return { textures: { exists: (key) => have.has(key) } };
}

test('болванка берёт картинку и четверть кадра', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell'])), {
      key: 'tank-shell',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('glow оставляет свечение, даже если картинка болванки уже есть', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'glow';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['shell', 'tank-shell'])), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('крит берёт картинку с трещинами', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-crit']), true), {
      key: 'tank-shell-crit',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-crit']), false), {
      key: 'tank-shell',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('без файла крита остаётся обычная болванка', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell']), true), {
      key: 'tank-shell',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('glow не меняет свечение на крите', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'glow';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['shell', 'tank-shell', 'tank-shell-crit']), true), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('огонь берёт картинку с оранжевыми трещинами', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-fire']), false, true), {
      key: 'tank-shell-fire',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-crit', 'tank-shell-fire']), true, true), {
      key: 'tank-shell-fire',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('без файла огня остаётся картинка крита или обычная болванка', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-crit']), true, true), {
      key: 'tank-shell-crit',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell']), false, true), {
      key: 'tank-shell',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('glow не меняет свечение на огне', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'glow';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['shell', 'tank-shell-fire']), false, true), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('фугас берёт тёмно-серую картинку с жёлтой полосой', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-he']), false, false, true), {
      key: 'tank-shell-he',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-he', 'tank-shell-crit']), true, false, true), {
      key: 'tank-shell-crit',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-he', 'tank-shell-fire']), false, true, true), {
      key: 'tank-shell-fire',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('без файла фугаса остаётся обычная болванка', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell']), false, false, true), {
      key: 'tank-shell',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('glow не меняет свечение на фугасе', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'glow';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['shell', 'tank-shell-he']), false, false, true), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('удачное пробитие берёт латунную картинку с острым носом', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-ap']), false, false, false, true), {
      key: 'tank-shell-ap',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-ap', 'tank-shell-crit']), true, false, false, true), {
      key: 'tank-shell-crit',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-ap', 'tank-shell-fire']), false, true, false, true), {
      key: 'tank-shell-fire',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('без файла бронебойного остаётся обычная болванка', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell']), false, false, false, true), {
      key: 'tank-shell',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('glow не меняет свечение на бронебойном', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'glow';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['shell', 'tank-shell-ap']), false, false, false, true), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('удачный распад берёт золотую картинку с жёлтой полосой', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-cassette']), false, false, false, false, true), {
      key: 'tank-shell-cassette',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-cassette', 'tank-shell-he']), false, false, true, false, true), {
      key: 'tank-shell-cassette',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-cassette', 'tank-shell-crit']), true, false, false, false, true), {
      key: 'tank-shell-crit',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-cassette', 'tank-shell-fire']), false, true, false, false, true), {
      key: 'tank-shell-fire',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('без файла кассеты остаётся картинка фугаса или обычная болванка', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell', 'tank-shell-he']), false, false, true, false, true), {
      key: 'tank-shell-he',
      scale: 0.25,
      glow: false,
    });
    assert.deepEqual(Tank.shellSprite(sceneWith(['tank-shell']), false, false, false, false, true), {
      key: 'tank-shell',
      scale: 0.25,
      glow: false,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('glow не меняет свечение на кассете', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'glow';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith(['shell', 'tank-shell-cassette']), false, false, false, false, true), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
  } finally {
    Tank.shellLook = previous;
  }
});

test('без файла болванки остаётся свечение', () => {
  const previous = Tank.shellLook;
  Tank.shellLook = 'slug';
  try {
    assert.deepEqual(Tank.shellSprite(sceneWith([])), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
    assert.deepEqual(Tank.shellSprite({}), {
      key: 'shell',
      scale: 1,
      glow: true,
    });
  } finally {
    Tank.shellLook = previous;
  }
});
