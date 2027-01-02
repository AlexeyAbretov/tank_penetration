// Базовые классы и имена событий для проверок без запуска Phaser.
import EventEmitter from 'eventemitter3';

class ArcadeImage extends EventEmitter {
  constructor(scene, x, y) {
    super();
    Object.assign(this, { scene, x, y, active: true, frame: { name: '0' } });
    this.body = { setAllowGravity() {}, setSize() {}, setOffset() {} };
  }
  setDepth() {}
  setScale() {}
  setFlipX() {}
  setPosition(x, y) { Object.assign(this, { x, y }); return this; }
  setRotation(angle) { this.rotation = angle; }
  setVelocity(x, y) { this.body.velocity = { x, y }; }
  setFrame(frame) { this.frame.name = String(frame); }
}

class ArcadeSprite extends ArcadeImage {
  preUpdate() {}
  constructor(scene, x, y, key) {
    super(scene, x, y);
    this.texture = { key };
    this.anims = { stop() {} };
    this.body.setImmovable = () => {};
    this.body.stop = () => {};
    this.displayHeight = 64;
  }
  setOrigin(x, y) { this.originY = y; }
  setDepth(depth) { this.depth = depth; }
  setTexture(key) { this.texture.key = key; }
  play() {}
  setTint() {}
  setTintFill() {}
  clearTint() {}
}

const math = {
  Linear: (from, to, t) => from + (to - from) * t,
  Vector2: class {},
  Angle: {
    Wrap: angle => Math.atan2(Math.sin(angle), Math.cos(angle)),
    Between: (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1),
  },
  Clamp: (value, min, max) => Math.min(max, Math.max(min, value)),
  RadToDeg: (radians) => (radians * 180) / Math.PI,
  Between: min => min,
  FloatBetween: (min, max) => (min + max) / 2,
  Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1) },
};

export class Scene {}
export const Scale = { Events: { RESIZE: 'resize' } };
export const Scenes = { Events: { SHUTDOWN: 'shutdown', UPDATE: 'update', POST_UPDATE: 'postupdate', PRE_UPDATE: 'preupdate' } };
export const GameObjects = {
  Container: class extends EventEmitter {
    constructor(scene, x, y) {
      super();
      this.scene = scene;
      this.list = [];
      Object.assign(this, { x, y });
    }
    add(child) {
      const kids = Array.isArray(child) ? child : [child];
      this.list.push(...kids);
      return this;
    }
    getIndex(child) { return this.list.indexOf(child); }
    addAt(child, index) { this.list.splice(index, 0, child); return this; }
    bringToTop(child) {
      const index = this.list.indexOf(child);
      if (index >= 0) {
        this.list.splice(index, 1);
        this.list.push(child);
      }
      return this;
    }
    sendToBack(child) {
      const index = this.list.indexOf(child);
      if (index >= 0) {
        this.list.splice(index, 1);
        this.list.unshift(child);
      }
      return this;
    }
    setPosition(x, y) { Object.assign(this, { x, y }); }
    setRotation(angle) { this.rotation = angle; return this; }
    setDepth() { return this; }
    setSize() { return this; }
    setVisible(visible) { this.visible = visible; return this; }
  },
  Image: class {
    setDisplaySize() {}
    setDepth() {}
  },
  Events: { DESTROY: 'destroy' },
  Particles: { ParticleEmitter: class {} },
};
export const Physics = { Arcade: { Sprite: ArcadeSprite, Image: ArcadeImage } };
export const Textures = { FilterMode: { NEAREST: 0, LINEAR: 1 } };
const Input = {
  Keyboard: {
    KeyCodes: {
      B: 66, C: 67, F: 70, H: 72, J: 74, K: 75, L: 76, O: 79, P: 80, U: 85,
      PLUS: 187, NUMPAD_ADD: 107, ZERO: 48, NUMPAD_ZERO: 96,
    },
    JustDown(key) {
      const down = key.justDown;
      key.justDown = false;
      return down;
    },
  },
};
const Animations = { Events: { ANIMATION_COMPLETE: 'animationcomplete' } };
const BlendModes = { ADD: 1 };
const TintModes = { MULTIPLY: 0, FILL: 1 };
const Geom = { Rectangle: class {}, Circle: class {} };
const Core = { Events: { BLUR: 'blur', FOCUS: 'focus', HIDDEN: 'hidden', VISIBLE: 'visible' } };
export default { Scene, GameObjects, Physics, Scale, Scenes, Core, Textures, Input, Animations, BlendModes, TintModes, Geom, Math: math };
