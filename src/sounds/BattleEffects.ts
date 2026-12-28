// Звуки боя, кроме музыки. Пауза и рестарт сцены глушат их одним вызовом.
// stop при гибели базы взрыв базы не трогает: он доигрывает.
// Новый клип добавляется здесь: поле и строка в clips. Сцена список не знает.
// gunnerShot, boomSounds, nuclearExplosion, голос тяжёлого танка, шум винтов дрономатки, гул БТР, гул САУ и пуск ракеты сами кладут себя в registry.
// Их всё равно создаём здесь, иначе пауза и destroy их не найдут.

import type Phaser from 'phaser';
import { BoomSounds } from './BoomSounds';
import { AssaultExplosion } from './AssaultExplosion';
import { BulletHitTank } from './BulletHitTank';
import type { EffectsVolume } from './EffectsVolume';
import { Descent } from './Descent';
import { BtrSounds } from './BtrSounds';
import { DroneCarrierSounds } from './DroneCarrierSounds';
import { ForceFieldSound } from './ForceFieldSound';
import { GunnerShot } from './GunnerShot';
import { HeavyTankSounds } from './HeavyTankSounds';
import { HowitzerSounds } from './HowitzerSounds';
import { ImpactSounds } from './ImpactSounds';
import { InfantryDeath } from './InfantryDeath';
import { IonCannonSounds } from './IonCannonSounds';
import { LaserShot } from './LaserShot';
import { NuclearExplosion } from './NuclearExplosion';
import { VehicleExplosion } from './VehicleExplosion';
import { RocketBurst } from './RocketBurst';
import { RocketSounds } from './RocketSounds';
import { TankDeath } from './TankDeath';
import { TankMgShot } from './TankMgShot';
import { TankShot } from './TankShot';

// play у каждого клипа свой, поэтому в общий контракт он не входит.
type EffectClip = {
  setPaused(paused: boolean): void;
  stop(): void;
  destroy(): void;
};

export class BattleEffects {
  readonly tankShot: TankShot;
  readonly tankMgShot: TankMgShot;
  readonly laserShot: LaserShot;
  readonly descent: Descent;
  readonly forceField: ForceFieldSound;
  readonly ionCannon: IonCannonSounds;
  readonly rocketBurst: RocketBurst;
  readonly gunnerShot: GunnerShot;
  readonly bulletHit: BulletHitTank;
  readonly rocketSounds: RocketSounds;
  readonly boomSounds: BoomSounds;
  readonly nuclearExplosion: NuclearExplosion;
  readonly impacts: ImpactSounds;
  readonly assaultExplosion: AssaultExplosion;
  readonly vehicleExplosion: VehicleExplosion;
  readonly heavyTank: HeavyTankSounds;
  readonly droneCarrier: DroneCarrierSounds;
  readonly btr: BtrSounds;
  readonly howitzer: HowitzerSounds;
  readonly infantryDeath: InfantryDeath;
  readonly tankDeath: TankDeath;
  private readonly clips: EffectClip[];

  constructor(scene: Phaser.Scene, private readonly gain: EffectsVolume) {
    this.tankShot = new TankShot(scene, this.gain);
    this.tankMgShot = new TankMgShot(scene, this.gain);
    this.laserShot = new LaserShot(scene, this.gain);
    this.descent = new Descent(scene, this.gain);
    this.forceField = new ForceFieldSound(scene, this.gain);
    this.ionCannon = new IonCannonSounds(scene, this.gain);
    this.rocketBurst = new RocketBurst(scene, this.gain);
    this.gunnerShot = new GunnerShot(scene, this.gain);
    this.bulletHit = new BulletHitTank(scene, this.gain);
    this.rocketSounds = new RocketSounds(scene, this.gain);
    this.boomSounds = new BoomSounds(scene, this.gain);
    this.nuclearExplosion = new NuclearExplosion(scene, this.gain);
    this.impacts = new ImpactSounds(scene, this.gain);
    this.assaultExplosion = new AssaultExplosion(scene, this.gain);
    this.vehicleExplosion = new VehicleExplosion(scene, this.gain);
    this.heavyTank = new HeavyTankSounds(scene, this.gain);
    this.droneCarrier = new DroneCarrierSounds(scene, this.gain);
    this.btr = new BtrSounds(scene, this.gain);
    this.howitzer = new HowitzerSounds(scene, this.gain);
    this.infantryDeath = new InfantryDeath(scene, this.gain);
    this.tankDeath = new TankDeath(scene, this.gain);
    // Взрыв базы сюда не входит: пауза до него не доходит, stop при гибели его не обрывает.
    this.clips = [
      this.tankShot,
      this.tankMgShot,
      this.laserShot,
      this.descent,
      this.forceField,
      this.ionCannon,
      this.rocketBurst,
      this.gunnerShot,
      this.bulletHit,
      this.rocketSounds,
      this.boomSounds,
      this.nuclearExplosion,
      this.impacts,
      this.assaultExplosion,
      this.vehicleExplosion,
      this.heavyTank,
      this.droneCarrier,
      this.btr,
      this.howitzer,
      this.infantryDeath,
    ];
  }

  get volume(): number {
    return this.gain.volume;
  }

  setVolume(level: number): void {
    this.gain.setVolume(level);
  }

  setPaused(paused: boolean): void {
    for (const clip of this.clips) {
      clip.setPaused(paused);
    }
  }

  // Гибель базы. Взрыв базы не входит в clips и этим вызовом не обрывается.
  stop(): void {
    for (const clip of this.clips) {
      clip.stop();
    }
  }

  destroy(): void {
    this.stop();
    for (const clip of this.clips) {
      clip.destroy();
    }
    this.tankDeath.destroy();
  }
}
