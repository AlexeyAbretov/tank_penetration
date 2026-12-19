// Тесты используют пути сборки, но вместо Phaser загружают заглушку.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module: { resolve } } = await runnerImport('./vite.shared.ts');
const phaser = fileURLToPath(new URL('./phaserStub.mjs', import.meta.url));

export async function load(path, mode = 'development') {
  const { module } = await runnerImport(path, {
    mode,
    resolve: { alias: { ...resolve.alias, phaser } },
  });
  return module;
}
