// Рамки хитбоксов живых врагов. Трупы не обводим: тело уже выключено.
// Зелёная рамка — прямоугольник, которым враг упирается в проволоку.
// Жёлтая фигура — куда должен долететь снаряд танка или пуля пулемёта, чтобы засчитать попадание.
// У дрономатки — прямоугольник фигуры.
// У тяжёлого танка башенка, башня, корма, лоб, корпус, гусеница и части повёрнутой пушки.
// У БТР башенка, крыша, нос, корпус, колёса и части повёрнутой пушки.
// У САУ ступени поднятого ствола, рубка, скос корпуса и гусеница.
// У ракетчика на колене тоже прямоугольник стойки.
// У пикапа на ходу голова стрелка, пулемёт, кабина, кузов и колёса, на рубеже тело и части повёрнутого пулемёта.
// У багги носики ракет, блок, кабина, капот, кузов, днище и колёса.
// У вертолёта винты, хвост, кабина, фюзеляж, салазки и части повёрнутого пулемёта.
// У штурмовика три прямоугольника: каска, ствол с грудью и ноги.
// У стрелка на шаге каска, грудь, винтовка и ноги, на стрельбе тело и части повёрнутой винтовки.
// У ракетчика на шаге три прямоугольника: каска, труба с грудью и ноги.
// У суперсолдата на беге каска, спина, пулемёт с грудью и ноги, на стрельбе тело и части повёрнутого пулемёта.
// Голубой круг на снаряде — радиус взрыва. Тот же, которым бой задевает соседей.
// Под ним тёмное кольцо: болванка или прежнее свечение снаряда ярче тонкой линии того же цвета.

import Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { Hitboxes } from './Hitboxes';

export class HitboxOverlay {
  private readonly pen: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly enemies: Phaser.Physics.Arcade.Group,
    private readonly shells: Phaser.Physics.Arcade.Group,
    private readonly blastRadius: () => number,
  ) {
    // Выше танка, ниже плашек: обводку видно и когда враг зашёл на корпус.
    this.pen = scene.add.graphics().setDepth(26);
    const draw = (): void => this.draw();
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, draw);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, draw);
      this.pen.destroy();
    });
  }

  private draw(): void {
    this.pen.clear();
    if (!Hitboxes.isEnabled) {
      return;
    }
    const units = this.enemies.getChildren() as EnemyUnit[];
    for (const unit of units) {
      if (!unit.active || unit.outOfCombat) {
        continue;
      }
      const body = unit.body as Phaser.Physics.Arcade.Body | null;
      if (!body?.enable) {
        continue;
      }
      this.pen.lineStyle(2, 0x3dff7a, 0.95);
      this.pen.strokeRect(body.x, body.y, body.width, body.height);
      this.pen.lineStyle(2, 0xffe14a, 0.9);
      const parts = unit.hitRects();
      if (parts?.length) {
        for (const rect of parts) {
          this.pen.strokeRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
        }
      } else {
        const center = unit.hitCenter();
        this.pen.strokeCircle(center.x, center.y, unit.shellRadius());
      }
    }
    this.drawBlasts();
  }

  private drawBlasts(): void {
    const radius = this.blastRadius();
    if (radius <= 0) {
      return;
    }
    const shells = this.shells.getChildren() as Phaser.Physics.Arcade.Image[];
    for (const shell of shells) {
      if (!shell.active) {
        continue;
      }
      this.pen.lineStyle(5, 0x041018, 0.95);
      this.pen.strokeCircle(shell.x, shell.y, radius);
      this.pen.lineStyle(2, 0x3ee0ff, 1);
      this.pen.strokeCircle(shell.x, shell.y, radius);
    }
  }
}
