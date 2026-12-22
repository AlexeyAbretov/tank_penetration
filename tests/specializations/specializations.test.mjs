// Ранги, запрещённые пары, состав предложения и потолок специализаций без Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const {
  SPECIALIZATION_IDS,
  OFFERED_SPECIALIZATION_IDS,
  MAX_SPECIALIZATION_RANK,
} = await load('./src/specializations/specializationIds.ts');
const {
  rankStats,
  compatible,
  remainingCompatible,
  offeredCompatible,
  specializationOffer,
  offerForOwned,
  takeAccumulatedDamage,
  roundDamage,
  applyBlastRadius,
  applyReloadMs,
  applyFlightMs,
  incendiaryTickDamage,
  incendiaryPatchRadius,
  cassetteFanAngles,
} = await load('./src/specializations/specializationRules.ts');
const { SpecializationBuild } = await load('./src/specializations/specializationBuild.ts');

function sequence(values) {
  let index = 0;
  return () => {
    const value = values[index] ?? 0;
    index += 1;
    return value;
  };
}

test('в пуле первой версии шесть специализаций, ранг от 1 до 5', () => {
  assert.deepEqual([...SPECIALIZATION_IDS], [
    'he', 'armorPiercing', 'incendiary', 'doubleShot', 'crit', 'cassette',
  ]);
  assert.equal(MAX_SPECIALIZATION_RANK, 5);
  assert.deepEqual(rankStats('he', 1), { radiusMul: 1.05, directHitMul: 0.8 });
  assert.deepEqual(rankStats('he', 5), { radiusMul: 1.3, directHitMul: 0.95 });
  assert.equal(rankStats('armorPiercing', 1).firstPierceChance, 0.20);
  assert.equal(rankStats('armorPiercing', 1).secondPierceChance, 0);
  assert.equal(rankStats('armorPiercing', 5).firstPierceChance, 1);
  assert.equal(rankStats('armorPiercing', 5).vehicleDamageMul, 1.1);
  assert.equal(rankStats('incendiary', 1).burnMs, 2000);
  assert.equal(rankStats('incendiary', 1).fireChance, 0.10);
  assert.equal(rankStats('incendiary', 5).fireChance, 0.40);
  assert.equal(rankStats('incendiary', 5).fireShare, 0.25);
  assert.equal(rankStats('doubleShot', 1).reloadMul, 1.8);
  assert.equal(rankStats('doubleShot', 1).secondChance, 0.30);
  assert.equal(rankStats('doubleShot', 5).reloadMul, 1.8);
  assert.equal(rankStats('doubleShot', 5).secondChance, 0.70);
  assert.equal(rankStats('crit', 1).multiplier, 2.5);
  assert.equal(rankStats('crit', 5).bossMultiplier, 3.3);
  assert.equal(rankStats('cassette', 1).reloadMul, 1.6);
  assert.equal(rankStats('cassette', 1).splitChance, 0.10);
  assert.equal(rankStats('cassette', 5).reloadMul, 1.6);
  assert.equal(rankStats('cassette', 5).splitChance, 0.60);
  assert.equal(rankStats('cassette', 5).fragmentCount, 5);
});

test('штраф перезарядки двойного выстрела и кассеты на всех рангах один', () => {
  for (const rank of [1, 2, 3, 4, 5]) {
    assert.equal(rankStats('doubleShot', rank).reloadMul, 1.8);
    assert.equal(rankStats('cassette', rank).reloadMul, 1.6);
  }
});

test('запрещены двойной выстрел с кассетой и фугас с бронебойным', () => {
  assert.equal(compatible('doubleShot', 'cassette'), false);
  assert.equal(compatible('cassette', 'doubleShot'), false);
  assert.equal(compatible('he', 'armorPiercing'), false);
  assert.equal(compatible('armorPiercing', 'he'), false);
  assert.equal(compatible('he', 'he'), false);
  assert.equal(compatible('he', 'incendiary'), true);
  assert.equal(compatible('he', 'cassette'), true);
  assert.equal(compatible('armorPiercing', 'doubleShot'), true);
  assert.equal(compatible('crit', 'cassette'), true);
  assert.equal(compatible('incendiary', 'doubleShot'), true);
});

test('после взятой специализации из пула уходят она сама и несовместимые', () => {
  assert.deepEqual(remainingCompatible([{ id: 'he', rank: 1 }]), [
    'incendiary', 'doubleShot', 'crit', 'cassette',
  ]);
  assert.deepEqual(remainingCompatible([{ id: 'doubleShot', rank: 1 }]), [
    'he', 'armorPiercing', 'incendiary', 'crit',
  ]);
  assert.deepEqual(remainingCompatible([{ id: 'cassette', rank: 2 }]), [
    'he', 'armorPiercing', 'incendiary', 'crit',
  ]);
});

test('в выбор входят только специализации, которые уже меняют выстрел', () => {
  assert.deepEqual([...OFFERED_SPECIALIZATION_IDS], [
    'he', 'armorPiercing', 'incendiary', 'doubleShot', 'crit', 'cassette',
  ]);
  assert.deepEqual(offeredCompatible([]), [
    'he', 'armorPiercing', 'incendiary', 'doubleShot', 'crit', 'cassette',
  ]);
  assert.deepEqual(offeredCompatible([{ id: 'he', rank: 1 }]), [
    'incendiary', 'doubleShot', 'crit', 'cassette',
  ]);
  assert.deepEqual(offeredCompatible([{ id: 'doubleShot', rank: 1 }]), [
    'he', 'armorPiercing', 'incendiary', 'crit',
  ]);
  assert.equal(offeredCompatible([{ id: 'doubleShot', rank: 1 }]).includes('cassette'), false);
  assert.equal(offeredCompatible([{ id: 'cassette', rank: 1 }]).includes('doubleShot'), false);
});

test('после 10-й волны карточки из текущего пула выстрела', () => {
  const offer = specializationOffer(10, [], sequence([0, 0, 0]));
  assert.equal(offer.kind, 'pick');
  assert.equal(offer.ids.length, 3);
  assert.equal(new Set(offer.ids).size, 3);
  for (const id of offer.ids) {
    assert.ok(OFFERED_SPECIALIZATION_IDS.includes(id));
  }

  const ordered = specializationOffer(10, [], sequence([0.999, 0.999, 0.999, 0.999, 0.999]));
  assert.deepEqual(ordered.ids, ['he', 'armorPiercing', 'incendiary']);
});

test('после 20-й волны карточки из оставшихся совместимых текущего пула', () => {
  const offer = specializationOffer(
    20,
    [{ id: 'he', rank: 1 }],
    sequence([0.999, 0.999, 0.999]),
  );
  assert.equal(offer.kind, 'pick');
  assert.deepEqual(offer.ids, ['incendiary', 'doubleShot', 'crit']);
  assert.equal(offer.ids.includes('he'), false);
  assert.equal(offer.ids.includes('armorPiercing'), false);

  const afterDouble = specializationOffer(
    20,
    [{ id: 'doubleShot', rank: 1 }],
    sequence([0.999, 0.999, 0.999]),
  );
  assert.equal(afterDouble.ids.includes('cassette'), false);
  assert.equal(afterDouble.ids.includes('doubleShot'), false);
});

test('после 30-й волны две карточки прокачки, потолок закрывает выбор', () => {
  const upgrade = specializationOffer(30, [
    { id: 'he', rank: 1 },
    { id: 'incendiary', rank: 2 },
  ], sequence([]));
  assert.deepEqual(upgrade, {
    kind: 'upgrade',
    cards: [
      { id: 'he', rank: 1, nextRank: 2 },
      { id: 'incendiary', rank: 2, nextRank: 3 },
    ],
  });

  const oneMaxed = specializationOffer(40, [
    { id: 'he', rank: 5 },
    { id: 'crit', rank: 4 },
  ], sequence([]));
  assert.deepEqual(oneMaxed, {
    kind: 'upgrade',
    cards: [{ id: 'crit', rank: 4, nextRank: 5 }],
  });

  assert.equal(specializationOffer(50, [
    { id: 'he', rank: 5 },
    { id: 'crit', rank: 5 },
  ], sequence([])), null);
});

test('выбор только после босса, обычная волна карточек не даёт', () => {
  assert.equal(specializationOffer(9, [], sequence([0])), null);
  assert.equal(specializationOffer(15, [{ id: 'he', rank: 1 }], sequence([0])), null);
  assert.equal(specializationOffer(25, [
    { id: 'he', rank: 1 },
    { id: 'crit', rank: 1 },
  ], sequence([])), null);
});

test('клик занимает слот или поднимает ранг, чужая карточка сборку не меняет', () => {
  const build = new SpecializationBuild();
  const offer = offerForOwned([], sequence([0.999, 0.999, 0.999, 0.999, 0.999]));
  assert.deepEqual(offer, { kind: 'pick', ids: ['he', 'armorPiercing', 'incendiary'] });
  build.openChoice(offer);
  assert.equal(build.choose('cassette'), false);
  assert.deepEqual(build.owned(), []);
  assert.equal(build.choose('he'), true);
  assert.deepEqual(build.owned(), [{ id: 'he', rank: 1 }]);
  assert.equal(build.pending(), null);

  build.restore({
    specializations: [{ id: 'he', rank: 1 }, { id: 'crit', rank: 2 }],
    specializationChoice: {
      kind: 'upgrade',
      cards: [
        { id: 'he', rank: 1, nextRank: 2 },
        { id: 'crit', rank: 2, nextRank: 3 },
      ],
    },
  });
  assert.equal(build.choose('crit'), true);
  assert.deepEqual(build.owned(), [{ id: 'he', rank: 1 }, { id: 'crit', rank: 3 }]);
});

test('ответ на волну снимает выбор, битый номер читается как пустой', () => {
  const build = new SpecializationBuild();
  build.openChoice({ kind: 'pick', ids: ['he', 'armorPiercing', 'incendiary'] });
  build.markAnswered(10);
  assert.equal(build.pending(), null);
  assert.equal(build.answeredWave(), 10);
  assert.deepEqual(build.owned(), []);
  build.restore({
    specializations: [null, null],
    specializationChoice: null,
    specializationPool: null,
    specializationAnsweredWave: 0,
  });
  assert.equal(build.answeredWave(), null);
  build.restore({
    specializations: [null, null],
    specializationChoice: null,
  });
  assert.equal(build.answeredWave(), null);
});

test('специализация кладётся в свободный слот, ранг поднимается до 5', () => {
  const build = new SpecializationBuild();
  assert.equal(build.grant('he'), true);
  assert.deepEqual(build.owned(), [{ id: 'he', rank: 1 }]);
  assert.equal(build.grant('he'), false);
  assert.equal(build.grant('armorPiercing'), false);
  assert.equal(build.grant('crit'), true);
  assert.deepEqual(build.owned(), [{ id: 'he', rank: 1 }, { id: 'crit', rank: 1 }]);
  assert.equal(build.grant('cassette'), false);
  assert.equal(build.raise('he'), true);
  assert.equal(build.raiseOwned(), true);
  assert.deepEqual(build.owned(), [{ id: 'he', rank: 3 }, { id: 'crit', rank: 2 }]);
  for (let i = 0; i < 4; i++) {
    build.raiseOwned();
  }
  assert.deepEqual(build.owned(), [{ id: 'he', rank: 5 }, { id: 'crit', rank: 5 }]);
  assert.equal(build.raiseOwned(), false);
});

test('урон копит дробный остаток, радиус перезарядка и полёт держат пол', () => {
  let remainder = 0;
  const hits = [];
  for (let i = 0; i < 4; i++) {
    const next = takeAccumulatedDamage(1 * 0.75, remainder);
    hits.push(next.damage);
    remainder = next.remainder;
  }
  assert.deepEqual(hits, [0, 1, 1, 1]);
  assert.equal(hits.reduce((sum, hit) => sum + hit, 0), 3);
  assert.equal(remainder, 0);

  assert.equal(roundDamage(0.4), 1);
  assert.equal(roundDamage(1.5), 2);
  assert.equal(applyBlastRadius(10, 1.5), 15);
  assert.equal(applyBlastRadius(10, 0.65), 7);
  assert.equal(applyBlastRadius(10, 0.5), 6);
  assert.equal(applyReloadMs(1000, 1.8), 1800);
  assert.equal(applyReloadMs(180, 1), 200);
  assert.equal(applyFlightMs(2000, 1), 2000);
  assert.equal(applyFlightMs(300, 1), 400);
  assert.equal(incendiaryTickDamage(10, 1), 2);
  assert.equal(incendiaryTickDamage(1, 1), 1);
  assert.equal(incendiaryTickDamage(10, 5), 3);
  assert.equal(incendiaryPatchRadius(10, 1), 7);
  assert.equal(incendiaryPatchRadius(15, 1), 11);
  assert.equal(incendiaryPatchRadius(7, 1), 5);
});

test('веер кассеты ставит средний осколок вперёд и соседние через 18 градусов', () => {
  const three = cassetteFanAngles(3, 0);
  assert.equal(three.length, 3);
  assert.ok(Math.abs(three[1]) < 1e-9);
  assert.ok(Math.abs(three[0] + Math.PI / 10) < 1e-9);
  assert.ok(Math.abs(three[2] - Math.PI / 10) < 1e-9);
  const five = cassetteFanAngles(5, 0);
  assert.equal(five.length, 5);
  assert.ok(Math.abs(five[2]) < 1e-9);
});
