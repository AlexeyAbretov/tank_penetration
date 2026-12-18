// Громкость и подписки сцен без окна, аудиоустройств и хранилища игрока.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { runnerImport } from 'vite';

globalThis.window = { location: { search: '' } };
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null, setItem() {} },
});

async function load(path) {
  const { module } = await runnerImport(path, {
    configFile: false,
    resolve: { alias: { phaser: resolve('tests/phaserStub.mjs') } },
  });
  return module;
}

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

test('пауза во время перехода к боссу останавливает и возвращает оба трека', () => {
  const [, , , game] = GameSceneFactory.scenes();
  const clips = recordClips(game);
  const { music, effects } = game.createAudio(game);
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

    const first = game.createAudio(game);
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

    const next = game.createAudio(game);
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
