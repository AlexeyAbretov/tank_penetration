// Обычная и однофайловая сборки ищут модули от корня src, как paths в tsconfig.json.
import { fileURLToPath } from 'node:url';

export const resolve = {
  alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
};
