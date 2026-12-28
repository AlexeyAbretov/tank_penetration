// Громкость и подписки сцен без окна, аудиоустройств и хранилища игрока.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
globalThis.document = { hidden: false, hasFocus: () => true };
test.after(() => { delete globalThis.document; });
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null, setItem() {} },
});

const { GameSceneFactory } = await load('./src/scenes/GameSceneFactory.ts');
const { BattleEffects } = await load('./src/sounds/BattleEffects.ts');
const { EffectsVolume } = await load('./src/sounds/EffectsVolume.ts');
const { MusicVolume } = await load('./src/sounds/MusicVolume.ts');

test('ползунки сохраняют независимые значения и ограничивают громкость при чтении и записи', t => {
  const data = new Map();
  t.mock.method(localStorage, 'getItem', key => data.get(key) ?? null);
  t.mock.method(localStorage, 'setItem', (key, value) => data.set(key, value));
  for (const [Volume, key, initial] of [
    [MusicVolume, 'tank-penetration-music:v1', 0.45],
    [EffectsVolume, 'tank-penetration-effects:v1', 1],
  ]) {
    assert.equal(new Volume().volume, initial);
    for (const [raw, expected] of [['bad', initial], ['-1', 0], ['2', 1]]) {
      data.set(key, raw);
      assert.equal(new Volume().volume, expected);
    }
    const gain = new Volume();
    for (const [level, expected] of [[-1, 0], [2, 1], [0.6, 0.6]]) {
      gain.setVolume(level);
      assert.equal(gain.volume, expected);
      assert.equal(data.get(key), String(expected));
      assert.equal(new Volume().volume, expected);
    }
  }
});

test('гильза гаснет в полёте, фрагмент остаётся на земле до истечения срока', async () => {
  const { ejectCasing } = await load('./src/gfx/casing.ts');
  const { scatterGibs } = await load('./src/gfx/gibs.ts');
  const events = new EventEmitter();
  const images = [];
  const scene = {
    events, time: { paused: false },
    textures: { exists: () => true, get: () => ({ getSourceImage: () => ({ width: 120 }) }) },
    add: { image(x, y) {
      const image = {
        x, y, active: true, displayWidth: 2, displayHeight: 2,
        setDepth() { return this; }, setScale() {},
        setOrigin(ox, oy) { this.originX = ox; this.originY = oy; return this; },
        setRotation(angle) { this.rotation = angle; },
        setAlpha(alpha) { this.alpha = alpha; },
        destroy() { this.active = false; },
      };
      images.push(image);
      return image;
    } },
  };
  const point = { x: 0, y: 100 };
  const bit = { ...point, key: 'bit', rotation: 0, originX: 0.5, originY: 0.5, scaleX: 1, scaleY: 1 };
  const tick = () => events.emit('update', 0, 50);
  for (let run = 0; run < 2; run++) {
    images.length = 0;
    ejectCasing(scene, 0, 100, 0, 1, 1);
    scatterGibs(scene, [bit], point, point, 800, 1);
    const [casing, stain, fragment] = images;
    scene.time.paused = true;
    tick();
    assert.equal(casing.y, 100);
    assert.equal(fragment.y, 99);
    scene.time.paused = false;
    tick();
    assert.ok(fragment.y < 99);
    for (let i = 1; i < 8; i++) tick();
    assert.equal(casing.alpha, 60 / 180);
    assert.ok(casing.y < 100);
    const landed = fragment.y;
    assert.ok(landed >= 98 && landed <= 99);
    tick();
    tick();
    assert.equal(casing.active, false);
    assert.equal(fragment.y, landed);
    assert.ok(fragment.active && stain.active);
    if (run === 0) {
      for (let i = 10; i < 16; i++) tick();
      assert.ok(!fragment.active && !stain.active);
    }
    ejectCasing(scene, 0, 100, 0, 1, 1);
    events.emit('shutdown');
    assert.equal(events.listenerCount('update'), 0);
    assert.ok(images.every(image => !image.active));
  }
});

test('при каждом входе в меню работает только текущая подписка на размер и громкость', async () => {
  const { ImpactSounds } = await load('./src/sounds/ImpactSounds.ts');
  const [, , menu] = GameSceneFactory.scenes();
  menu.scale = new EventEmitter();
  menu.events = new EventEmitter();
  let layouts = 0;
  let changes = 0;
  menu.layoutMenu = () => layouts++;
  menu.difficulty = { layout() {} };
  menu.settings = { layout() {} };

  for (let run = 1; run <= 4; run++) {
    menu.previewImpacts = new ImpactSounds(menu, menu.effectsGain);
    menu.previewImpacts.applyGain = () => changes++;
    menu.bindEvents();
    menu.scale.emit('resize');
    menu.effectsGain.setVolume(0);
    assert.equal(layouts, run);
    assert.equal(changes, run);

    menu.events.emit('shutdown');
    menu.scale.emit('resize');
    menu.effectsGain.setVolume(1);
    assert.equal(layouts, run);
    assert.equal(changes, run);
  }
});

test('stop сохраняет подписки боя, destroy снимает их вместе с подпиской взрыва базы', () => {
  const registry = new Map();
  registry.remove = registry.delete;
  const gain = new EffectsVolume();
  const effects = new BattleEffects({ registry }, gain);
  const clips = [...effects.clips, effects.tankDeath];
  const updates = new Set();
  for (const clip of clips) {
    clip.applyGain = () => updates.add(clip);
  }
  let other = 0;
  const unsubscribe = gain.follow(() => other++);
  effects.stop();
  effects.setVolume(0);
  assert.equal(updates.size, clips.length);
  updates.clear();
  effects.destroy();
  gain.setVolume(1);
  assert.equal(updates.size, 0);
  assert.equal(other, 2);
  unsubscribe();
  unsubscribe();
  gain.setVolume(0);
  assert.equal(other, 2);
});

// У двух одновременных выстрелов один ключ, но разные клипы.
function recordClips(game) {
  const clips = new Set();
  game.game = { events: new EventEmitter() };
  game.registry = new Map();
  game.registry.remove = game.registry.delete;
  game.sound = {
    add(key, { volume }) {
      const clip = Object.assign(new EventEmitter(), {
        key, volume,
        play() { this.isPlaying = true; this.isPaused = false; },
        pause() { this.isPlaying = false; this.isPaused = true; },
        resume() { this.play(); },
        stop() { this.isPlaying = false; this.isPaused = false; },
        destroy() { assert.ok(clips.delete(this)); },
      });
      clips.add(clip);
      return clip;
    },
  };
  game.tweens = {
    killTweensOf() {},
    add({ targets, volume }) { targets.volume = volume; },
  };
  return {
    active: clips,
    get: key => [...clips].find(clip => clip.key === key),
    get size() { return clips.size; },
  };
}

for (const [field, key, gain] of [
  ['assaultExplosion', 'assault-explosion', 0.6],
  ['vehicleExplosion', 'vehicle-explosion', 0.72],
  ['rocketBurst', 'rocket-burst', 0.6],
  ['bulletHit', 'bullet-hit-tank', 0.5],
  ['laserShot', 'laser-shot', 0.5],
  ['tankShot', 'tank-shot', 0.65],
  ['tankMgShot', 'tank-mg-shot', 0.4],
  ['gunnerShot', 'gunner-shot', 0.4],
]) {
  test(`${key} — общая пауза и громкость, независимое завершение клипов`, () => {
    const game = {};
    const volume = new EffectsVolume();
    const { active } = recordClips(game);
    const effects = new BattleEffects(game, volume);
    const sound = effects[field];
    sound.play();
    sound.play();
    assert.equal(active.size, 2);
    for (const clip of active) {
      assert.equal(clip.key, key);
      assert.equal(clip.volume, gain);
      assert.ok(clip.isPlaying);
    }
    effects.setPaused(true);
    effects.setVolume(0.5);
    for (const clip of active) {
      assert.ok(clip.isPaused);
      assert.equal(clip.volume, gain * 0.5);
    }
    effects.setPaused(false);
    const [first, second] = active;
    assert.ok(first.isPlaying && second.isPlaying);
    second.emit('complete');
    assert.deepEqual([...active], [first]);
    effects.setVolume(0.25);
    assert.equal(first.volume, gain * 0.25);
    assert.equal(second.volume, gain * 0.5);
    first.emit('complete');
    assert.equal(active.size, 0);

    sound.play();
    const [stopped] = active;
    effects.stop();
    assert.equal(active.size, 0);
    assert.equal(stopped.listenerCount('complete'), 0);
    sound.play();
    const [next] = active;
    assert.ok(next.isPlaying);
    assert.equal(next.volume, gain * 0.25);
    effects.setVolume(1);
    assert.equal(next.volume, gain);
    const subscriptions = volume.listeners.size;
    sound.destroy();
    assert.equal(volume.listeners.size, subscriptions - 1);
    assert.equal(active.size, 0);
    assert.equal(next.listenerCount('complete'), 0);
    effects.destroy();
    assert.equal(volume.listeners.size, 0);
  });
}

test('гул САУ идёт только пока машина на сцене, пауза и гибель базы его глушат', async () => {
  const { HowitzerSounds, syncHowitzerEngine } = await load('./src/sounds/HowitzerSounds.ts');
  const game = {};
  const clips = recordClips(game);
  const volume = new EffectsVolume();
  const fx = new HowitzerSounds(game, volume);
  syncHowitzerEngine(game, true);
  const engine = clips.get('tracked-engine');
  assert.ok(engine.isPlaying);
  assert.equal(engine.volume, 0.5);
  fx.setPaused(true);
  assert.equal(engine.isPaused, true);
  fx.setPaused(false);
  assert.equal(engine.isPlaying, true);
  syncHowitzerEngine(game, false);
  assert.equal(clips.size, 0);
  syncHowitzerEngine(game, true);
  assert.equal(clips.get('tracked-engine').isPlaying, true);
  fx.stop();
  assert.equal(clips.size, 0);
  syncHowitzerEngine(game, true);
  assert.equal(clips.size, 0);
  fx.destroy();
  assert.equal(game.registry.has('howitzerSounds'), false);
});

test('старый GunnerShot при уничтожении сохраняет в registry плеер новой партии', async () => {
  const { GunnerShot, playGunnerShot } = await load('./src/sounds/GunnerShot.ts');
  const [, , menu, game] = GameSceneFactory.scenes();
  const clips = recordClips(game);
  const old = new GunnerShot(game, menu.effectsGain);
  const current = new GunnerShot(game, menu.effectsGain);
  old.destroy();
  assert.equal(game.registry.get('gunnerShot'), current);
  playGunnerShot(game);
  assert.ok(clips.get('gunner-shot').isPlaying);
  current.destroy();
  assert.equal(game.registry.has('gunnerShot'), false);
  playGunnerShot(game);
  assert.equal(clips.size, 0);
});

test('музыка между волнами ждёт и видимой вкладки, и фокуса окна', (t) => {
  const [, , , game] = GameSceneFactory.scenes();
  const clips = recordClips(game);
  const { events } = game.game;
  let focused = true;
  t.mock.method(document, 'hasFocus', () => focused);
  t.after(() => { document.hidden = false; });
  for (let run = 0; run < 2; run++) {
    const { music, effects } = game.profile.createAudio(game);
    music.playForWave(1);
    const wave = clips.get('music-wave');
    focused = false;
    events.emit('blur');
    assert.equal(wave.isPaused, true);
    focused = true;
    events.emit('focus');
    assert.equal(wave.isPlaying, true);
    document.hidden = true;
    events.emit('hidden');
    assert.equal(wave.isPaused, true);
    focused = false;
    events.emit('blur');
    document.hidden = false;
    events.emit('visible');
    assert.equal(wave.isPaused, true);
    music.playForWave(10);
    const boss = clips.get('music-boss');
    assert.equal(boss.isPaused, true);
    music.setPaused(true);
    focused = true;
    events.emit('focus');
    assert.equal(boss.isPaused, true);
    music.setPaused(false);
    assert.equal(boss.isPlaying, true);
    music.destroy();
    effects.destroy();
    assert.equal(events.eventNames().length, 0);
  }
});

test('пауза во время перехода к боссу останавливает и возвращает оба трека', () => {
  const [, , , game] = GameSceneFactory.scenes();
  const clips = recordClips(game);
  const { music, effects } = game.profile.createAudio(game);
  music.playForWave(1);
  music.playForWave(10);
  const tracks = [clips.get('music-wave'), clips.get('music-boss')];
  assert.ok(tracks.every(track => track.isPlaying));
  music.setPaused(true);
  assert.ok(tracks.every(track => track.isPaused));
  music.setPaused(false);
  assert.ok(tracks.every(track => track.isPlaying));
  music.destroy();
  effects.destroy();
});

for (const search of ['', '?debug']) {
  test(`меню и бой делят обе громкости без записи в хранилище (${search || 'обычная игра'})`, () => {
    window.location.search = search;
    const [, , menu, game] = GameSceneFactory.scenes();
    const clips = recordClips(game);
    menu.musicGain.setVolume(0);
    menu.effectsGain.setVolume(0);

    const first = game.profile.createAudio(game);
    first.music.playForWave(1);
    first.effects.tankShot.play();
    const wave = clips.get('music-wave');
    const shot = clips.get('tank-shot');
    assert.equal(wave.volume, 0);
    assert.equal(shot.volume, 0);
    first.music.setVolume(0.7);
    assert.equal(wave.volume, 0.7);
    assert.equal(shot.volume, 0);
    first.effects.setVolume(0.5);
    assert.ok(shot.volume > 0);
    first.music.destroy();
    first.effects.destroy();
    assert.equal(clips.size, 0);
    assert.equal(menu.musicGain.volume, 0.7);
    assert.equal(menu.effectsGain.volume, 0.5);

    const next = game.profile.createAudio(game);
    next.music.playForWave(1);
    next.effects.tankShot.play();
    assert.notEqual(clips.get('music-wave'), wave);
    assert.equal(clips.get('music-wave').volume, 0.7);
    assert.equal(clips.get('tank-shot').volume, shot.volume);
    next.effects.setVolume(0);
    assert.equal(clips.get('tank-shot').volume, 0);
    assert.equal(clips.get('music-wave').volume, 0.7);
    next.music.setVolume(0);
    assert.equal(clips.get('music-wave').volume, 0);
    next.music.destroy();
    next.effects.destroy();
    assert.equal(clips.size, 0);
    assert.equal(menu.musicGain.volume, 0);
    assert.equal(menu.effectsGain.volume, 0);
  });
}
