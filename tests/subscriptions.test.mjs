// Громкость и подписки сцен без окна, аудиоустройств и хранилища игрока.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from './load.mjs';

globalThis.window = { location: { search: '' } };
globalThis.document = { hidden: false, hasFocus: () => true };
test.after(() => { delete globalThis.document; });
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null, setItem() {} },
});

const { GameSceneFactory } = await load('./src/scenes/GameSceneFactory.ts');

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

test('stop сохраняет подписки боя, destroy снимает их вместе с подпиской взрыва базы', async () => {
  const { BattleEffects } = await load('./src/sounds/BattleEffects.ts');
  const { EffectsVolume } = await load('./src/sounds/EffectsVolume.ts');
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

// Вместо аудиоустройства запоминаем громкость клипов в конце каждого перехода.
function recordClips(game) {
  const clips = new Map();
  game.game = { events: new EventEmitter() };
  game.registry = new Map();
  game.registry.remove = game.registry.delete;
  game.sound = {
    add(key, { volume }) {
      const clip = Object.assign(new EventEmitter(), {
        volume,
        play() { this.isPlaying = true; this.isPaused = false; },
        pause() { this.isPlaying = false; this.isPaused = true; },
        resume() { this.play(); },
        stop() { this.isPlaying = false; this.isPaused = false; },
        destroy() { clips.delete(key); },
      });
      clips.set(key, clip);
      return clip;
    },
  };
  game.tweens = {
    killTweensOf() {},
    add({ targets, volume }) { targets.volume = volume; },
  };
  return clips;
}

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
