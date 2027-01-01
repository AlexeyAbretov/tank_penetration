// Сцена для проверки слоёв, отката и срока жизни навесок без запуска клиента.
import EventEmitter from 'eventemitter3';
import { GameObjects } from './phaserStub.mjs';

export function fieldScene() {
  const images = new Set();
  const texture = { get: () => ({ width: 4096 }), setFilter() {} };
  return {
    images,
    events: new EventEmitter(),
    textures: { exists: () => true, get: () => texture },
    tweens: {
      killTweensOf() {},
      add(config) { this.recoil = config; },
    },
    add: {
      image(x, y, key) {
        const image = {
          x, y, texture: { key },
          setTexture(key) { this.texture.key = key; },
          setPosition(x, y) { Object.assign(this, { x, y }); },
          setVisible(value) { this.visible = value; },
          setCrop(...args) { this.crop = args; },
          setOrigin() {}, setVertexRoundMode() {}, setTint() {}, clearTint() {},
          destroy() { images.delete(this); },
        };
        images.add(image);
        return image;
      },
      container(x, y) { return new GameObjects.Container(null, x, y).setRotation(0); },
      existing() {},
      particles() { return { setPosition() {}, destroy() {}, setDepth() {} }; },
    },
  };
}
