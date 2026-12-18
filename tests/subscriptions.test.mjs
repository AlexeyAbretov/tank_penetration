// Подписки одного запуска сцены без окна, аудиоустройств и хранилища игрока.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { runnerImport } from 'vite';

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

test('при каждом входе в меню работает только текущая подписка на размер и громкость', async () => {
  const { MainMenuScene } = await load('./src/scenes/MainMenuScene.ts');
  const { ImpactSounds } = await load('./src/sounds/ImpactSounds.ts');
  const menu = new MainMenuScene({});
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
  const registry = new Map();
  registry.remove = registry.delete;
  const effects = new BattleEffects({ registry });
  const clips = [...effects.clips, effects.tankDeath];
  const updates = new Set();
  for (const clip of clips) {
    clip.applyGain = () => updates.add(clip);
  }
  let other = 0;
  const unsubscribe = effects.gain.follow(() => other++);
  effects.stop();
  effects.setVolume(0);
  assert.equal(updates.size, clips.length);
  updates.clear();
  effects.destroy();
  effects.setVolume(1);
  assert.equal(updates.size, 0);
  assert.equal(other, 2);
  unsubscribe();
  unsubscribe();
  effects.setVolume(0);
  assert.equal(other, 2);
});
