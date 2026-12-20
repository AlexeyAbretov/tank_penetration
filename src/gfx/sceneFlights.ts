// У каждого вида эффекта свой список полётов и одна подписка до остановки сцены.
import Phaser from 'phaser';

export type Flight = {
  image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  spin: number;
  age: number;
  lifeMs: number;
};

export function sceneFlights<T extends Flight>(step: (flight: T, dt: number) => void) {
  const flights = new WeakMap<Phaser.Scene, T[]>();

  return (scene: Phaser.Scene): T[] => {
    const existing = flights.get(scene);
    if (existing) {
      return existing;
    }
    const bag: T[] = [];
    flights.set(scene, bag);
    const onUpdate = (_time: number, delta: number) => {
      // Пауза останавливает часы, но сцена продолжает получать UPDATE.
      if (scene.time.paused) {
        return;
      }
      const dt = Math.min(delta, 64) / 1000;
      const ms = dt * 1000;
      for (let i = bag.length - 1; i >= 0; i -= 1) {
        const flight = bag[i];
        if (!flight || !flight.image.active) {
          bag.splice(i, 1);
          continue;
        }
        flight.age += ms;
        if (flight.age >= flight.lifeMs) {
          flight.image.destroy();
          bag.splice(i, 1);
          continue;
        }
        step(flight, dt);
      }
    };
    scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
      for (const flight of bag) {
        if (flight.image.active) {
          flight.image.destroy();
        }
      }
      bag.length = 0;
      flights.delete(scene);
    });
    return bag;
  };
}
