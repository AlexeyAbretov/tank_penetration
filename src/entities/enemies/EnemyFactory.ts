// Фабрика связывает очередь видов с классами врагов, их запасом и наградой.
import { t } from '@/locale';
import { introBoss, isBossWave, isMeatGrinderWave, meatAssaultHp, planWave, scaledBossWave } from '@/systems/waves/planWave';
import type { SpawnContext, TroopKind } from '@/types/SpawnContext';
import { ENEMY_KINDS, type EnemySaveKind } from '@/types/EnemySave';
import type { WaveUnit } from '@/types/WaveUnit';
import { AssaultInfantry } from './AssaultInfantry';
import { Btr } from './Btr';
import { DroneCarrier } from './DroneCarrier';
import { GunnerInfantry } from './GunnerInfantry';
import { EnemyUnit } from './EnemyUnit';
import { HeavyTank } from './HeavyTank';
import { Howitzer } from './Howitzer';
import { Helicopter } from './Helicopter';
import { PickupTruck } from './pickup/PickupTruck';
import { cutPickupWreck } from './pickup/pickupWreck';
import { RocketBuggy } from './RocketBuggy';
import { RocketInfantry } from './RocketInfantry';
import { SuperSoldier } from './SuperSoldier';

export type { SpawnContext } from '@/types/SpawnContext';
export type { WorldPoint } from '@/types/WorldPoint';
export type { EnemySaveKind } from '@/types/EnemySave';
export { ENEMY_KINDS } from '@/types/EnemySave';

const ENEMIES = {
  assault: AssaultInfantry,
  gunner: GunnerInfantry,
  truck: PickupTruck,
  rocket: RocketInfantry,
  buggy: RocketBuggy,
  heli: Helicopter,
  super: SuperSoldier,
  tank: HeavyTank,
  carrier: DroneCarrier,
  btr: Btr,
  howitzer: Howitzer,
} satisfies Record<EnemySaveKind, { readonly prototype: EnemyUnit }>;

export type EnemyKind = (typeof ENEMIES)[EnemySaveKind];

export class EnemyFactory {
  protected static readonly kinds = ENEMIES;

  static readonly timing = {
    // Миллисекунды между появлениями на 1-й волне. Каждая следующая волна паузу сокращает.
    spawnGap: 340,
    // Короче этого интервала враги не выходят.
    minGap: 150,
    // Мясорубка выпускает толпу чаще обычной волны, но не чаще этого пола.
    meatMinGap: 80,
    // Сколько висит «ВОЛНА» или «БОСС», прежде чем первый враг шагнёт на поле.
    announceMs: 1300,
    // Пауза после загрузки новой партии. Сохранённый бой этот таймер не ждёт.
    startDelayMs: 700,
  };

  private static readonly meet = {
    super: { hp: 100, coins: 50, score: 50 },
    tank: { hp: 600, coins: 100, score: 100 },
    carrier: { hp: 400, coins: 100, score: 100 },
    btr: { hp: 400, coins: 125, score: 125 },
    howitzer: { hp: 500, coins: 200, score: 200 },
  };

  protected static meetAt(wave: number) {
    const kind = introBoss(wave);
    return kind ? { kind, ...this.meet[kind] } : null;
  }

  protected static statWave(wave: number): number {
    return scaledBossWave(wave);
  }

  // Ознакомительный БТР и дрономатка бьют как первый выход шкалы.
  // Суперсолдат и танк считают урон по номеру появления, им эта волна не нужна.
  // Дальше урон идёт по сдвинутому номеру: 100-я бьёт как старая 60-я.
  protected static bossDamageWave(wave: number): number {
    const meet = this.meetAt(wave);
    if (meet) {
      if (meet.kind === 'btr') {
        return Btr.debutWave;
      }
      if (meet.kind === 'carrier') {
        return DroneCarrier.debutWave;
      }
      return wave;
    }
    return this.statWave(wave);
  }

  // 28 мс короче за каждую волну после первой, но не ниже minGap.
  // Мясорубка берёт половину этой паузы, чтобы толпа шла плотнее.
  static spawnGap(wave: number): number {
    const steps = Math.max(0, wave - 1);
    const gap = Math.max(this.timing.minGap, this.timing.spawnGap - steps * 28);
    if (!this.meatGrinder(wave)) {
      return gap;
    }
    return Math.max(this.timing.meatMinGap, Math.round(gap / 2));
  }

  static isBossWave(wave: number): boolean {
    return isBossWave(wave);
  }

  // Дебаг этот календарь не читает: там свой круг волн.
  protected static meatGrinder(wave: number): boolean {
    return isMeatGrinderWave(wave);
  }

  protected static roster(wave: number): EnemySaveKind[] {
    return planWave(wave, this.kinds);
  }

  static count(wave: number): number {
    return this.roster(wave).length;
  }

  protected static kindAt(wave: number, index: number): EnemySaveKind {
    return this.roster(wave)[index] ?? 'assault';
  }

  // Имена на баннере идут в одном порядке при любом ведущем, без повторов.
  static bossTitle(wave: number): string | null {
    if (!this.isBossWave(wave)) {
      return null;
    }
    const units = this.roster(wave);
    const names: string[] = [];
    const boss = t().boss;
    if (units.includes('super')) names.push(boss.super);
    if (units.includes('tank')) names.push(boss.heavy);
    if (units.includes('carrier')) names.push(boss.carrier);
    if (units.includes('btr')) names.push(boss.btr);
    if (units.includes('howitzer')) names.push(boss.howitzer);
    return boss.join(names);
  }

  static specialTitle(wave: number): string | null {
    return this.meatGrinder(wave) ? t().wave.meatGrinder : null;
  }

  // Имя сценария и число голов по видам. Обычная волна этой строки не показывает.
  static shopBrief(wave: number): string | null {
    const title = this.specialTitle(wave);
    if (!title) {
      return null;
    }
    const counts = new Map<EnemySaveKind, number>();
    for (const kind of this.roster(wave)) {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    const copy = t().wave;
    const parts = [...counts.entries()].map(([kind, count]) => copy.heads(kind, count));
    return copy.shopBrief(title, parts);
  }

  static create(index: number, ctx: SpawnContext): EnemyUnit {
    const kind = this.kindAt(ctx.wave, index);
    return this.spawnUnit(this.kinds[kind], ctx, index);
  }

  // Десант получает ранг пехоты текущей волны.
  static deploy(kind: TroopKind, ctx: SpawnContext): EnemyUnit {
    return this.spawnUnit(this.kinds[kind], ctx, 0);
  }

  static kindOf(unit: WaveUnit): EnemySaveKind | null {
    return ENEMY_KINDS.find(kind => unit instanceof this.kinds[kind]) ?? null;
  }

  // Собирает уже вышедшего врага на сохранённом месте. Запас — как при обычном спавне,
  // полоска ставится на оставшиеся hp. У стрелка и ракетчика запас равен рангу скорости.
  // У штурмовика запас считает волна: на мясорубке он меньше ранга шага.
  // Пикап, багги и вертолёт берут свой запас у класса.
  // У суперсолдата ранг скорости всегда 1, запас считает номер появления на текущей волне.
  static restore(
    kind: EnemySaveKind,
    ctx: SpawnContext,
    hp: number,
    pace: number,
    slot = 0,
    dropped = 0,
  ): EnemyUnit {
    const rankHp = this.reserveHp(kind, ctx.wave, pace);
    const unit = this.spawnSaved(kind, ctx, rankHp, slot, dropped);
    unit.setPaceWave(pace);
    unit.setHealth(hp);
    return unit;
  }

  private static spawnSaved(
    kind: EnemySaveKind,
    ctx: SpawnContext,
    rankHp: number,
    slot: number,
    dropped: number,
  ): EnemyUnit {
    const { scene, x, y, shots, fireTarget } = ctx;
    if (kind === 'super') {
      return this.spawnSuper(ctx, slot);
    }
    if (kind === 'tank') {
      return this.spawnTank(ctx, slot);
    }
    if (kind === 'carrier') {
      return this.spawnCarrier(ctx, slot);
    }
    if (kind === 'btr') {
      return this.spawnBtr(ctx, slot, dropped);
    }
    if (kind === 'howitzer') {
      return this.spawnHowitzer(ctx, slot, true);
    }
    let unit: EnemyUnit;
    if (kind === 'assault') {
      unit = new AssaultInfantry(scene, x, y, rankHp);
      (unit as AssaultInfantry).setCrowd(this.meatGrinder(ctx.wave));
    } else if (kind === 'gunner') {
      unit = new GunnerInfantry(scene, x, y, rankHp, shots, fireTarget);
    } else if (kind === 'truck') {
      unit = new PickupTruck(scene, x, y, rankHp, shots, fireTarget, cutPickupWreck);
    } else if (kind === 'buggy') {
      unit = new RocketBuggy(scene, x, y, rankHp, shots, fireTarget);
    } else if (kind === 'heli') {
      unit = new Helicopter(scene, x, y, rankHp, shots, fireTarget);
    } else {
      unit = new RocketInfantry(scene, x, y, rankHp, shots, fireTarget);
    }
    unit.setDamageWave(ctx.wave);
    return unit;
  }

  // Пехота держит запас в ранге скорости. Техника прибавляет к номеру волны свой дебют.
  private static reserveHp(kind: EnemySaveKind, wave: number, pace: number): number {
    if (kind === 'assault') {
      return EnemyUnit.waveHp(this.assaultHp(wave));
    }
    if (kind === 'truck') {
      return PickupTruck.hpForWave(wave);
    }
    if (kind === 'buggy') {
      return RocketBuggy.hpForWave(wave);
    }
    if (kind === 'heli') {
      return Helicopter.hpForWave(wave);
    }
    return EnemyUnit.waveHp(pace);
  }

  // Здоровье и ранг скорости. Штурмовик растёт от номера волны, на мясорубке запас половинный.
  // Стрелок и ракетчик на своей первой волне получают ранг 1, дальше +1 за волну.
  // Пикап, багги и вертолёт скорость считают тем же рангом, запас — номер волны плюс дебют.
  // На 70-й волне у суперсолдата 1100 здоровья и 4 урона. Каждые 10 волн здоровье растёт на 500, урон — на 1.
  // Тяжёлый танк: запас и урон от своего выхода шкалы. Первый — 2000 и 50, дальше +500 и +1.
  // Ознакомительные 10, 20, 30, 40 и 50 подставляют свой запас и свою награду.
  // С 60-й у каждого тела свои монеты и очки, касса волны не делится.
  // Скорость боссов остаётся на ранге 1.
  // Остальные прибавляют 1 урона каждые 10 волн: на 10-й уже +1, на 20-й +2.
  // Дебаг-наследник считает ранг по номеру своей волны, без дебюта обычной партии.
  protected static spawnUnit(kind: EnemyKind, ctx: SpawnContext, slot = 0, dropped = 0): EnemyUnit {
    const { scene, x, y, wave, shots, fireTarget } = ctx;

    if (kind === SuperSoldier) {
      return this.spawnSuper(ctx, slot);
    }

    if (kind === HeavyTank) {
      return this.spawnTank(ctx, slot);
    }

    if (kind === DroneCarrier) {
      return this.spawnCarrier(ctx, slot);
    }

    if (kind === Btr) {
      return this.spawnBtr(ctx, slot, dropped);
    }

    if (kind === Howitzer) {
      return this.spawnHowitzer(ctx, slot);
    }

    if (kind === AssaultInfantry) {
      const rank = this.assaultRank(wave);
      const unit = new AssaultInfantry(scene, x, y, EnemyUnit.waveHp(this.assaultHp(wave)));
      unit.setCrowd(this.meatGrinder(wave));
      return this.arm(unit, wave, rank);
    }

    if (kind === GunnerInfantry) {
      const rank = this.growthRank(wave, GunnerInfantry.debutWave);
      const unit = new GunnerInfantry(scene, x, y, EnemyUnit.waveHp(rank), shots, fireTarget);
      return this.arm(unit, wave, rank);
    }

    if (kind === PickupTruck) {
      const rank = this.growthRank(wave, PickupTruck.debutWave);
      const unit = new PickupTruck(scene, x, y, PickupTruck.hpForWave(wave), shots, fireTarget, cutPickupWreck);
      return this.arm(unit, wave, rank);
    }

    if (kind === RocketBuggy) {
      const rank = this.growthRank(wave, RocketBuggy.debutWave);
      const unit = new RocketBuggy(scene, x, y, RocketBuggy.hpForWave(wave), shots, fireTarget);
      return this.arm(unit, wave, rank);
    }

    if (kind === Helicopter) {
      const rank = this.growthRank(wave, Helicopter.debutWave);
      const unit = new Helicopter(scene, x, y, Helicopter.hpForWave(wave), shots, fireTarget);
      return this.arm(unit, wave, rank);
    }

    const rank = this.growthRank(wave, RocketInfantry.debutWave);
    const unit = new RocketInfantry(scene, x, y, EnemyUnit.waveHp(rank), shots, fireTarget);
    return this.arm(unit, wave, rank);
  }

  // Скорость от ранга, урон от номера волны: дебют стрелка на 3-й не откладывает прибавку.
  private static arm(unit: EnemyUnit, wave: number, pace: number): EnemyUnit {
    unit.setPaceWave(pace);
    unit.setDamageWave(wave);
    return unit;
  }

  protected static assaultRank(wave: number): number {
    return wave;
  }

  // На мясорубке запас штурмовика режется, ранг скорости остаётся номером волны.
  protected static assaultHp(wave: number): number {
    return this.meatGrinder(wave) ? meatAssaultHp(wave) : this.assaultRank(wave);
  }

  protected static bossAppearance(wave: number): number {
    if (this.statWave(wave) < 10) {
      return 0;
    }
    return SuperSoldier.appearanceOn(this.statWave(wave));
  }

  // Какой по счёту выход именно танка. Дебаг подменяет: там номер своего круга.
  protected static tankShowing(wave: number): number {
    return HeavyTank.appearanceOn(this.statWave(wave));
  }

  // Какой по счёту выход именно дрономатки. Дебаг подменяет номером круга.
  protected static carrierShowing(wave: number): number {
    return DroneCarrier.appearanceOn(this.statWave(wave));
  }

  // Какой по счёту выход именно БТР. Дебаг подменяет номером круга.
  protected static btrShowing(wave: number): number {
    return Btr.appearanceOn(this.statWave(wave));
  }

  // Ознакомительный выход берёт запас и награду из meet. Шкала — формулу вида.
  private static spawnSuper(ctx: SpawnContext, slot: number): SuperSoldier {
    const { scene, x, y, wave, shots, fireTarget } = ctx;
    const meet = this.meetAt(wave);
    const intro = meet?.kind === 'super' ? meet : null;
    const appearance = intro ? 1 : Math.max(1, this.bossAppearance(wave));
    const hp = intro ? intro.hp : SuperSoldier.hpForAppearance(appearance);
    const coins = intro ? intro.coins : SuperSoldier.coinReward;
    const score = intro ? intro.score : SuperSoldier.scoreReward;
    const unit = new SuperSoldier(scene, x, y, hp, shots, fireTarget, appearance, slot, coins, score);
    unit.setPaceWave(1);
    return unit;
  }

  private static spawnTank(ctx: SpawnContext, slot: number): HeavyTank {
    const { scene, x, y, wave, shots, fireTarget } = ctx;
    const meet = this.meetAt(wave);
    const intro = meet?.kind === 'tank' ? meet : null;
    const showing = intro ? 1 : this.tankShowing(wave);
    const hp = intro ? intro.hp : HeavyTank.hpForAppearance(showing);
    const coins = intro ? intro.coins : HeavyTank.coinReward;
    const score = intro ? intro.score : HeavyTank.scoreReward;
    const unit = new HeavyTank(scene, x, y, hp, shots, fireTarget, showing, slot, coins, score);
    unit.setPaceWave(1);
    return unit;
  }

  private static spawnCarrier(ctx: SpawnContext, slot: number): DroneCarrier {
    const { scene, x, y, wave, shots, fireTarget } = ctx;
    const meet = this.meetAt(wave);
    const intro = meet?.kind === 'carrier' ? meet : null;
    const hp = intro ? intro.hp : DroneCarrier.hpForAppearance(this.carrierShowing(wave));
    const coins = intro ? intro.coins : DroneCarrier.coinReward;
    const score = intro ? intro.score : DroneCarrier.scoreReward;
    const unit = new DroneCarrier(scene, x, y, hp, shots, fireTarget, slot, coins, score);
    unit.setPaceWave(1);
    unit.setDamageWave(this.bossDamageWave(wave));
    return unit;
  }

  private static spawnBtr(ctx: SpawnContext, slot: number, dropped: number): Btr {
    const { scene, x, y, wave, shots, fireTarget } = ctx;
    const meet = this.meetAt(wave);
    const intro = meet?.kind === 'btr' ? meet : null;
    const hp = intro ? intro.hp : Btr.hpForAppearance(this.btrShowing(wave));
    const coins = intro ? intro.coins : Btr.coinReward;
    const score = intro ? intro.score : Btr.scoreReward;
    const unit = new Btr(scene, x, y, hp, shots, fireTarget, ctx.deploy, dropped, slot, coins, score);
    unit.setPaceWave(1);
    unit.setDamageWave(this.bossDamageWave(wave));
    return unit;
  }

  // Запас, урон и награда пока одни и на знакомстве, и на следующих выходах.
  // Первый выход ставит нос за край: общая точка волны иначе оставляет ствол уже в кадре.
  // Загрузка держит сохранённый x.
  private static spawnHowitzer(ctx: SpawnContext, slot: number, saved = false): Howitzer {
    const { scene, shots, fireTarget } = ctx;
    const x = saved ? ctx.x : Math.max(ctx.x, Howitzer.offscreenX);
    // Первый выход берёт высоту волны. Ниже иконок способностей САУ не встаёт.
    const y = Howitzer.seatY(ctx.y);
    const unit = new Howitzer(
      scene, x, y, Howitzer.baseHp, shots, fireTarget, slot, Howitzer.coinReward, Howitzer.scoreReward,
    );
    unit.setPaceWave(1);
    return unit;
  }

  protected static growthRank(wave: number, debutWave: number): number {
    return EnemyUnit.growthRank(wave, debutWave);
  }
}
