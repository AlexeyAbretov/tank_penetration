// В дебаге над полоской врага видно текущее здоровье, а при попадании всплывает урон. Крит дописывает «!».
import type Phaser from 'phaser';
import type { HealthOverlay, EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { floatDamage, shownAmount } from '@/gfx/damageFloat';

export class EnemyHealthOverlay implements HealthOverlay {
  private readonly label: Phaser.GameObjects.Text;

  constructor(private readonly unit: EnemyUnit) {
    this.label = unit.scene.add
      .text(unit.x, unit.y, shownAmount(unit.hp), {
        fontSize: '13px',
        color: '#fff4e8',
        stroke: '#1a0808',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
  }

  sync(barY: number): void {
    const { x, hp, depth } = this.unit;
    this.label.setPosition(x, barY - 5);
    this.label.setDepth(depth + 0.04);
    const digits = shownAmount(hp);
    if (this.label.text !== digits) {
      this.label.setText(digits);
    }
  }

  hit(amount: number, lost: number, crit = false): void {
    const { scene, x, y, displayHeight, originY } = this.unit;
    floatDamage(scene, x, y - displayHeight * originY, amount, lost, 16, crit);
  }

  hide(): void {
    this.label.setVisible(false);
  }

  destroy(): void {
    this.label.destroy();
  }
}
