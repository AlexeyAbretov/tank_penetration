// Однофайловая сборка сверяет пути в готовом коде игры до подмены на data:.
import fs from 'node:fs';
import path from 'node:path';

type PackedFile = readonly [name: string, mime: string, mode?: 'debug'];

// Ищем «каталог/файл.расширение» независимо от packedFiles. Папка icons принадлежит оболочкам.
// Одного имени каталога мало: в Phaser встречается строка «audio/».
const gamePath = /(["'`])(?:\.?\/)?((?!icons\/)[\w-]+\/[^"'`\r\n]+\.\w+)\1/g;

export function packGameFiles(page: string, files: readonly PackedFile[], debug: boolean): string {
  const declared = new Map<string, string>();
  const debugOnly = new Set<string>();
  const repeatedFiles = new Set<string>();
  for (const [name, mime, mode] of files) {
    if (declared.has(name)) repeatedFiles.add(name);
    declared.set(name, mime);
    if (mode === 'debug') debugOnly.add(name);
  }

  const used = new Set<string>();
  const repeatedPaths = new Set<string>();
  for (const [, , name] of page.matchAll(gamePath)) {
    if (used.has(name)) repeatedPaths.add(name);
    used.add(name);
  }

  const errors: string[] = [];
  function report(label: string, names: string[]) {
    if (names.length) errors.push(`${label}: ${names.sort().join(', ')}`);
  }
  const expected = [...declared.keys()].filter(name => debug || !debugOnly.has(name));
  report('Нет в packedFiles', [...used].filter(name => !declared.has(name)));
  report('Нет в игре', expected.filter(name => !used.has(name)));
  report('Повторы в packedFiles', [...repeatedFiles]);
  report('Повторы в игре', [...repeatedPaths]);
  if (!debug) report('Ресурсы отладки в сборке игрока', [...debugOnly].filter(name => used.has(name)));
  report('Нет в public', expected.filter(name => !fs.existsSync(path.join('public', name))));
  if (errors.length) throw new Error(errors.join('\n'));

  return page.replace(gamePath, (_, quote, name) => {
    const base64 = fs.readFileSync(path.join('public', name), 'base64');
    return `${quote}data:${declared.get(name)};base64,${base64}${quote}`;
  });
}
