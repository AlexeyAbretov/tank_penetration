// Купленная и восстановленная техника ставится одинаково. Повторный вызов не дублирует спрайты.

import type Phaser from 'phaser';
import { BarbedWire } from '@/entities/BarbedWire';
import { FlameTank } from '@/entities/FlameTank';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { RocketSalvo } from '@/entities/RocketSalvo';
import { Tank } from '@/entities/tank/Tank';
import type { WavePurchases } from './WavePurchases';
import type { Gear } from './waveOffers';

export function installEquipment(scene: Phaser.Scene, tank: Tank, shop: WavePurchases, key: Gear): void {
  if (shop[key]) {
    return;
  }
  switch (key) {
    case 'wireOwned': {
      shop.wire = new BarbedWire(scene);
      return;
    }
    case 'machineGunOwned': {
      shop.machineGun = new MachineGun(scene);
      tank.attachToTurret(shop.machineGun, MachineGun.aimBox());
      return;
    }
    case 'laserOwned': {
      // Танк закрывает стык корпуса лазера с днищем.
      const hull = Tank.hullBox();
      const laser = new LaserDefense(scene);
      laser.setPosition(hull.x + hull.w / 2, hull.y + hull.h + LaserDefense.mount.belowBelly);
      tank.add(laser);
      tank.sendToBack(laser);
      shop.laser = laser;
      return;
    }
    case 'flameOwned': {
      const hull = Tank.hullBox();
      const flame = new FlameTank(scene);
      flame.setPosition(hull.x + hull.w / 2, hull.y - FlameTank.mount.aboveRoof - FlameTank.layout.trackY);
      tank.add(flame);
      shop.flame = flame;
      // Длинный ствол иначе уходит под корпус огнемёта. РСЗО остаётся сверху.
      tank.keepBarrelInFront();
      if (shop.salvo) {
        tank.bringToTop(shop.salvo);
      }
      return;
    }
    case 'salvoOwned': {
      const hull = Tank.hullBox();
      const salvo = new RocketSalvo(scene);
      salvo.setPosition(hull.x + hull.w / 2, hull.y - RocketSalvo.mount.aboveRoof - RocketSalvo.layout.wheelY);
      tank.add(salvo);
      shop.salvo = salvo;
      return;
    }
    default:
      shop[key] = true;
  }
}
