// Тесты используют пути сборки, но вместо Phaser загружают заглушку.
// Сервер Vite живёт до конца файла: повторный load иначе снова поднимал бы окружение.
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after } from 'node:test';
import { createServer } from 'vite';
import { resolve } from '../vite.shared.ts';

const phaser = fileURLToPath(new URL('./phaserStub.mjs', import.meta.url));
const alias = { ...resolve.alias, phaser };
const servers = new Map();

function moduleUrl(path) {
  const normalized = path.replace(/\\/g, '/').replace(/^\.\//, '');
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}

function cacheDir(mode) {
  return join(tmpdir(), `tank-penetration-vite-tests-${process.pid}-${mode}`);
}

async function serverFor(mode) {
  const pending = servers.get(mode);
  if (pending) {
    return pending;
  }
  // Подарочная цена, дебаг и демо читают MODE при загрузке модуля, поэтому режим не смешивают.
  // Оболочки демо — android-demo и desktop-demo.
  const created = createServer({
    configFile: false,
    envDir: false,
    appType: 'custom',
    logLevel: 'error',
    mode,
    cacheDir: cacheDir(mode),
    clearScreen: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
    // Параллельные файлы иначе спорят за порт HMR, тестам сокет не нужен.
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    resolve: { alias },
  });
  servers.set(mode, created);
  return created;
}

async function closeServers() {
  const open = [...servers.values()];
  servers.clear();
  await Promise.all(open.map(async (pending) => {
    const modeServer = await pending;
    const mode = modeServer.config.mode;
    await modeServer.close();
    rmSync(cacheDir(mode), { recursive: true, force: true });
  }));
}

// Иначе открытый сервер Vite не даёт процессу файла завершиться.
after(() => closeServers());

export async function load(path, mode = 'development') {
  const server = await serverFor(mode);
  const runner = server.environments.ssr.runner;
  // Сохранения и дебаг читают хранилище при создании, поэтому модули каждый раз исполняются заново.
  runner.clearCache();
  return runner.import(moduleUrl(path));
}
