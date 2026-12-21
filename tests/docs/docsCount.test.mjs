// Текущие тексты называют то же число способностей, что ABILITY_IDS.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { load } from '../load.mjs';

const { ABILITY_IDS } = await load('./src/abilities/abilityIds.ts');
const root = fileURLToPath(new URL('../..', import.meta.url));

const COUNT_WORDS = {
  1: ['одна', 'одной'],
  2: ['две', 'двух'],
  3: ['три', 'трёх', 'трех'],
  4: ['четыре', 'четырёх', 'четырех'],
  5: ['пять', 'пяти'],
  6: ['шесть', 'шести'],
  7: ['семь', 'семи'],
  8: ['восемь', 'восьми'],
  9: ['девять', 'девяти'],
  10: ['десять', 'десяти'],
  11: ['одиннадцать', 'одиннадцати'],
  12: ['двенадцать', 'двенадцати'],
};

const snapshots = new Set([
  'game-review.md',
  join('docs', 'refactoring-plan.md'),
  join('docs', 'architecture-review.md'),
].map((path) => path.split(/[\\/]/).join(sep)));

const roots = ['README.md', 'AGENTS.md', 'docs', '.agents', '.cursor', 'src', 'tests'];
const textFile = /\.(md|mdc|ts|mjs)$/;

function filesUnder(path, found = []) {
  const rel = relative(root, path);
  if (snapshots.has(rel) || rel === join('tests', 'docs', 'docsCount.test.mjs')) {
    return found;
  }
  if (!statSync(path).isDirectory()) {
    if (textFile.test(path)) {
      found.push(path);
    }
    return found;
  }
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.isDirectory() && (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'release')) {
      continue;
    }
    filesUnder(join(path, entry.name), found);
  }
  return found;
}

function currentFiles() {
  const found = [];
  for (const name of roots) {
    filesUnder(join(root, name), found);
  }
  return found;
}

function stalePattern(count) {
  const words = Object.entries(COUNT_WORDS)
    .filter(([value]) => Number(value) !== count)
    .flatMap(([, forms]) => forms);
  const number = words.map((word) => `(?<![а-яёА-ЯЁ])${word}(?![а-яёА-ЯЁ])`).join('|');
  // Родительный множественного: «семь способностей», «семь откатов», «откат семи способностей».
  const total = 'способностей|откатов';
  return new RegExp(
    `(?:${number})(?:\\s+\\S+){0,4}\\s*(?:${total})|(?:${total})(?:\\s+\\S+){0,4}\\s*(?:${number})`,
    'giu',
  );
}

test('текущие тексты называют число способностей из ABILITY_IDS', () => {
  const pattern = stalePattern(ABILITY_IDS.length);
  const misses = [];
  for (const file of currentFiles()) {
    const text = readFileSync(file, 'utf8');
    pattern.lastIndex = 0;
    const hit = pattern.exec(text);
    if (hit) {
      const line = text.slice(0, hit.index).split('\n').length;
      misses.push(`${relative(root, file)}:${line}: ${hit[0]}`);
    }
  }
  assert.deepEqual(misses, []);
});
