// Купленная и восстановленная техника ставится одинаково. Повторный вызов не дублирует спрайты.

import type Phaser from 'phaser';
import { BarbedWire } from '@/entities/BarbedWire';
import { FlameTank } from '@/entities/FlameTank';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { Tank } from '@/entities/Tank/Tank';
import type { WavePurchases } from '../WavePurchases';

export function installEquipment(scene: Phaser.Scene, tank: Tank, shop: WavePurchases): void {
  if (shop.wireOwned && !shop.wire) {
    shop.wire = new BarbedWire(scene);
  }
  if (shop.machineGunOwned && !shop.machineGun) {
    shop.machineGun = new MachineGun(scene);
    tank.attachToTurret(shop.machineGun, MachineGun.aimBox());
  }
  if (shop.laserOwned && !shop.laser) {
    // Танк закрывает стык корпуса лазера с днищем.
    const hull = Tank.hullBox();
    const laser = new LaserDefense(scene);
    laser.setPosition(hull.x + hull.w / 2, hull.y + hull.h + LaserDefense.mount.belowBelly);
    tank.add(laser);
    tank.sendToBack(laser);
    shop.laser = laser;
  }
  if (shop.flameOwned && !shop.flame) {
    const hull = Tank.hullBox();
    const flame = new FlameTank(scene);
    flame.setPosition(hull.x + hull.w / 2, hull.y - FlameTank.mount.aboveRoof - FlameTank.layout.trackY);
    tank.add(flame);
    shop.flame = flame;
    // РСЗО остаётся сверху независимо от порядка покупки.
    if (shop.salvo) {
      tank.bringToTop(shop.salvo);
    }
  }
  if (shop.salvoOwned && !shop.salvo) {
    const hull = Tank.hullBox();
    const salvo = new RocketSalvo(scene);
    salvo.setPosition(hull.x + hull.w / 2, hull.y - RocketSalvo.mount.aboveRoof - RocketSalvo.layout.wheelY);
    tank.add(salvo);
    shop.salvo = salvo;
  }
}
