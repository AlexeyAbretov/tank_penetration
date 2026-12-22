// Дебаг-счёт. Между шестерёнкой и обычной паузой — тихая пауза, перезапуск волны, пропуск и проигрыш.
// Обычная партия этот класс не импортирует, и зазора под эти кнопки у неё нет.

import Phaser from 'phaser';
import { DebugBattlefield } from '@/debug/DebugBattlefield';
import type { FieldStages } from '@/gfx/fieldStages';
import { isSandbox } from '@/difficulty';
import { t, type KeyLine } from '@/locale';
import { EnemyDamageDebugAbility } from '@/debug/EnemyDamageDebugAbility';
import { ShowHudIcons } from '@/debug/ShowHudIcons';
import {
  DEBUG_FORFEIT_EVENT,
  DEBUG_QUIET_PAUSE_EVENT,
  DEBUG_RESTART_WAVE_EVENT,
  DEBUG_SKIP_WAVE_EVENT,
} from '@/gameConfig';
import { EnemyDamageDebugAbilityIcon } from './icons/EnemyDamageDebugAbilityIcon';
import { GameHud } from './GameHud';
import type { HudFrame } from './hudTypes';
import { drawMetalPlate } from './hudControls';

// Тот же красный, что у надписи DEBUG. Золотые знаки остаются у обычных кнопок.
const debugMark = '#ff5a48';
const debugBar = 0xff5a48;

export class DebugGameHud extends GameHud {
  // Иконка урона нужна только отладочному профилю.
  static override preload(scene: Phaser.Scene): void {
    super.preload(scene);
    EnemyDamageDebugAbilityIcon.preload(scene);
  }

  private readonly hastePlate: Phaser.GameObjects.Rectangle;
  private readonly hasteFace: Phaser.GameObjects.Graphics;
  private readonly hasteIcon: Phaser.GameObjects.Graphics;
  private hasteCycle?: () => void;
  private readonly debugLabel: Phaser.GameObjects.Text;
  private readonly quietPlate: Phaser.GameObjects.Rectangle;
  private readonly quietFace: Phaser.GameObjects.Graphics;
  private readonly quietLeft: Phaser.GameObjects.Rectangle;
  private readonly quietRight: Phaser.GameObjects.Rectangle;
  private readonly restartPlate: Phaser.GameObjects.Rectangle;
  private readonly restartFace: Phaser.GameObjects.Graphics;
  private readonly restartMark: Phaser.GameObjects.Text;
  private readonly skipPlate: Phaser.GameObjects.Rectangle;
  private readonly skipFace: Phaser.GameObjects.Graphics;
  private readonly skipMark: Phaser.GameObjects.Text;
  private readonly losePlate: Phaser.GameObjects.Rectangle;
  private readonly loseFace: Phaser.GameObjects.Graphics;
  private readonly loseMark: Phaser.GameObjects.Text;
  private quietOn = false;
  private preview?: DebugBattlefield;
  private readonly scene: Phaser.Scene;

  // Дебаг-клавиши только в окне списка. Верхняя плашка остаётся статусом партии.
  protected override controlHints(): readonly KeyLine[] {
    const debug = t().debug;
    return [
      ...super.controlHints(),
      t().keys.haste,
      debug.space,
      debug.doubleTap,
      debug.addUnit,
      ...(isSandbox() ? [] : [debug.fieldCycle, debug.fieldAuto]),
      debug.restart,
      debug.skip,
      debug.lose,
      debug.resetSpecializations,
      debug.openSpecializationChoice,
      debug.raiseSpecializations,
      debug.guaranteedCrit,
    ];
  }

  override applyLanguage(): void {
    super.applyLanguage();
    this.paintDebugLabel();
  }

  private paintDebugLabel(): void {
    const debug = t().debug;
    const label = this.quietOn ? debug.quiet : debug.mark;
    const stage = this.preview ? debug.field(this.preview.previewWave, this.preview.pinned) : '';
    this.debugLabel.setText(label + stage);
    this.placeDebugLabel();
  }

  // Четыре плашки. База сдвигает шестерёнку на это число и сама место не рисует.
  protected override platesBetweenSettingsAndPause(): number {
    return 4;
  }

  protected override plateXLeftOfPause(slots: number): number {
    return super.plateXLeftOfPause(slots + 1);
  }

  constructor(scene: Phaser.Scene, frame: HudFrame, maxHp: number) {
    super(scene, frame, maxHp);
    this.scene = scene;

    this.debugLabel = scene.add
      .text(frame.width / 2, this.statusY, t().debug.mark, {
        ...this.statusStyle,
        color: debugMark,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(51);

    // То же имя шлёт DebugQuietPause. Константа ради одной подписи не нужна.
    // Эмиттер сцены переживает перезапуск. Старая подпись после «новой игры»
    // пишет в уничтоженный текст: updateText падает, и requestAnimationFrame
    // больше не ставит следующий кадр — пробел паузу уже не снимает.
    const onQuietPause = (on: boolean): void => {
      if (!this.debugLabel.scene) {
        return;
      }
      this.quietOn = on;
      this.paintDebugLabel();
    };

    scene.events.on('quiet-pause', onQuietPause);
    // Настройки не рисуют ряд способностей, а скрытие должно убрать иконки сразу.
    const paintIcons = (): void => {
      this.abilityRow.setShown(ShowHudIcons.isEnabled);
    };
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, paintIcons);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off('quiet-pause', onQuietPause);
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, paintIcons);
    });

    const damage = this.abilityRow.addToggle(EnemyDamageDebugAbilityIcon.iconKey);
    damage.set(true, EnemyDamageDebugAbility.isEnabled);
    damage.onClick(() => damage.set(true, EnemyDamageDebugAbility.toggle()));

    // Выше магазина (70), ниже списка клавиш (82), настроек (88) и плашки паузы (90).
    // Иначе проигрыш не нажать, пока между волнами висит витрина.
    const haste = this.addPlate(scene, () => this.hasteCycle?.());
    this.hastePlate = haste.plate;
    this.hasteFace = haste.face;
    this.hasteIcon = scene.add.graphics().setDepth(81);
    this.setHaste(1);

    const quiet = this.addPlate(scene, () => scene.events.emit(DEBUG_QUIET_PAUSE_EVENT));
    this.quietPlate = quiet.plate;
    this.quietFace = quiet.face;
    // Полоски — прямоугольники, как у обычной паузы: узкая заливка Graphics съезжает.
    this.quietLeft = scene.add.rectangle(0, this.plateY, 4, 16, debugBar).setDepth(81);
    this.quietRight = scene.add.rectangle(0, this.plateY, 4, 16, debugBar).setDepth(81);

    const restart = this.addPlate(scene, () => scene.events.emit(DEBUG_RESTART_WAVE_EVENT));
    this.restartPlate = restart.plate;
    this.restartFace = restart.face;
    this.restartMark = this.addMark(scene, 'R');

    const skip = this.addPlate(scene, () => scene.events.emit(DEBUG_SKIP_WAVE_EVENT));
    this.skipPlate = skip.plate;
    this.skipFace = skip.face;
    this.skipMark = this.addMark(scene, 'N');

    const lose = this.addPlate(scene, () => scene.events.emit(DEBUG_FORFEIT_EVENT));
    this.losePlate = lose.plate;
    this.loseFace = lose.face;
    this.loseMark = this.addMark(scene, 'F');

    this.placeDebugRow();
    this.paintDebugLabel();
  }

  // Отладка листает тот же слой, что обычная кампания двигает по волне.
  override bindFieldStages(stages: FieldStages | undefined): void {
    super.bindFieldStages(stages);
    if (!stages) return;
    this.preview = new DebugBattlefield(this.scene, stages, () => this.paintDebugLabel());
    this.debugLabel.setInteractive({ useHandCursor: true })
      .on('pointerup', () => this.preview?.cycle());
    this.paintDebugLabel();
  }

  protected override applyFieldWave(wave: number): void {
    this.preview?.setWave(wave);
  }

  override coversPointer(pointer: Phaser.Input.Pointer): boolean {
    return super.coversPointer(pointer)
      || (!!this.preview && this.debugLabel.getBounds().contains(pointer.worldX, pointer.worldY));
  }

  override onHasteCycle(cycle: () => void): void {
    this.hasteCycle = cycle;
  }

  override setHaste(multiplier: number): void {
    this.drawSpeedometer(multiplier);
  }

  // Три дуги разного цвета. Короткая светлая стрелка не сливается со средней в букву Т.
  private drawSpeedometer(level: number): void {
    const g = this.hasteIcon;
    g.clear();
    const cy = 5;
    const radius = 12;
    const gap = 0.22;
    const span = Math.PI;
    const seg = (span - gap * 2) / 3;
    const start = Math.PI;
    const step = Phaser.Math.Clamp(Math.round(level), 1, 3);
    const colors = [0x6ecf4a, 0xf0c14a, 0xe24a3a];
    const dim = [0x2c4a1c, 0x5a4320, 0x5a221c];

    g.lineStyle(1.5, 0x4a3018, 1);
    g.beginPath();
    g.arc(0, cy, radius + 3, start, start + span, false);
    g.strokePath();

    for (let i = 0; i < 3; i += 1) {
      const a0 = start + i * (seg + gap);
      const a1 = a0 + seg;
      g.lineStyle(4, i < step ? colors[i] : dim[i], 1);
      g.beginPath();
      g.arc(0, cy, radius, a0, a1, false);
      g.strokePath();
    }

    const mid = start + (step - 1) * (seg + gap) + seg / 2;
    const tip = 8;
    const ux = Math.cos(mid);
    const uy = Math.sin(mid);
    g.lineStyle(2, 0xfff8ee, 1);
    g.beginPath();
    g.moveTo(ux * 1.5, cy + uy * 1.5);
    g.lineTo(ux * tip, cy + uy * tip);
    g.strokePath();
  }

  override layout(): void {
    super.layout();
    this.preview?.resize(this.frame.width);

    this.placeDebugRow();
    this.placeDebugLabel();
  }

  // По центру, пока слово помещается. «DEBUG  ПАУЗА» длиннее зазора до шестерёнки
  // и иначе заходит под ряд кнопок: тогда правый край остаётся слева от неё.
  private placeDebugLabel(): void {
    const gearLeft =
      this.plateXLeftOfPause(1 + this.platesBetweenSettingsAndPause()) - this.plateSize / 2;
    const roomRight = gearLeft - this.plateGap;
    const half = this.debugLabel.width / 2;
    this.debugLabel.setX(Math.min(this.frame.width / 2, roomRight - half));
  }

  // Слева направо от шестерёнки: тихая пауза, перезапуск, пропуск, проигрыш, затем обычная пауза.
  private placeDebugRow(): void {
    const y = this.plateY;
    this.placePlate(this.hastePlate, this.hasteFace, this.plateXLeftOfPause(-1), y);
    this.hasteIcon.setPosition(this.hastePlate.x, y);
    this.placePlate(this.quietPlate, this.quietFace, this.plateXLeftOfPause(4), y);
    this.quietLeft.setPosition(this.quietPlate.x - 4, y);
    this.quietRight.setPosition(this.quietPlate.x + 4, y);
    this.placePlate(this.restartPlate, this.restartFace, this.plateXLeftOfPause(3), y);
    this.restartMark.setPosition(this.restartPlate.x, y);
    this.placePlate(this.skipPlate, this.skipFace, this.plateXLeftOfPause(2), y);
    this.skipMark.setPosition(this.skipPlate.x, y);
    this.placePlate(this.losePlate, this.loseFace, this.plateXLeftOfPause(1), y);
    this.loseMark.setPosition(this.losePlate.x, y);
  }

  private addPlate(scene: Phaser.Scene, fire: () => void): {
    plate: Phaser.GameObjects.Rectangle;
    face: Phaser.GameObjects.Graphics;
  } {
    const plate = scene.add
      .rectangle(0, this.plateY, this.plateSize, this.plateSize, 0x000000, 0)
      .setDepth(80)
      .setInteractive({ useHandCursor: true });
    const face = scene.add.graphics().setPosition(0, this.plateY).setDepth(80);
    drawMetalPlate(face);
    this.plates.push(plate);
    plate.on('pointerup', () => {
      this.hideKeys();
      fire();
    });
    return { plate, face };
  }

  private addMark(scene: Phaser.Scene, label: string): Phaser.GameObjects.Text {
    return scene.add
      .text(0, this.plateY, label, {
        fontSize: '20px',
        color: debugMark,
      })
      .setOrigin(0.5)
      .setDepth(81);
  }

  private placePlate(
    plate: Phaser.GameObjects.Rectangle,
    face: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
  ): void {
    plate.setPosition(x, y);
    face.setPosition(x, y);
  }
}
