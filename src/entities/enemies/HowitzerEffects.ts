// Выхлоп и гул живут до ухода САУ за край. Колеи могут пережить даже разрезанный корпус.

import Phaser from 'phaser';
import { GAME } from '@/gameConfig';
import { exhaustAt } from '@/gfx/engine';
import { ensureTrackRut, trackRutFadeMs, trackRutKey } from '@/gfx/trackRut';
import { wreckBurnAt, wreckFociAt, type WreckBurn } from '@/gfx/wreckBurn';
import { syncHowitzerEngine } from '@/sounds/HowitzerSounds';
import type { Howitzer } from './Howitzer';

type RutPass = {
  y: number;
  left: number;
  right: number;
  ribbons: Phaser.GameObjects.TileSprite[];
};

export class HowitzerEffects {
  private exhaust?: Phaser.GameObjects.Particles.ParticleEmitter;
  private burn?: WreckBurn;
  private wreckTimer?: Phaser.Time.TimerEvent;
  private passes: RutPass[] = [];
  private readonly fading = new Set<Phaser.GameObjects.TileSprite>();
  private detached = false;

  constructor(private readonly scene: Phaser.Scene, private readonly model: typeof Howitzer) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
  }

  update(unit: Howitzer, onStage: boolean): void {
    // Восстановленной машине нужна колея уже на первом кадре паузы.
    if (unit.active && !unit.outOfCombat) {
      this.layRuts(unit);
    }
    if (!onStage) {
      this.stopEngine();
      return;
    }
    const { placed, frame, exhaustPort } = this.model;
    const x = unit.x + (exhaustPort.x - placed.originX * frame.w) * unit.scaleX;
    const y = unit.y + (exhaustPort.y - placed.originY * frame.h) * unit.scaleY;
    if (!this.exhaust) {
      syncHowitzerEngine(this.scene, true);
      this.exhaust = exhaustAt(this.scene, x, y, 1.15 * unit.scaleX, 'southeast');
    } else if (this.exhaust.x !== x || this.exhaust.y !== y) {
      this.exhaust.setPosition(x, y);
    }
  }

  stopEngine(): void {
    if (this.exhaust) {
      syncHowitzerEngine(this.scene, false);
      this.exhaust.destroy();
      this.exhaust = undefined;
    }
  }

  ignite(unit: Howitzer): void {
    const { frame, wreckFit, wreckFoci, wreckMs } = this.model;
    const foci = wreckFociAt(unit.x, unit.y, unit.scaleX, unit.scaleY, frame, wreckFit, wreckFoci);
    this.burn = wreckBurnAt(this.scene, foci, unit.scaleX, unit.depth + 0.3);
    this.wreckTimer = this.scene.time.delayedCall(wreckMs, () => {
      this.wreckTimer = undefined;
      this.fadeRuts();
      this.stopBurn();
      this.unsubscribeIfDone();
    });
  }

  private stopBurn(): void {
    this.burn?.destroy();
    this.burn = undefined;
  }

  // Колея, ушедшая за новый край, сжимается вместе с полем.
  followWidth(previous: number): void {
    if (previous > GAME.width) {
      for (const pass of this.passes) {
        if (pass.left > GAME.width) {
          pass.left *= GAME.width / previous;
        }
        if (pass.right > GAME.width) {
          pass.right *= GAME.width / previous;
        }
      }
    }
  }

  private layRuts(unit: Howitzer): void {
    const { frame, placed, trackBand, rutTop, rutSole } = this.model;
    const front = unit.x + (trackBand.x - placed.originX * frame.w) * unit.scaleX;
    const length = trackBand.w * unit.scaleX;
    const rear = front + length;
    const origin = placed.originY * frame.h;
    const top = unit.y + (rutTop - origin) * unit.scaleY;
    const sole = unit.y + (rutSole - origin) * unit.scaleY;
    const pass = this.passes.find(item => Math.abs(item.y - unit.y) < 4);
    if (!pass) {
      ensureTrackRut(this.scene, trackBand.h);
      // После загрузки восстанавливаем путь от правого края.
      const right = Math.max(rear, GAME.width);
      const width = Math.max(length, right - front);
      const ribbons = [top, sole].map(y => {
        const ribbon = this.scene.add.tileSprite(front, y, width, trackBand.h, trackRutKey);
        ribbon.setOrigin(0, 0.5);
        ribbon.setScale(1, unit.scaleY);
        ribbon.setDepth(3);
        // Конструктор TileSprite округляет ширину вниз.
        if (ribbon.width !== width) ribbon.setSize(width, trackBand.h);
        ribbon.tilePositionX = front;
        return ribbon;
      });
      this.passes.push({ y: unit.y, left: front, right, ribbons });
      return;
    }
    pass.left = Math.min(pass.left, front);
    pass.right = Math.max(pass.right, rear);
    const width = Math.max(length, pass.right - pass.left);
    for (const ribbon of pass.ribbons) {
      const y = ribbon === pass.ribbons[0] ? top : sole;
      if (ribbon.x !== pass.left || ribbon.y !== y) {
        ribbon.setPosition(pass.left, y);
        ribbon.tilePositionX = pass.left;
      }
      if (ribbon.width !== width) {
        ribbon.setSize(width, trackBand.h);
      }
    }
  }

  fadeRuts(): void {
    for (const pass of this.passes) {
      for (const ribbon of pass.ribbons) {
        if (!ribbon.active) continue;
        this.fading.add(ribbon);
        this.scene.tweens.add({
          targets: ribbon,
          alpha: 0,
          duration: trackRutFadeMs,
          onComplete: () => {
            this.fading.delete(ribbon);
            if (ribbon.scene) ribbon.destroy();
            this.unsubscribeIfDone();
          },
        });
      }
    }
    this.passes = [];
  }

  // При ионном разрезе корпус исчезает сразу, а след остаётся под половинами.
  detach(): void {
    this.detached = true;
    this.stopEngine();
    this.stopBurn();
    if (!this.wreckTimer) {
      for (const pass of this.passes) {
        for (const ribbon of pass.ribbons) {
          if (ribbon.active) ribbon.destroy();
        }
      }
      this.passes = [];
    }
    this.unsubscribeIfDone();
  }

  private unsubscribeIfDone(): void {
    if (this.detached && !this.wreckTimer && !this.fading.size) {
      this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    }
  }

  private shutdown(): void {
    this.wreckTimer?.remove(false);
    this.wreckTimer = undefined;
    for (const ribbon of this.fading) {
      if (ribbon.active) {
        this.scene.tweens.killTweensOf(ribbon);
        ribbon.destroy();
      }
    }
    this.fading.clear();
    this.detach();
  }
}
