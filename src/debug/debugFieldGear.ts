// Декор базы читает эти флаги. Скрытая техника и колючка рисуют поле как до покупки.
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import { ShowGear } from './ShowGear';
import { ShowWire } from './ShowWire';

export function debugFieldGear(purchases: Readonly<WavePurchases>) {
  return {
    get machineGunOwned(): boolean {
      return ShowGear.isEnabled && purchases.machineGunOwned;
    },
    get wireOwned(): boolean {
      return ShowWire.isEnabled && purchases.wireOwned;
    },
    get flameOwned(): boolean {
      return ShowGear.isEnabled && purchases.flameOwned;
    },
    get laserOwned(): boolean {
      return ShowGear.isEnabled && purchases.laserOwned;
    },
    get salvoOwned(): boolean {
      return ShowGear.isEnabled && purchases.salvoOwned;
    },
  };
}
