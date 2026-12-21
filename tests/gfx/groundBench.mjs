// Изолированный замер слоя земли в Phaser. Сцены игры и хранилище игрока не нужны.
import Phaser from 'phaser';
import { createGroundMarks } from '@/gfx/groundMarks';
import { GAME } from '@/gameConfig';

// Оба варианта получают те же команды рисования, включая очистку старого зерна.
function renderStrips(scene) {
  const strips = new Map();
  return {
    createCanvas(key, w, h) {
      const rt = scene.add.renderTexture(0, 0, w, h).setOrigin(0);
      strips.set(key, rt);
      const ctx = {
        clearRect: (...args) => rt.clear(...args),
        fillRect(x, y, width, height) {
          rt.fill(parseInt(this.fillStyle.slice(1), 16), this.globalAlpha, x, y, width, height);
        },
      };
      return { key, getContext: () => ctx, refresh: () => rt.render() };
    },
    remove(key) {
      // Сами объекты RenderTexture уничтожает список сцены.
      strips.delete(key);
    },
    image: (x, y, key) => strips.get(key).setPosition(x, y),
  };
}

function measure(scene, mode) {
  const events = scene.events;
  const rt = mode === 'render';
  const textures = rt ? renderStrips(scene) : scene.textures;
  const marks = createGroundMarks({ events, textures, add: rt ? textures : scene.add }, false);
  const gl = scene.game.renderer.gl;
  const times = [];
  for (let frame = 0; frame < 60; frame++) {
    const start = performance.now();
    for (let i = 0; i < 12; i++) {
      const n = frame * 12 + i;
      marks.mark('fire', 128 + n * 131 % 1120, 40 + n * 79 % 550);
      if (mode === 'before') events.emit('postupdate');
    }
    events.emit('postupdate');
    gl?.finish();
    times.push(performance.now() - start);
  }
  const saved = marks.capture();
  if (gl && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)) throw Error('Ошибка WebGL');
  events.once('shutdown', () => {
    marks.destroy();
    if (scene.textures.getTextureKeys().some(key => key.startsWith('ground-'))) throw Error('Остались полосы');
    if (events.listenerCount('postupdate') > 0) throw Error('Остались подписки');
  });
  times.sort((a, b) => a - b);
  return { mode, p95: +times[56].toFixed(2), p99: +times[59].toFixed(2), ms: Math.round(times.reduce((a, b) => a + b)),
    cells: saved.length, bytes: JSON.stringify(saved).length };
}

const results = [];
const modes = ['before', 'canvas', 'render'];
// После прогрева каждый вариант дважды идёт первым, вторым и третьим.
const queue = [...modes];
for (const order of [modes, [...modes].reverse()]) {
  for (let i = 0; i < 3; i++) queue.push(...order.slice(i), ...order.slice(0, i));
}
new Phaser.Game({
  type: Phaser.AUTO, width: GAME.width, height: GAME.height, audio: { noAudio: true },
  scene: {
    create() {
      if (queue.length) {
        results.push(measure(this, queue.shift()));
        this.scene.restart();
        return;
      }
      const { cells, bytes } = results[0];
      if (results.some(r => r.cells !== cells || r.bytes !== bytes)) throw Error('Разная нагрузка');
      const samples = modes.map(mode => {
        const runs = results.slice(3).filter(r => r.mode === mode);
        return { mode, ms: runs.map(r => r.ms), p95: runs.map(r => r.p95), p99: runs.map(r => r.p99) };
      });
      document.body.textContent = JSON.stringify({ webgl: !!this.game.renderer.gl, cells, bytes, samples });
      this.game.destroy(true);
    },
  },
});
