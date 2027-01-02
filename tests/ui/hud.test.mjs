// Координаты и команды HUD без холста, движка и настоящих сохранений.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { RunWallet, GameSceneFactory, ABILITY_IDS, AUTO_APPLY_IDS, setLanguage } = await load('./tests/gameFixture.mjs');
const { createFieldStages } = await load('./src/gfx/fieldStages.ts');

// Храним только положение, видимость и подписки. Иконки в игре занимают 64 × 64.
class Item extends EventEmitter {
  constructor(scene, x, y, width = 64, height = 64) {
    super();
    Object.assign(this, { scene, x, y, width, height, visible: true, frame: { width, height } });
  }
  setPosition(x, y) { Object.assign(this, { x, y }); return this; }
  setSize(width, height) { Object.assign(this, { width, height }); return this; }
  setVisible(visible) { this.visible = visible; return this; }
  setX(x) { this.x = x; return this; }
  setY(y) { this.y = y; return this; }
  getBounds() {
    return { contains: (x, y) => Math.abs(x - this.x) < this.width / 2 && Math.abs(y - this.y) < this.height / 2 };
  }
}
for (const method of [
  'setDepth', 'setOrigin', 'setTileScale', 'setAlpha', 'setBlendMode', 'setTexture', 'setColor',
  'setInteractive', 'disableInteractive', 'add', 'clear', 'destroy', 'fillStyle', 'fillRect',
  'fillCircle', 'lineStyle', 'beginPath', 'arc', 'strokePath', 'moveTo', 'lineTo', 'closePath', 'fillPath', 'strokeCircle',
]) {
  Item.prototype[method] = function () { return this; };
}
Item.prototype.setText = function (text) {
  this.text = String(text);
  return this;
};
Item.prototype.setDisplaySize = function (width, height) {
  this.displayWidth = width;
  this.displayHeight = height;
  return this;
};
Item.prototype.add = function (items) {
  this.list.push(...(Array.isArray(items) ? items : [items]));
  return this;
};

function makeHud(debug = false, sandbox = false) {
  window.location.search = debug ? '?debug' : '';
  const [, , , { profile }] = GameSceneFactory.scenes();
  profile.campaign.resume(sandbox ? 'sandbox' : 'normal');
  const frame = { width: 1280, height: 720, bannerY: 638 };
  const scene = {
    events: new EventEmitter(),
    input: { keyboard: Object.assign(new EventEmitter(), { addKey: () => new EventEmitter() }) },
    textures: { exists: () => false, get: () => ({ get: () => ({ width: 1, height: 1 }) }) },
    add: {
      image: (x, y, key, index) => Object.assign(new Item(scene, x, y), { key, index }),
      text: (x, y) => new Item(scene, x, y),
      graphics: () => new Item(scene, 0, 0),
      container: (x, y, list = []) => Object.assign(new Item(scene, x, y), { list }),
      rectangle: (...args) => new Item(scene, ...args),
      tileSprite: (...args) => Object.assign(new Item(scene, ...args), { frame: { width: 256, height: 37 } }),
    },
  };
  const hud = new profile.Hud(scene, frame, 100);
  hud.bindFieldStages(createFieldStages(scene, sandbox));
  const covers = (worldX, worldY) => hud.coversPointer({ worldX, worldY });
  return { profile, scene, frame, hud, covers, row: hud.abilityRow };
}

test('«Продолжить» на паузе вызывает команду возобновления и меняет подпись вместе с языком', context => {
  context.after(() => setLanguage('ru'));
  const { hud } = makeHud();
  let resumed = 0;
  hud.onResume(() => resumed++);
  hud.setPaused(true);
  hud.applyLanguage();
  const button = hud.pauseScreen.pauseOverlay.list.find(node => node.list?.some(item => item.text === 'ПРОДОЛЖИТЬ'));
  assert.ok(button);
  button.emit('pointerup');
  assert.equal(resumed, 1);
  setLanguage('en');
  hud.applyLanguage();
  assert.ok(button.list.some(item => item.text === 'RESUME'));
});

test('Эскиз меняется после боссов, ручной выбор держится до C и не переживает партию', () => {
  const { hud, scene, frame } = makeHud(true);
  const keyboard = scene.input.keyboard;
  const preview = hud.preview;
  for (const [wave, stage] of [[1, 1], [8, 1], [9, 10], [10, 20], [11, 30], [12, 40],
    [13, 50], [20, 60], [21, 60], [22, 70], [23, 80], [24, 90], [25, 100], [120, 100]]) {
    hud.setWave(wave);
    assert.equal(preview.previewWave, stage);
  }
  keyboard.emit('keydown', { code: 'KeyB', key: 'и', keyCode: 0 });
  assert.equal(preview.previewWave, 1);
  assert.equal(preview.images.length, 0);
  keyboard.emit('keydown', { code: 'KeyB', shiftKey: true });
  hud.setWave(10);
  assert.equal(preview.previewWave, 100);
  keyboard.emit('keydown', { code: 'KeyC' });
  assert.equal(preview.previewWave, 20);
  const before = preview.images.map(image => image.index);
  frame.width = 1800;
  hud.layout();
  assert.deepEqual(preview.images.filter(image => image.index === 3).map(image => image.x), [1280, 1792]);
  frame.width = 1280;
  hud.layout();
  assert.deepEqual(preview.images.map(image => image.index), before);
  scene.events.emit('shutdown');
  assert.equal(keyboard.listenerCount('keydown'), 0);
  assert.equal(makeHud(true).hud.preview.pinned, false);
});

test('Щелчок по номеру поля не стреляет, удержание и системные сочетания не листают эскизы', () => {
  const { hud, scene, covers } = makeHud(true);
  const label = hud.debugLabel;
  assert.equal(covers(label.x, label.y), true);
  label.emit('pointerup');
  assert.equal(hud.preview.previewWave, 10);
  const keyboard = scene.input.keyboard;
  keyboard.emit('keydown', { code: 'KeyB', repeat: true });
  keyboard.emit('keydown', { code: 'KeyC', ctrlKey: true });
  keyboard.emit('keydown', { code: 'KeyA' });
  assert.equal(hud.preview.previewWave, 10);
  keyboard.emit('keydown', { keyCode: 66 });
  assert.equal(hud.preview.previewWave, 20);
  keyboard.emit('keydown', { keyCode: 67 });
  assert.equal(hud.preview.previewWave, 1);
});

test('Обычная кампания меняет эскиз после босса, песочница оставляет исходное поле', () => {
  const campaign = makeHud();
  campaign.hud.setWave(10);
  assert.equal(campaign.hud.fieldStages.stage, 0);
  campaign.hud.setWave(11);
  assert.equal(campaign.hud.fieldStages.previewWave, 10);
  campaign.hud.setWave(21);
  assert.equal(campaign.hud.fieldStages.previewWave, 20);
  campaign.hud.setWave(101);
  assert.equal(campaign.hud.fieldStages.previewWave, 100);
  assert.equal(campaign.scene.input.keyboard.listenerCount('keydown'), 0);
  assert.equal(campaign.hud.controlHints().some(line => line.key === 'C'), false);
  campaign.scene.events.emit('shutdown');
  assert.equal(campaign.hud.fieldStages.images.length, 0);

  for (const debug of [false, true]) {
    const { hud, scene, profile } = makeHud(debug, true);
    hud.setWave(11);
    assert.equal(hud.fieldStages, undefined);
    assert.equal(hud.preview, undefined);
    assert.equal(scene.input.keyboard.listenerCount('keydown'), 0);
    assert.equal(hud.controlHints().some(line => line.key === 'C'), false);
    profile.campaign.resume('normal');
  }
});

test('ряд и справка ставят купленные способности в порядке покупки', () => {
  const { row, frame, hud, covers } = makeHud();
  const y = frame.bannerY - 48;
  row.setAbility('napalm', true, 0);
  row.setAbility('artillery', true, 0);
  row.setOwnedOrder(['napalm', 'artillery']);
  const napalm = row.abilities.find(icon => icon.id === 'napalm');
  const artillery = row.abilities.find(icon => icon.id === 'artillery');
  const napalmAuto = row.autoApplies.find(badge => badge.id === 'napalm');
  assert.equal(napalm.key.text, '1');
  assert.equal(artillery.key.text, '2');
  assert.equal(napalm.key.x, napalm.root.x - napalmAuto.root.x);
  assert.equal(napalm.key.y, napalm.root.y - napalmAuto.root.y);
  assert.equal(covers(56, y), true);
  assert.equal(covers(144, y), true);
  const hints = hud.controlHints().filter(line => line.key === '1' || line.key === '2');
  assert.deepEqual(hints.map(line => line.key), ['1', '2']);
  row.setAbility('emp', true, 0);
  row.setOwnedOrder(['napalm', 'artillery', 'emp']);
  const emp = row.abilities.find(icon => icon.id === 'emp');
  const ion = row.abilities.find(icon => icon.id === 'ion');
  assert.equal(emp.key.text, '3');
  assert.equal(ion.key.text, '');
  assert.equal(covers(232, y), true);
  assert.deepEqual(hud.controlHints().filter(line => ['1', '2', '3'].includes(line.key)).map(line => line.key), ['1', '2', '3']);
});

test('справка с полным набором покупок помещается на поле, выключатели не добавляют строк', () => {
  for (const debug of [false, true]) {
    const { frame, hud, row } = makeHud(debug);
    hud.keys.setKeysOpen(true);
    const baseRows = debug ? 14 : 3;
    assert.equal(hud.controlHints().length, baseRows);
    for (const id of ABILITY_IDS) row.setAbility(id, true, 0);
    const hints = hud.controlHints();
    assert.equal(hints.some(line => line.key === '+'), debug);
    assert.equal(hints.length, baseRows + ABILITY_IDS.length);
    assert.equal(hud.keys.keyRows.length, hints.length * 2);
    for (const id of AUTO_APPLY_IDS) row.setAutoApply(id, true, true);
    for (const toggle of [row.autoFire, row.autoAim, row.autoShop]) toggle.set(true, true);
    assert.deepEqual(hud.controlHints(), hints);
    assert.ok(hud.keys.keysPanel.height <= frame.height - 64);
  }
});

test('версия остаётся на тёмной плашке между названием и справкой при смене ширины', () => {
  const { frame, hud } = makeHud();
  const { title, versionText, banner } = hud;
  title.width = 328;
  versionText.width = 84;
  const scale = 86 / banner.frame.height;
  for (const width of [1280, 1600, 1800, 1920, 2560, 3440, 1701, 1280]) {
    frame.width = width;
    hud.layout();
    assert.ok(versionText.x - versionText.width / 2 >= title.x + title.width / 2 + 12, width);
    assert.ok(versionText.x + versionText.width / 2 <= hud.keys.buttonLeft - 8, width);
    const pixel = (versionText.x / scale + banner.tilePositionX) % banner.frame.width;
    assert.ok(Math.abs(pixel - 184) < 0.5, width);
  }
  assert.equal(banner.tilePositionX, 0);
});

test('скрытие ряда убирает купленные иконки и не держит выстрел', () => {
  const { row, frame, covers } = makeHud(true);
  const y = frame.bannerY - 48;
  row.setAbility('ion', true, 0);
  row.setAutoApply('ion', true, false);
  row.autoFire.set(true, true);
  assert.equal(covers(56, y), true);
  row.setShown(false);
  assert.equal(covers(56, y), false);
  assert.equal(covers(71, y - 38), false);
  assert.equal(covers(1224, y), false);
  row.setAbility('mines', true, 0);
  assert.equal(covers(56, y), false);
  row.setShown(true);
  assert.equal(covers(56, y), true);
  assert.equal(covers(144, y), true);
});

test('скрытые иконки пропускают выстрел, видимые сдвигаются при покупке и изменении ширины', () => {
  const { row, frame, hud, covers } = makeHud();
  const y = frame.bannerY - 48;
  assert.equal(covers(56, y), false);
  assert.equal(covers(1224, y), false);
  row.setAbility('ion', true, 0);
  row.setAutoApply('ion', true, false);
  assert.equal(covers(56, y), true);
  assert.equal(covers(71, y - 38), true);
  assert.equal(covers(71, y - 39), false);
  row.setAbility('mines', true, 0);
  assert.equal(covers(71, y - 38), false);
  assert.equal(covers(159, y - 38), true);
  row.autoFire.set(true, false);
  row.autoShop.set(true, true);
  assert.equal(covers(1136, y), true);
  frame.width += 400;
  hud.layout();
  assert.equal(covers(1136, y), false);
  assert.equal(covers(1536, y), true);
});

test('справка перекрывает всё поле, отладочные кнопки и круг урона есть только в дебаге', () => {
  const normal = makeHud();
  const { hud, covers } = makeHud(true);
  assert.equal(normal.covers(1224, 590), false);
  assert.equal(covers(1224, 590), true);
  for (const button of hud.plates) assert.equal(covers(button.x, button.y), true);
  assert.equal(hud.plates.length, 7);
  assert.equal(normal.hud.plates.length, 2);
  assert.equal(normal.hud.hastePlate, undefined);
  assert.equal(normal.hud.pausePlate.x, hud.hastePlate.x);
  let clicks = 0;
  hud.onHasteCycle(() => clicks++);
  hud.hastePlate.emit('pointerup');
  assert.equal(clicks, 1);
  assert.equal(covers(1224, 677), true);
  assert.equal(covers(500, 300), false);
  hud.keys.keysButton.emit('pointerup');
  assert.equal(covers(500, 300), true);
  hud.setPaused(true);
  assert.equal(covers(500, 300), true);
  hud.setPaused(false);
  assert.equal(covers(500, 300), false);
});

test('команды иконок учитывают блокировку, клик по выключателю не вызывает удар', () => {
  const { profile, hud, scene, row } = makeHud(true);
  const requests = [];
  const auto = new Map();
  let blocked = true;
  let restarts = 0;
  const combat = {
    abilities: {
      request: id => requests.push(id),
      setAuto: (id, on) => auto.set(id, on),
      status: () => ({ owned: true, remainingMs: 0, durationMs: 1000 }),
      ownedOrder: () => ABILITY_IDS,
    },
  };
  const commands = new profile.Commands({
    scene, hud, combat, progress: profile.progressShop,
    actions: { blocksPlay: () => blocked, restartWave: () => restarts++, forfeit() {} },
  });
  commands.paintAbilities();
  const click = root => root.emit('pointerup', { worldX: root.x, worldY: root.y }, 0, 0, { stopPropagation() {} });
  const fireMode = () => hud.combatInfoCard.overlay.list.map(node => node.text).filter(Boolean);
  hud.setTankStats(1, 1, 0, 1000, 500);
  click(row.autoFire.root);
  hud.toggleCombatInfo();
  assert.ok(fireMode().includes('авто'));
  hud.closeCombatInfo();
  for (const icon of row.abilities) click(icon.root);
  assert.deepEqual(requests, []);
  blocked = false;
  click(row.autoFire.root);
  assert.equal(profile.progressShop.autoFireEnabled(), false);
  commands.paintAbilities();
  hud.toggleCombatInfo();
  assert.ok(fireMode().includes('ЛКМ'));
  hud.closeCombatInfo();
  click(row.autoFire.root);
  hud.toggleCombatInfo();
  assert.ok(fireMode().includes('авто'));
  hud.closeCombatInfo();
  for (const icon of row.abilities) click(icon.root);
  assert.deepEqual(requests, ABILITY_IDS);
  for (const badge of row.autoApplies) {
    assert.equal(badge.shown, true);
    click(badge.root);
    row.ability(badge.id).root.emit('pointerup', { worldX: badge.root.x, worldY: badge.root.y });
  }
  assert.deepEqual(requests, ABILITY_IDS);
  for (const id of AUTO_APPLY_IDS) assert.equal(auto.get(id), true, id);
  scene.events.emit('debug-restart-wave');
  scene.events.emit('shutdown');
  scene.events.emit('debug-restart-wave');
  assert.equal(restarts, 1);
});

test('ряд сборки появляется после выбора, карточка открывается и меняет язык', (context) => {
  context.after(() => setLanguage('ru'));
  const { hud, covers } = makeHud();
  const afterCoins = () => hud.coinsText.x + hud.coinsText.width + 32;
  const first = () => ({ x: afterCoins() + 16, y: hud.statusY });
  const second = () => ({ x: afterCoins() + 32 + 6 + 16, y: hud.statusY });
  assert.equal(hud.specializationRow.visible, false);
  assert.equal(covers(first().x, first().y), false);
  assert.equal(covers(44, 94), false);
  hud.setSpecializations([{ id: 'he', rank: 1 }, { id: 'crit', rank: 2 }], {
    damage: 1, blastRadius: 10, pierceChance: 0, fireDelayMs: 1000,
  });
  assert.equal(hud.specializationRow.visible, true);
  assert.equal(covers(first().x, first().y), true);
  assert.equal(covers(second().x, second().y), true);
  assert.equal(covers(44, 94), false);
  const before = first().x;
  hud.coinsText.width = 120;
  hud.setCoins(10000);
  assert.ok(first().x > before);
  assert.equal(covers(first().x, first().y), true);
  hud.toggleBuildCard();
  assert.equal(hud.buildCardOpen(), true);
  assert.equal(covers(500, 300), true);
  const cardTexts = hud.specializationCard.overlay.list.map(node => node.text).filter(Boolean);
  assert.ok(cardTexts.includes('СБОРКА'));
  assert.ok(cardTexts.includes('ФУГАС'));
  assert.ok(cardTexts.some(text => String(text).startsWith('Сейчас:')));
  setLanguage('en');
  hud.applyLanguage();
  const english = hud.specializationCard.overlay.list.map(node => node.text).filter(Boolean);
  assert.ok(english.includes('LOADOUT'));
  assert.ok(english.includes('HIGH EXPLOSIVE'));
  hud.closeBuildCard();
  assert.equal(hud.buildCardOpen(), false);
  hud.setSpecializations([]);
  assert.equal(hud.specializationRow.visible, false);
  assert.equal(covers(first().x, first().y), false);
});

test('счёт показывает очки партии и всего через слэш', () => {
  const { hud } = makeHud();
  hud.setBalance(0, 80, 0);
  assert.equal(hud.scoreText.text, '0 / 80');
  hud.setBalance(120, 450, 0);
  assert.equal(hud.scoreText.text, '120 / 450');
});

test('над полем остаётся урон без хвоста плавающей точки', () => {
  const { hud } = makeHud();
  hud.setTankStats(17 * 0.8, 10, 0, 1000, 2000);
  assert.equal(hud.tankStatsText.text, 'УРОН  13.6');
  assert.equal(hud.tankStatsText.text.includes('13.600000000000001'), false);
  hud.setTankStats(1, 10, 0, 1000, 2000);
  assert.equal(hud.tankStatsText.text, 'УРОН  1');
});

test('иконка открывает окно характеристик с вкладками танка, пулемёта и ресурсов', (context) => {
  context.after(() => setLanguage('ru'));
  const { hud, covers } = makeHud();
  hud.setMaxHp(100);
  hud.setCombatInfo({
    damage: 13.6,
    blastRadius: 11,
    pierceChance: 20,
    fireDelayMs: 1000,
    flightMs: 2000,
    aimSpeed: 5,
    knockback: 0,
    absorb: 0,
    gunOwned: false,
    gunDamage: 1,
    gunBullets: 1,
    gunFireDelayMs: 3000,
    gunFlightMs: 2000,
    coins: 2,
    points: 3,
  });
  const iconX = hud.infoPlate.x;
  const iconY = hud.infoPlate.y;
  assert.equal(iconY, hud.tankStatsText.y);
  assert.equal(covers(iconX, iconY), true);
  assert.equal(hud.combatInfoOpen(), false);
  hud.infoPlate.emit('pointerup');
  assert.equal(hud.combatInfoOpen(), true);
  assert.equal(covers(500, 300), true);
  const texts = () => hud.combatInfoCard.overlay.list.map(node => node.text).filter(Boolean);
  const latest = () => texts().slice(-16);
  assert.ok(texts().includes('ХАРАКТЕРИСТИКИ'));
  assert.ok(texts().includes('Танк'));
  assert.ok(texts().includes('Пулемёт'));
  assert.ok(texts().includes('Ресурсы'));
  assert.ok(texts().includes('13.6'));
  assert.ok(texts().includes('20%'));
  assert.ok(latest().includes('не куплено'));
  hud.abilityRow.autoAim.set(true, false);
  hud.closeCombatInfo();
  hud.toggleCombatInfo();
  assert.ok(latest().includes('куплено / ВЫКЛ'));
  hud.abilityRow.autoAim.set(true, true);
  hud.closeCombatInfo();
  hud.toggleCombatInfo();
  assert.ok(latest().includes('куплено / ВКЛ'));
  const tabHits = () => hud.combatInfoCard.overlay.list.filter(node => node.width === 160 && node.height === 32);
  tabHits().at(-2).emit('pointerup');
  assert.ok(latest().includes('не установлен'));
  tabHits().at(-1).emit('pointerup');
  assert.ok(latest().includes('+2'));
  assert.ok(latest().includes('+3'));
  assert.ok(latest().includes('не куплено'));
  hud.abilityRow.autoShop.set(true, true);
  hud.closeCombatInfo();
  hud.toggleCombatInfo();
  tabHits().at(-1).emit('pointerup');
  assert.ok(latest().includes('куплено / ВКЛ'));
  setLanguage('en');
  hud.applyLanguage();
  assert.ok(texts().includes('STATS'));
  assert.ok(texts().includes('Resources'));
  hud.closeCombatInfo();
  assert.equal(hud.combatInfoOpen(), false);
});

test('иконка статистики стоит сразу после иконки характеристик', () => {
  const { hud, covers } = makeHud();
  hud.setCombatInfo({
    damage: 13.6,
    blastRadius: 11,
    pierceChance: 20,
    fireDelayMs: 1000,
    flightMs: 2000,
    aimSpeed: 5,
    knockback: 0,
    absorb: 0,
    gunOwned: false,
    gunDamage: 1,
    gunBullets: 1,
    gunFireDelayMs: 3000,
    gunFlightMs: 2000,
    coins: 2,
    points: 3,
  });
  assert.equal(hud.statsPlate.y, hud.infoPlate.y);
  assert.equal(hud.statsPlate.x, hud.infoPlate.x + 28);
  assert.equal(covers(hud.statsPlate.x, hud.statsPlate.y), true);
  let opened = 0;
  hud.onStats(() => {
    opened += 1;
  });
  hud.statsPlate.emit('pointerup');
  assert.equal(opened, 1);
  assert.equal(hud.combatInfoOpen(), false);
});

test('сложность стоит слева от названия и открывает отличие ступени', (context) => {
  context.after(() => setLanguage('ru'));
  const { hud, covers } = makeHud();
  hud.title.width = 328;
  hud.layout();
  assert.equal(hud.difficultyText.text, 'СТАНДАРТ');
  assert.ok(hud.difficultyText.x <= hud.title.x - hud.title.width / 2 - 16);
  assert.equal(covers(hud.difficultyText.x, hud.difficultyText.y), true);
  hud.difficultyText.emit('pointerup');
  assert.equal(hud.difficultyDiffOpen(), true);
  const texts = hud.difficultyDiffCard.overlay.list.map((node) => node.text).filter(Boolean);
  assert.ok(texts.includes('СТАНДАРТ'));
  assert.ok(texts.some((text) => text.includes('меняет высоту')));
  assert.equal(texts.some((text) => text.includes('меняет высоту') && text.includes('штурмовик')), false);
  assert.ok(texts.some((text) => text.includes('шаг в сторону')));
  assert.equal(
    hud.difficultyDiffCard.overlay.list.find((node) => typeof node.text === 'string' && node.text.includes('шаг в сторону')).x,
    -314,
  );
  hud.difficultyText.emit('pointerup');
  assert.equal(hud.difficultyDiffOpen(), false);
});

test('награда обновляет оба числа и ряд сборки за одну раскладку до уведомления', () => {
  const { hud, covers } = makeHud();
  hud.setSpecializations([{ id: 'he', rank: 1 }], {
    damage: 1, blastRadius: 10, pierceChance: 0, fireDelayMs: 1000,
  });
  const events = [];
  const wallet = new RunWallet(hud, { points: 0, coins: 0 },
    () => events.push('reward'), () => events.push('grant'), () => 80);
  wallet.setBalance(99, 9);
  const layout = hud.layoutStatus.bind(hud);
  hud.layoutStatus = () => {
    layout();
    events.push([hud.scoreText.text, hud.coinsText.text]);
  };
  hud.scoreText.width += 40;
  hud.coinsText.width += 20;
  wallet.reward(1, 1);
  assert.deepEqual(events, [['100 / 180', '10'], 'reward']);
  assert.ok(covers(hud.coinsText.x + hud.coinsText.width + 48, hud.statusY));
  events.length = 0;
  wallet.addCoins(5);
  assert.deepEqual(events, [['100 / 180', '15'], 'grant']);
});
