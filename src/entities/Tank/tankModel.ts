// Объёмный танк в World3D. Каждая деталь пришла длиной 100, масштаб берётся от спрайта.
// Башня, ствол и пулемёт крутятся вместе вокруг вертикали. Снаряд считает плоский прицел.

import Phaser from 'phaser';
import { TANK_GUN_FRAME, TANK_HULL_FRAME, TANK_TURRET_FRAME } from '../../gfx/looks';
import { parseObj, type ObjBounds, type ObjGeometry } from './wavefront';

// Длина каждой сетки по X в файле. Tripo вытянул корпус, башню, ствол и пулемёт на одно число.
const MODEL_SPAN = 100;
// Пиксель спрайта корпуса на одну единицу модели. Высота кадра почти совпадает.
const PX = TANK_HULL_FRAME.w / MODEL_SPAN;
// Окно вокруг корпуса: башня и пулемёт выше крыши, ствол у правого края.
const VIEW_W = 170;
const VIEW_H = 90;

type Part = {
  text: string;
  paint: string;
  file: string;
  image: string;
};

const PARTS = {
  hull: {
    text: 'tank3d-hull',
    paint: 'tank3d-hull-paint',
    file: 'assets/tank3d/hull.obj',
    image: 'assets/tank3d/hull.jpg',
  },
  turret: {
    text: 'tank3d-turret',
    paint: 'tank3d-turret-paint',
    file: 'assets/tank3d/turret.obj',
    image: 'assets/tank3d/turret.jpg',
  },
  gun: {
    text: 'tank3d-gun',
    paint: 'tank3d-gun-paint',
    file: 'assets/tank3d/gun.obj',
    image: 'assets/tank3d/gun.jpg',
  },
  mg: {
    text: 'tank3d-mg',
    paint: 'tank3d-mg-paint',
    file: 'assets/tank3d/mg.obj',
    image: 'assets/tank3d/mg.jpg',
  },
} as const satisfies Record<string, Part>;

export type TankModel = {
  view: Phaser.GameObjects.World3D;
  yaw: Phaser.GameObjects.Mesh3D;
  gun: Phaser.GameObjects.Mesh3D;
  gunRestX: number;
  mg: Phaser.GameObjects.Mesh3D;
  mgBounds: ObjBounds;
  parts: Phaser.GameObjects.Mesh3D[];
};

// Пиксель плоской картинки в единицах модели.
export function modelUnits(pixels: number): number {
  return pixels / PX;
}

type Seat = {
  x: number;
  y: number;
  originX: number;
  originY: number;
  scale: number;
};

type Picture = {
  hullX: number;
  hullY: number;
  seatX: number;
  seatY: number;
  turretOriginX: number;
  turretOriginY: number;
  gunX: number;
  gunY: number;
  gunOriginX: number;
  gunOriginY: number;
};

export function preloadTankModel(scene: Phaser.Scene): void {
  for (const part of Object.values(PARTS)) {
    scene.load.text(part.text, part.file);
    scene.load.image(part.paint, part.image);
  }
}

export function mountTankModel(scene: Phaser.Scene, layout: Picture): TankModel | null {
  if (scene.game.renderer.type !== Phaser.WEBGL) {
    return null;
  }
  try {
    return mount(scene, layout);
  } catch (error) {
    console.warn('Объёмный танк не собрался, остаются плоские картинки.', error);
    return null;
  }
}

function mount(scene: Phaser.Scene, layout: Picture): TankModel | null {
  const hull = read(scene, PARTS.hull);
  const turret = read(scene, PARTS.turret);
  const gun = read(scene, PARTS.gun);
  const mg = read(scene, PARTS.mg);
  if (!hull || !turret || !gun || !mg) {
    return null;
  }

  const midY = (hull.bounds.min[1] + hull.bounds.max[1]) / 2;
  let view: Phaser.GameObjects.World3D | undefined;
  try {
    view = new Phaser.GameObjects.World3D(
      scene,
      layout.hullX,
      layout.hullY,
      Math.round(VIEW_W * PX),
      Math.round(VIEW_H * PX),
    );
    view.camera.setPosition(0, midY, 200).lookAt(0, midY, 0).setOrthographic(VIEW_H, 1, 500);

    const hullMesh = addPart(view, 'hull', hull, PARTS.hull.paint, 0, 0, 1);
    // Сиденье башни на крыше. Плоский прицел считает его в пикселях вниз, модель — вверх.
    const seatX = (layout.seatX - layout.hullX) / PX;
    const seatY = midY - (layout.seatY - layout.hullY) / PX;
    const yaw = view.addContainer(seatX, seatY, 0);

    const turretScale = TANK_TURRET_FRAME.w / TANK_HULL_FRAME.w;
    const turretMesh = addPart(view, 'turret', turret, PARTS.turret.paint, 0, 0, turretScale);
    seat(turretMesh, turret.bounds, {
      x: 0,
      y: 0,
      originX: layout.turretOriginX,
      originY: layout.turretOriginY,
      scale: turretScale,
    });
    yaw.add(turretMesh);

    const gunScale = TANK_GUN_FRAME.w / TANK_HULL_FRAME.w;
    const gunMesh = addPart(view, 'gun', gun, PARTS.gun.paint, 0, 0, gunScale);
    seat(gunMesh, gun.bounds, {
      x: layout.gunX - layout.seatX,
      y: layout.gunY - layout.seatY,
      originX: layout.gunOriginX,
      originY: layout.gunOriginY,
      scale: gunScale,
    });
    yaw.add(gunMesh);

    const mgMesh = addPart(view, 'mg', mg, PARTS.mg.paint, 0, 0, 1);
    mgMesh.setVisible(false);
    yaw.add(mgMesh);

    return {
      view,
      yaw,
      gun: gunMesh,
      gunRestX: gunMesh.x,
      mg: mgMesh,
      mgBounds: mg.bounds,
      parts: [hullMesh, turretMesh, gunMesh, mgMesh],
    };
  } catch (error) {
    view?.destroy();
    throw error;
  }
}

// Пулемёт садится на ту же точку, что его плоская картинка, и картинка прячется.
export function seatMachineGun(model: TankModel, part: Phaser.GameObjects.GameObject): void {
  const mount = part as Phaser.GameObjects.Container;
  const image = mount.list?.[0] as Phaser.GameObjects.Image | undefined;
  if (image && image.width > 0) {
    seat(model.mg, model.mgBounds, {
      x: mount.x,
      y: mount.y,
      originX: image.originX,
      originY: image.originY,
      scale: image.width / TANK_HULL_FRAME.w,
    });
    image.setVisible(false);
  }
  model.mg.setVisible(true);
}

function read(scene: Phaser.Scene, part: Part): ObjGeometry | null {
  if (!scene.cache.text.exists(part.text) || !scene.textures.exists(part.paint)) {
    return null;
  }
  const text = scene.cache.text.get(part.text);
  if (typeof text !== 'string' || text.length === 0) {
    return null;
  }
  const geometry = parseObj(text);
  if (geometry.vertices.length / 3 > 65535 || geometry.indices.length === 0) {
    return null;
  }
  return geometry;
}

function addPart(
  view: Phaser.GameObjects.World3D,
  key: string,
  geometry: ObjGeometry,
  paint: string,
  x: number,
  y: number,
  scale: number,
): Phaser.GameObjects.Mesh3D {
  view.createGeometry(key, geometry.vertices, geometry.uvs, geometry.indices, geometry.normals);
  return view
    .addMesh(x, y, 0, key, paint)
    .setScale(scale, scale, scale)
    .setDoubleSided();
}

// Точка origin картинки совпадает с той же точкой на сетке. Координаты родителя: X вправо, Y вниз.
function seat(mesh: Phaser.GameObjects.Mesh3D, box: ObjBounds, place: Seat): void {
  const pointX = box.min[0] + place.originX * (box.max[0] - box.min[0]);
  const pointY = box.max[1] - place.originY * (box.max[1] - box.min[1]);
  mesh.setPosition(place.x / PX - pointX * place.scale, -place.y / PX - pointY * place.scale, mesh.z);
  mesh.setScale(place.scale, place.scale, place.scale);
}
