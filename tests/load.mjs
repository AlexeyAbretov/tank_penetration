// Тесты используют пути сборки, но вместо Phaser загружают заглушку.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module: { resolve } } = await runnerImport('./vite.shared.ts');
const phaser = fileURLToPath(new URL('./phaserStub.mjs', import.meta.url));

export async function load(path) {
  const { module } = await runnerImport(path, {
    resolve: { alias: { ...resolve.alias, phaser } },
  });
  return module;
}
