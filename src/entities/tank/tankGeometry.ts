// Геометрия танка и его навесок в координатах корпуса, башни и поля.
import { GAME } from '@/gameConfig';
import {
  TANK_GUN_FRAME,
  TANK_CRIT_FRAME,
  TANK_CRIT_BARREL_FRAME,
  TANK_DOUBLE_SHOT_FRAME,
  TANK_CASSETTE_BARREL_FRAME,
  TANK_HE_BARREL_FRAME,
  TANK_AP_BARREL_FRAME,
  TANK_INCENDIARY_BARREL_FRAME,
  TANK_INCENDIARY_CANS_FRAME,
  TANK_INCENDIARY_STRIPE_FRAME,
  TANK_HE_MARK_FRAME,
  TANK_AP_MARK_FRAME,
  TANK_HULL_FRAME,
  TANK_TURRET_FRAME,
} from '@/gfx/looks';

// Прямоугольник части в координатах её родителя, до поворота башни.
export type PartBox = { x: number; y: number; w: number; h: number };
type Point = { x: number; y: number };

export const spawn = { x: 76, y: 360 };
// Не смотрит назад и не в пол: угол зажат примерно от −49° до +49°.
export const aimMin = -0.85;
export const aimMax = 0.85;
// Сборка корпуса и башни. Просмотр спрайтов берёт те же числа, что и конструктор.
export const layout = {
  hullX: 8,
  hullY: 34,
  turretX: -7,
  turretY: 14,
  // Днище башни в её кадре. Вокруг этой точки крутится вся башня.
  turretOriginX: 48 / TANK_TURRET_FRAME.w,
  turretOriginY: 30 / TANK_TURRET_FRAME.h,
  // Корень ствола, где труба выходит из лба башни.
  gunX: 39,
  gunY: 7,
  gunOriginX: 1 / TANK_GUN_FRAME.w,
  gunOriginY: 6 / TANK_GUN_FRAME.h,
  // Середина днища башни. Вокруг неё крутится вся башня, поэтому низ не сходит с крыши.
  seatX: -7,
  seatY: 14,
  muzzleLength: 54,
};
// Целеуказатель крита. Ближе к дулу: пулемёт кончается раньше и деталь его не закрывает.
// rise поднимает низ на верх трубы. Луч в главы баланса не входит.
// beam: 'field' тянет луч до края поля боя, число — фиксированная длина в пикселях.
export const critLook = {
  along: 10,
  rise: 5,
  // На стволе крита целеуказатель садится на тонкую трубу после метки CRIT.
  barrelAlong: 54,
  barrelRise: 8,
  // На двойном стволе картинка выше базовой трубы: целеуказатель поднимается вместе с ней.
  doubleShotAlong: 10,
  doubleShotRise: 10,
  originX: 1 / TANK_CRIT_FRAME.w,
  originY: 7 / TANK_CRIT_FRAME.h,
  beam: 'field' as 'field' | number,
  beamH: 5,
  lensY: 4,
};
// Ствол крита встаёт на место базовой трубы. originY держит середину трубы на оси прицела.
export const critBarrelLook = {
  originX: 1 / TANK_CRIT_BARREL_FRAME.w,
  originY: 14 / TANK_CRIT_BARREL_FRAME.h,
};
// Двойной ствол встаёт на место базовой трубы. originY поднимает картинку: ось прицела проходит по нижней трубе.
export const doubleShotLook = {
  originX: 1 / TANK_DOUBLE_SHOT_FRAME.w,
  originY: 9 / TANK_DOUBLE_SHOT_FRAME.h,
};
// Ствол кассеты встаёт на место базовой трубы. originY держит середину трубы на оси прицела.
export const cassetteLook = {
  originX: 1 / TANK_CASSETTE_BARREL_FRAME.w,
  originY: 8 / TANK_CASSETTE_BARREL_FRAME.h,
};
// Ствол фугаса встаёт на место базовой трубы. originY держит середину трубы на оси прицела.
export const heBarrelLook = {
  originX: 1 / TANK_HE_BARREL_FRAME.w,
  originY: 12 / TANK_HE_BARREL_FRAME.h,
};
// Ствол бронебойного встаёт на место базовой трубы. originY держит середину трубы на оси прицела.
export const apBarrelLook = {
  originX: 1 / TANK_AP_BARREL_FRAME.w,
  originY: 9 / TANK_AP_BARREL_FRAME.h,
};
// Ствол зажигательного встаёт на место базовой трубы. originY держит середину трубы на оси прицела.
export const incendiaryBarrelLook = {
  originX: 1 / TANK_INCENDIARY_BARREL_FRAME.w,
  originY: 9 / TANK_INCENDIARY_BARREL_FRAME.h,
};
// Канистры и полоса на корпусе, в пикселях его кадра. Выхлоп на (18, 8) они не закрывают.
export const incendiaryLook = {
  hullX: 3,
  hullY: 13,
  originX: 0,
  originY: 0,
  stripeHullX: 32,
  stripeHullY: 16,
  stripeOriginX: 0,
  stripeOriginY: 0,
};
// Маркировка фугаса и бронебойного на борту башни, в пикселях её кадра.
// Вместе они не встречаются: обе садятся на одну пластину.
export const shellMarkLook = {
  turretX: 16,
  turretY: 13,
  originX: 0,
  originY: 0,
};

// Картинка с origin занимает прямоугольник (x, y, w, h) в системе своего родителя.
function boxAround(
  x: number,
  y: number,
  originX: number,
  originY: number,
  frame: { w: number; h: number },
): PartBox {
  return {
    x: x - originX * frame.w,
    y: y - originY * frame.h,
    w: frame.w,
    h: frame.h,
  };
}

// Корпус в координатах танка. Тряску сюда не кладём: её вычитает containsPoint.
export function hullBox(): PartBox {
  return boxAround(layout.hullX, layout.hullY, 0.5, 0.5, TANK_HULL_FRAME);
}

// Башня в координатах контейнера прицеливания, ещё без поворота.
export function turretBox(): PartBox {
  return boxAround(
    layout.turretX - layout.seatX,
    layout.turretY - layout.seatY,
    layout.turretOriginX,
    layout.turretOriginY,
    TANK_TURRET_FRAME,
  );
}

// Ствол в координатах контейнера прицеливания. imageX/imageY — где сейчас стоит картинка,
// вместе с откатом.
export function gunBox(imageX: number, imageY: number): PartBox {
  return boxAround(imageX, imageY, layout.gunOriginX, layout.gunOriginY, TANK_GUN_FRAME);
}

// Целеуказатель едет со стволом, в том числе на откате. Луч в этот прямоугольник не входит.
export function critDesignatorBox(
  gunX: number,
  gunY: number,
  along = critLook.along,
  rise = critLook.rise,
): PartBox {
  const look = critLook;
  return boxAround(
    gunX + along,
    gunY - rise,
    look.originX,
    look.originY,
    TANK_CRIT_FRAME,
  );
}

// Двойной ствол в координатах прицела. Дуло садится на правый край этой картинки.
export function doubleShotGunBox(imageX: number, imageY: number): PartBox {
  const look = doubleShotLook;
  return boxAround(imageX, imageY, look.originX, look.originY, TANK_DOUBLE_SHOT_FRAME);
}

// Ствол кассеты в координатах прицела. Дуло садится на правый край этой картинки.
export function cassetteGunBox(imageX: number, imageY: number): PartBox {
  const look = cassetteLook;
  return boxAround(imageX, imageY, look.originX, look.originY, TANK_CASSETTE_BARREL_FRAME);
}

// Ствол фугаса в координатах прицела. Дуло садится на правый край этой картинки.
export function heGunBox(imageX: number, imageY: number): PartBox {
  const look = heBarrelLook;
  return boxAround(imageX, imageY, look.originX, look.originY, TANK_HE_BARREL_FRAME);
}

// Ствол бронебойного в координатах прицела. Дуло садится на правый край этой картинки.
export function apGunBox(imageX: number, imageY: number): PartBox {
  const look = apBarrelLook;
  return boxAround(imageX, imageY, look.originX, look.originY, TANK_AP_BARREL_FRAME);
}

// Ствол зажигательного в координатах прицела. Дуло садится на правый край этой картинки.
export function incendiaryGunBox(imageX: number, imageY: number): PartBox {
  const look = incendiaryBarrelLook;
  return boxAround(imageX, imageY, look.originX, look.originY, TANK_INCENDIARY_BARREL_FRAME);
}

// Ствол крита в координатах прицела. Дуло садится на правый край этой картинки.
export function critGunBox(imageX: number, imageY: number): PartBox {
  const look = critBarrelLook;
  return boxAround(imageX, imageY, look.originX, look.originY, TANK_CRIT_BARREL_FRAME);
}

// Пиксель кадра корпуса в координатах танка, без тряски.
export function hullPixel(px: number, py: number): { x: number; y: number } {
  return {
    x: layout.hullX + (px - TANK_HULL_FRAME.w / 2),
    y: layout.hullY + (py - TANK_HULL_FRAME.h / 2),
  };
}

// Крепление канистр в координатах танка. С башней они не крутятся.
export function incendiaryCanAt(): { x: number; y: number } {
  const look = incendiaryLook;
  return hullPixel(look.hullX, look.hullY);
}

// Канистры в координатах танка. Тряску сюда не кладём: её вычитает containsPoint.
export function incendiaryCanBox(): PartBox {
  const at = incendiaryCanAt();
  const look = incendiaryLook;
  return boxAround(at.x, at.y, look.originX, look.originY, TANK_INCENDIARY_CANS_FRAME);
}

// Полоса на борту корпуса, в его координатах. С башней не крутится.
export function incendiaryStripeAt(): { x: number; y: number } {
  const look = incendiaryLook;
  return hullPixel(look.stripeHullX, look.stripeHullY);
}

export function incendiaryStripeBox(): PartBox {
  const at = incendiaryStripeAt();
  const look = incendiaryLook;
  return boxAround(at.x, at.y, look.stripeOriginX, look.stripeOriginY, TANK_INCENDIARY_STRIPE_FRAME);
}

// Пиксель кадра башни в координатах контейнера прицеливания, ещё без поворота.
export function turretPixel(px: number, py: number): { x: number; y: number } {
  return {
    x: layout.turretX - layout.seatX + (px - layout.turretOriginX * TANK_TURRET_FRAME.w),
    y: layout.turretY - layout.seatY + (py - layout.turretOriginY * TANK_TURRET_FRAME.h),
  };
}

// Маркировка на борту башни. Крутится вместе с ней.
export function shellMarkAt(): { x: number; y: number } {
  const look = shellMarkLook;
  return turretPixel(look.turretX, look.turretY);
}

export function heMarkBox(): PartBox {
  const at = shellMarkAt();
  const look = shellMarkLook;
  return boxAround(at.x, at.y, look.originX, look.originY, TANK_HE_MARK_FRAME);
}

export function apMarkBox(): PartBox {
  const at = shellMarkAt();
  const look = shellMarkLook;
  return boxAround(at.x, at.y, look.originX, look.originY, TANK_AP_MARK_FRAME);
}

// Деталь вышла за текущий прямоугольник корпуса или ствола.
export function sticksOut(inner: PartBox, outer: PartBox): boolean {
  return inner.x < outer.x
    || inner.y < outer.y
    || inner.x + inner.w > outer.x + outer.w
    || inner.y + inner.h > outer.y + outer.h;
}

// Дуло сидит у правого края нарисованной трубы с той же щелью, что у базового ствола.
export function muzzleAlong(box: PartBox, gunX: number): number {
  const base = gunBox(gunX, 0);
  const inset = base.x + base.w - gunX - layout.muzzleLength;
  return box.x + box.w - gunX - inset;
}

// Линза на правом краю целеуказателя. Отсюда луч идёт вдоль ствола.
export function critBeamAt(
  gunX: number,
  gunY: number,
  along = critLook.along,
  rise = critLook.rise,
): { x: number; y: number } {
  const box = critDesignatorBox(gunX, gunY, along, rise);
  return { x: box.x + box.w - 1, y: box.y + critLook.lensY };
}

// Длина запечённой текстуры. Для поля берём диагональ: иначе луч не достанет дальний угол.
export function critBeamBakePx(): number {
  const beam = critLook.beam;
  if (typeof beam === 'number' && beam > 0) {
    return Math.max(1, Math.round(beam));
  }
  return Math.max(1, Math.ceil(Math.hypot(GAME.width, GAME.bannerY)));
}

export function inBox(x: number, y: number, box: PartBox): boolean {
  return x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
}

// Точка танка → точка в контейнере прицеливания, обратный поворот башни.
export function intoAim(x: number, y: number, angle: number): { x: number; y: number } {
  const seat = layout;
  const dx = x - seat.seatX;
  const dy = y - seat.seatY;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: dx * cos + dy * sin,
    y: -dx * sin + dy * cos,
  };
}

// Точка в системе танка: localX/localY заданы от сиденья башни, angle её поворот.
export function mounted(angle: number, localX: number, localY: number): { x: number; y: number } {
  const seat = layout;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: seat.seatX + localX * cos - localY * sin,
    y: seat.seatY + localX * sin + localY * cos,
  };
}

// Конец ствола в системе танка, без учёта отката.
export function muzzleAt(angle: number): { x: number; y: number } {
  const gun = gunRest();
  return mounted(angle, gun.x + layout.muzzleLength, gun.y);
}

// Дуло при ровном стволе до правого края нарисованного поля.
// Широкое окно холст растягивает, а скорость снаряда от этого не растёт.
export function shellCrossPx(): number {
  return 1280 - (spawn.x + muzzleAt(0).x);
}

export function gunRest(): Point {
  return { x: layout.gunX - layout.seatX, y: layout.gunY - layout.seatY };
}

// Снаряд выходит из текущей трубы с учётом отката, без тряски корпуса.
export function shotAt(tank: Point, angle: number, gun: Point, length: number) {
  const point = mounted(angle, gun.x + length, gun.y);
  return { x: tank.x + point.x, y: tank.y + point.y, angle };
}

// На стволе крита целеуказатель стоит дальше по трубе и выше, иначе он закрывает метку CRIT.
// На двойном стволе картинка выше: целеуказатель и луч поднимаются вместе с ней.
export function critMount(doubleShot: boolean, crit: boolean): { along: number; rise: number } {
  const look = critLook;
  if (doubleShot) {
    return { along: look.doubleShotAlong, rise: look.doubleShotRise };
  }
  if (crit) {
    return { along: look.barrelAlong, rise: look.barrelRise };
  }
  return { along: look.along, rise: look.rise };
}

export function desiredAim(tank: Point, x: number, y: number): number {
  // Ствол не проходит через сиденье: он выше днища на gunY - seatY.
  // Угол считается так, чтобы линия ствола, а не ось, смотрела в цель.
  const { x: along, y: above } = gunRest();
  const vx = x - (tank.x + layout.seatX);
  const vy = y - (tank.y + layout.seatY);
  const rise = -above;
  const reach = Math.hypot(vx, vy);
  let angle = Math.atan2(vy, vx);
  if (reach > rise) {
    const phi = Math.atan2(-vy, vx);
    const base = Math.asin(rise / reach);
    const forward = (turn: number) => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const rx = along * c - above * s;
      const ry = along * s + above * c;
      return (vx - rx) * c + (vy - ry) * s;
    };
    const straight = base - phi;
    const other = Math.PI - base - phi;
    angle = forward(straight) >= forward(other) ? straight : other;
  }
  return Math.max(aimMin, Math.min(angle, aimMax));
}

// Решётка моторного отсека на корме крыши, в координатах контейнера танка.
export function exhaustAnchor(): { x: number; y: number } {
  return hullPixel(18, 8);
}
