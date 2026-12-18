// Фабрике для проверки сохранений нужны только базовые классы сцен и сущностей.
export class Scene {}
export const GameObjects = { Container: class {}, Image: class {} };
export const Physics = { Arcade: { Sprite: class {}, Image: class {} } };
export default { Scene, GameObjects, Physics };
