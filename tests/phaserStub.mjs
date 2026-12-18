// Базовые классы и имена событий для проверок без запуска Phaser.
export class Scene {}
export const Scale = { Events: { RESIZE: 'resize' } };
export const Scenes = { Events: { SHUTDOWN: 'shutdown' } };
export const GameObjects = { Container: class {}, Image: class {} };
export const Physics = { Arcade: { Sprite: class {}, Image: class {} } };
export const Textures = { FilterMode: { NEAREST: 0 } };
export default { Scene, GameObjects, Physics, Scale, Scenes, Textures };
