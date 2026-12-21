// Проверка однофайловой сборки на коротких фрагментах без запуска игры.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { load } from '../load.mjs';

const { packGameFiles } = await load('./vite.packedFiles.ts');
const coin = ['assets/ui/coin-mark.png', 'image/png'];
const score = ['assets/ui/score-mark.png', 'image/png'];
const damage = ['assets/abilities/enemy-damage-icon.png', 'image/png', 'debug'];

test('повтор пути в игре не скрывает пропуск другого при том же числе ссылок', () => {
  const page = `load('assets/ui/coin-mark.png', "assets/ui/coin-mark.png")`;
  assert.throws(() => packGameFiles(page, [coin, score], false), {
    message: 'Нет в игре: assets/ui/score-mark.png\nПовторы в игре: assets/ui/coin-mark.png',
  });
});

test('новый путь вне списка и повтор в packedFiles видны в одной ошибке', () => {
  const page = 'load("assets/ui/coin-mark.png", "sprites/new.png")';
  assert.throws(() => packGameFiles(page, [coin, coin], false), {
    message: 'Нет в packedFiles: sprites/new.png\nПовторы в packedFiles: assets/ui/coin-mark.png',
  });
});

test('ссылка и запись в списке не заменяют отсутствующий файл', () => {
  const missing = ['audio/music/missing-test.ogg', 'audio/ogg'];
  assert.throws(() => packGameFiles('"audio/music/missing-test.ogg"', [missing], false), /Нет в public: audio\/music\/missing-test\.ogg/);
});

test('иконка урона обязательна только в дебаге и запрещена в сборке игрока', () => {
  const page = '"assets/abilities/enemy-damage-icon.png"';
  assert.equal(packGameFiles('', [damage], false), '');
  assert.throws(() => packGameFiles(page, [damage], false), /Ресурсы отладки/);
  assert.throws(() => packGameFiles('', [damage], true), /Нет в игре/);
  assert.match(packGameFiles(page, [damage], true), /^"data:image\/png;base64,/);
});

test('в HTML попадает содержимое файла, а иконки оболочек и строки Phaser остаются как есть', () => {
  const rest = '"icons/icon-192.png", "./icons/apple-touch-icon.png", "audio/"';
  const data = readFileSync('public/assets/ui/coin-mark.png', 'base64');
  const page = packGameFiles('`assets/ui/coin-mark.png`, ' + rest, [coin], false);
  assert.equal(page, '`data:image/png;base64,' + data + '`, ' + rest);
});
