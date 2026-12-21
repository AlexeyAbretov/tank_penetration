// Один пуск фиксирует курс и скорость луча. Повторный пуск оставляет след предыдущего.

import Phaser from 'phaser';
import type { EnemyUnit } from '@/entities/enemies/EnemyUnit';
import { craterHalfHeight, craterReach, fadeCrater, placeCrater } from '@/gfx/craters';
import { layScorchedPath, revealScorchedPath } from '@/gfx/flame';
import type { BattleEffects } from '@/sounds/BattleEffects';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import type { CombatBonuses } from '@/systems/combat/combatBonuses';
import type { WorldPoint } from '@/types/WorldPoint';
import { IonCannon, type IonCourse } from './IonCannon';
import { AutoAbility } from '../BattleAbility';

type IonField = {
  wireFace: number;
  mark(automatic: boolean): WorldPoint | null;
  targets(): readonly EnemyUnit[];
  onHit(unit: EnemyUnit, angle: number): void;
};

type IonRun = {
  course: IonCourse;
  elapsed: number;
  // Ход, с которым столб вышел. Покупка в открытом магазине этот проход не ускоряет.
  sweepMs: number;
  // Подошва ещё не коснулась земли. Удар звучит один раз за ход.
  hitGround: boolean;
  prev: WorldPoint;
  // Следующий удар, в миллисекундах хода столба. Нет записи — удар сразу.
  nextHit: Map<EnemyUnit, number>;
  beam: Phaser.GameObjects.Sprite;
  earth: Phaser.GameObjects.Container;
  crater?: Phaser.GameObjects.Image;
};

export class IonAbility extends AutoAbility {
  private ionRun?: IonRun;
  // Столб уже гаснет, полоса ещё на поле. Поражение снимает и то и другое сразу.
  private ionFade?: Pick<IonRun, 'beam' | 'earth' | 'crater'>;
  private readonly ionScars: Phaser.GameObjects.Container[] = [];
  private readonly ionCraters: Phaser.GameObjects.Image[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly purchases: Readonly<Pick<WavePurchases, 'ionOwned' | 'ionCooldownLevel' | 'ionSweepLevel' | 'wireOwned'>>,
    private readonly bonuses: Pick<CombatBonuses, 'ionCooldownLevel' | 'ionSweepLevel' | 'ionWidthLevel'>,
    private readonly effects: Pick<BattleEffects, 'descent' | 'ionCannon'>,
    private readonly field: IonField,
    private readonly shouldAutoLaunch: () => boolean,
  ) { super(); }

  get owned(): boolean {
    return this.purchases.ionOwned;
  }

  protected get durationMs(): number {
    return IonCannon.cooldownFor(this.purchases.ionCooldownLevel, this.bonuses.ionCooldownLevel);
  }

  override tick(deltaMs: number, fighting: boolean): void {
    this.stepIon(deltaMs);
    super.tick(deltaMs, fighting);
  }

  override cancel(): void {
    super.cancel();
    this.cancelIon(false);
    this.clearIonScars();
    this.clearIonCraters();
  }

  protected launch(automatic: boolean): void {
    // Автолуч не обрывает ещё идущий столб и не бьёт в пустое поле.
    if (automatic && (this.ionRun || !this.shouldAutoLaunch())) {
      return;
    }
    this.startCooldown();
    this.cancelIon(true);
    const course = IonCannon.course(
      this.purchases.wireOwned ? this.field.wireFace : 0,
      this.field.mark(automatic),
      this.bonuses.ionWidthLevel,
      Math.ceil(craterReach()),
      Math.ceil(craterHalfHeight()),
    );
    const from = { x: course.from.x, y: course.from.y };
    const beam = this.scene.add.sprite(from.x, from.y, IonCannon.beamKey).setDepth(19);
    const earth = this.scene.add.container(0, 0).setDepth(1);
    layScorchedPath(this.scene, earth, course.from, course.to);
    const craterAt = this.ionCraterPoint(from);
    const crater = placeCrater(this.scene, craterAt.x, craterAt.y, 0, { hold: true });
    this.ionRun = {
      course,
      elapsed: 0,
      sweepMs: IonCannon.sweepFor(this.purchases.ionSweepLevel, this.bonuses.ionSweepLevel),
      hitGround: false,
      prev: from,
      nextHit: new Map(),
      beam,
      earth,
      crater,
    };
    IonCannon.poseBeam(beam, from, this.bonuses.ionWidthLevel);
    beam.play(IonCannon.beamGrowKey);
    beam.once(Phaser.Animations.Events.ANIMATION_COMPLETE, (anim: Phaser.Animations.Animation) => {
      if (anim.key !== IonCannon.beamGrowKey || !beam.active || this.ionRun?.beam !== beam) {
        return;
      }
      beam.play(IonCannon.beamHoldKey);
    });
    this.cutIon(this.ionRun, from);
    this.scene.cameras.main.shake(180, 0.0025);
    this.effects.descent.play();
    this.effects.ionCannon.startSweep();
  }

  private stepIon(delta: number): void {
    const run = this.ionRun;
    if (!run) {
      return;
    }
    run.elapsed += delta;
    if (!run.hitGround && run.elapsed >= IonCannon.groundHitMs) {
      run.hitGround = true;
      this.effects.ionCannon.playImpact();
    }
    const t = Math.min(1, run.elapsed / run.sweepMs);
    const at = IonCannon.pointAt(run.course, t);
    IonCannon.poseBeam(run.beam, at, this.bonuses.ionWidthLevel);
    revealScorchedPath(
      run.earth,
      Phaser.Math.Distance.Between(run.course.from.x, run.course.from.y, at.x, at.y),
    );
    this.cutIon(run, at);
    run.prev = at;
    if (t >= 1) {
      this.finishIon();
    }
  }

  // Подошва бьёт в момент накрытия и дальше с шагом tickMs, пока цель под ней.
  // Вышла из пятна — следующая встреча снова бьёт сразу.
  private cutIon(run: IonRun, at: WorldPoint): void {
    const angle = IonCannon.columnAngle();
    const period = IonCannon.shop.tickMs;
    const covered = new Set<EnemyUnit>();
    for (const unit of this.field.targets()) {
      if (!unit.active || unit.outOfCombat) {
        continue;
      }
      if (!IonCannon.covers(unit.hitCenter(), run.prev, at, this.ionReach(unit))) {
        continue;
      }
      covered.add(unit);
      const due = run.nextHit.get(unit);
      if (due !== undefined && run.elapsed < due) {
        continue;
      }
      run.nextHit.set(unit, run.elapsed + period);
      this.field.onHit(unit, angle);
    }
    for (const unit of run.nextHit.keys()) {
      if (!covered.has(unit)) {
        run.nextHit.delete(unit);
      }
    }
  }

  // У солдата подошва растёт с шириной луча. Крупный вид отдаёт свой круг, если он шире подошвы.
  private ionReach(unit: EnemyUnit): number {
    const sole = IonCannon.reach(this.bonuses.ionWidthLevel);
    const body = unit.ionSole();
    return body === null ? sole : Math.max(sole, body);
  }

  private finishIon(): void {
    const run = this.ionRun;
    if (!run) {
      return;
    }
    this.ionRun = undefined;
    this.effects.ionCannon.stopSweep();
    this.ionFade = { beam: run.beam, earth: run.earth, crater: run.crater };
    this.playIonFade(run.beam, () => {
      if (this.ionFade?.beam !== run.beam) {
        return;
      }
      this.ionFade = undefined;
      run.beam.destroy();
      this.retireIonEarth(run.earth);
      this.retireIonCrater(run.crater);
    });
  }

  // Верх столба уходит вверх. Подошва гаснет последней, потом начинается срок полосы.
  private playIonFade(beam: Phaser.GameObjects.Sprite, done: () => void): void {
    if (!beam.active || !this.scene.anims.exists(IonCannon.beamFadeKey)) {
      done();
      return;
    }
    beam.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    beam.play(IonCannon.beamFadeKey);
    beam.once(Phaser.Animations.Events.ANIMATION_COMPLETE, (anim: Phaser.Animations.Animation) => {
      if (anim.key !== IonCannon.beamFadeKey) {
        return;
      }
      done();
    });
  }

  // keepEarth: луч оборван новым пуском, полоса доживает свой срок. Иначе поле чистят сразу.
  private cancelIon(keepEarth: boolean): void {
    this.effects.ionCannon.stopSweep();
    // У столба две последовательные фазы. Пуск и очистка могут прервать любую из них.
    const trace = this.ionRun ?? this.ionFade;
    if (!trace) {
      return;
    }
    this.ionRun = undefined;
    this.ionFade = undefined;
    this.scene.tweens.killTweensOf(trace.beam);
    trace.beam.destroy();
    if (keepEarth) {
      this.retireIonEarth(trace.earth);
      this.retireIonCrater(trace.crater);
      return;
    }
    trace.earth.destroy();
    trace.crater?.destroy();
  }

  // Срок идёт после погасшего столба. Повторный пуск старую полосу не стирает.
  private retireIonEarth(earth: Phaser.GameObjects.Container): void {
    this.ionScars.push(earth);
    this.scene.time.delayedCall(IonCannon.shop.scorchMs, () => {
      const index = this.ionScars.indexOf(earth);
      if (index >= 0) {
        this.ionScars.splice(index, 1);
      }
      if (earth.scene) {
        earth.destroy();
      }
    });
  }

  private clearIonScars(): void {
    const pending = this.ionScars.splice(0);
    for (const earth of pending) {
      if (earth.scene) {
        earth.destroy();
      }
    }
  }

  // Воронка в точке появления. Срок начинается, когда столб уже погас.
  private retireIonCrater(crater: Phaser.GameObjects.Image | undefined): void {
    if (!crater?.scene) {
      return;
    }
    this.ionCraters.push(crater);
    fadeCrater(this.scene, crater, IonCannon.shop.craterMs);
  }

  // Чаша не заходит на витки: центр сдвигается вправо, если луч встал у проволоки.
  private ionCraterPoint(from: WorldPoint): WorldPoint {
    if (!this.purchases.wireOwned) {
      return from;
    }
    const minX = Math.ceil(this.field.wireFace + craterReach());
    return { x: Math.max(from.x, minX), y: from.y };
  }

  private clearIonCraters(): void {
    const pending = this.ionCraters.splice(0);
    for (const crater of pending) {
      this.scene.tweens.killTweensOf(crater);
      if (crater.scene) {
        crater.destroy();
      }
    }
  }
}
