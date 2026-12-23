// Выбор огневой точки ракетчика: дистанция от оставшейся паузы, мины, пятна и зазор.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { pickRocketPost, ROCKET_LANE } = await load('./src/systems/combat/rocketPost.ts');
const { RocketInfantry } = await load('./src/entities/enemies/RocketInfantry.ts');

const holdX = 960;
const base = {
  x: holdX,
  y: 360,
  holdX,
  speed: 48,
  waitMs: 2500,
  mode: 'standard',
  longShift: false,
  mines: [],
  patches: [],
  others: [],
};

test('при малом остатке паузы новой точки нет', () => {
  assert.equal(pickRocketPost({ ...base, waitMs: RocketInfantry.sitMs + 100 }), null);
});

test('стандарт меняет высоту и оставляет рубеж x', () => {
  const post = pickRocketPost(base);
  assert.ok(post);
  assert.equal(post.x, holdX);
  assert.notEqual(post.y, base.y);
  assert.ok(post.y >= ROCKET_LANE.min && post.y <= ROCKET_LANE.max);
  const dist = Math.hypot(post.x - base.x, post.y - base.y);
  const maxDist = base.speed * (base.waitMs - RocketInfantry.sitMs) / 1000;
  assert.ok(dist <= maxDist);
});

test('ветеран может отойти назад не дальше своего запаса', () => {
  const post = pickRocketPost({ ...base, mode: 'veteran' });
  assert.ok(post);
  assert.ok(post.x >= holdX);
  assert.ok(post.x <= holdX + RocketInfantry.maxBack);
});

test('мина и пятно закрывают точку', () => {
  const open = pickRocketPost(base);
  assert.ok(open);
  const blocked = pickRocketPost({
    ...base,
    mines: [{ x: open.x, y: open.y, radius: 56 }],
    patches: [{ x: holdX, y: 200, radius: 40 }],
  });
  if (blocked) {
    assert.notEqual(blocked.y, open.y);
    assert.ok(Math.hypot(blocked.x - open.x, blocked.y - open.y) > 56);
  }
});

test('длинный уход кошмара не садится рядом с другим ракетчиком', () => {
  const other = { x: holdX, y: 300 };
  const post = pickRocketPost({
    ...base,
    mode: 'nightmare',
    longShift: true,
    others: [other],
  });
  assert.ok(post);
  assert.ok(Math.hypot(post.x - other.x, post.y - other.y) >= 64);
});

test('длинный уход дальше короткого шага при том же запасе хода', () => {
  const short = pickRocketPost({ ...base, mode: 'nightmare', longShift: false });
  const far = pickRocketPost({ ...base, mode: 'nightmare', longShift: true });
  assert.ok(short && far);
  const shortDist = Math.hypot(short.x - base.x, short.y - base.y);
  const farDist = Math.hypot(far.x - base.x, far.y - base.y);
  assert.ok(farDist >= shortDist);
});

test('трое ракетчиков не сходятся в одну высоту', () => {
  const squad = [220, 360, 500].map((y) => ({
    y,
    recent: [y],
    heading: 0,
  }));
  for (let round = 0; round < 8; round += 1) {
    for (const unit of squad) {
      const post = pickRocketPost({
        ...base,
        y: unit.y,
        recentY: unit.recent,
        heading: unit.heading,
        others: squad.filter((other) => other !== unit).map((other) => ({ x: holdX, y: other.y })),
      });
      if (post) {
        unit.heading = Math.sign(post.y - unit.y);
        unit.y = post.y;
        unit.recent = [...unit.recent, post.y].slice(-4);
      }
    }
    const heights = squad.map((unit) => unit.y).sort((a, b) => a - b);
    assert.ok(heights[1] - heights[0] >= 96, heights.join(', '));
    assert.ok(heights[2] - heights[1] >= 96, heights.join(', '));
  }
});

test('несколько переходов не качаются между двумя высотами', () => {
  let y = 250;
  let recent = [y];
  let heading = 0;
  const path = [y];
  for (let step = 0; step < 6; step += 1) {
    const post = pickRocketPost({
      ...base,
      y,
      recentY: recent,
      heading,
    });
    assert.ok(post);
    const previous = path[path.length - 2];
    if (previous !== undefined) {
      assert.ok(Math.abs(post.y - previous) >= 32, `${path} -> ${post.y}`);
    }
    heading = Math.sign(post.y - y);
    y = post.y;
    recent = [...recent, y].slice(-4);
    path.push(y);
  }
  const turns = path.slice(1).filter((next, index) => {
    const before = path[index - 1];
    const here = path[index];
    return before !== undefined && here !== undefined && Math.sign(here - before) !== Math.sign(next - here);
  }).length;
  assert.ok(turns <= 1, path.join(' -> '));
});
