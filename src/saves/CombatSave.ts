// Партия в localStorage. Обновление и закрытие вкладки поднимают ту же волну,
// а не новую игру. Снаряды не пишем: после загрузки враги просто стреляют заново.
// Счётчики партии пишутся вместе со снимком. Старая запись без поля читается как нули.
// Лежащие мины пишем: иначе поставленный заряд пропадает вместе с вкладкой.
// Стену огня пишем вместе с остатком срока: горение потом станет длиннее вкладки.
// Дебаг-партия — отдельный наследник: другой ключ и другая пустая запись.

import { ABILITY_IDS, type AbilityId } from '@/abilities/abilityIds';
import { artilleryRules } from '@/abilities/artillery/artilleryRules';
import { empRules } from '@/abilities/emp/empRules';
import { pushRules } from '@/abilities/push/pushRules';
import { napalmRules } from '@/abilities/napalm/napalmRules';
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
import { NuclearStrike } from '@/abilities/nuclear/NuclearStrike';
import {
  maxBlastLevel,
  maxFireRateLevel,
  maxShopAimSpeedLevel,
  maxShopFlightLevel,
  maxShopKnockbackLevel,
} from '@/entities/tank/tankUpgrades';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import { GAME } from '@/gameConfig';
import { maxBaseCasings } from '@/gfx/baseDecor';
import {
  readSpecializationSave,
  type SpecializationSave,
} from '@/specializations/specializationBuild';
import { readGround } from '@/systems/combat/GroundDamage';
import { readLandmarks, type LandmarkState } from '@/systems/combat/Landmarks';
import { MAX_WAVE_SIZE } from '@/systems/waves/planWave';
import {
  ENEMY_KINDS,
  type EnemySave,
  type EnemySaveKind,
  type WavePhase,
} from '@/types/EnemySave';
import type { RunStatsSave } from '@/types/RunReport';
import { requiredInt, requiredNumber } from './requiredInt';
import { readRunStats } from './runStatsSave';

export type { EnemySave, WavePhase } from '@/types/EnemySave';

const CAMPAIGN_KEY = 'tank-penetration-combat:v1';

export type ShopSave = {
  blast: number;
  damage: number;
  fireRate: number;
  // Уровни скорости снаряда. Старые сохранения читают 0.
  flight: number;
  // Уровни отталкивания снарядом. Старые сохранения читают 0.
  knockback: number;
  // Уровни поворота башни за эту партию. Старые сохранения читают 0: башня идёт с базовой скоростью.
  aimSpeed: number;
  wire: boolean;
  machineGun: boolean;
  laser: boolean;
  flame: boolean;
  salvo: boolean;
  artillery: boolean;
  // Уровни отката артиллерии за эту партию. Старые сохранения читают 0.
  artilleryCooldown: number;
  ion: boolean;
  // Уровни отката ионной пушки за эту партию. Старые сохранения читают 0.
  ionCooldown: number;
  // Уровни хода ионной пушки за эту партию. Старые сохранения читают 0: пятно идёт 5 с.
  ionSweep: number;
  mines: boolean;
  // Уровни отката мин за эту партию. Старые сохранения читают 0.
  minesCooldown: number;
  nuclear: boolean;
  // Уровни отката атомного взрыва за эту партию. Старые сохранения читают 0.
  nuclearCooldown: number;
  wall: boolean;
  // Уровни длительности стены за эту партию. Старые сохранения читают 0: завеса стоит 1 с.
  wallDuration: number;
  // Уровни отката стены за эту партию. Старые сохранения читают 0.
  wallCooldown: number;
  mgDamage: number;
  // Уровни перезарядки пулемёта за эту партию. Старые сохранения читают 0: пауза 3 с.
  mgFireRate: number;
  // Уровни полёта пули за эту партию. Старые сохранения читают 0: полёт 2 с.
  mgFlight: number;
  wireDamage: number;
  flameDamage: number;
  salvoDamage: number;
  artilleryDamage: number;
  ionDamage: number;
  minesDamage: number;
  bomber: boolean;
  // Уровни отката бомбардировщика за эту партию. Старые сохранения читают 0.
  bomberCooldown: number;
  // Уровни урона авиабомбы за эту партию. Старые сохранения читают 0.
  bomberDamage: number;
  emp: boolean;
  // Уровни отката ЭМИ за эту партию. Старые сохранения читают 0.
  empCooldown: number;
  // Уровни оглушения ЭМИ за эту партию. Старые сохранения читают 0: глушение 2 с.
  empStun: number;
  push: boolean;
  pushCooldown: number;
  napalm: boolean;
  napalmCooldown: number;
  napalmDuration: number;
  napalmDamage: number;
  // Порядок покупки способностей. Старые сохранения без поля читают ABILITY_IDS среди купленных.
  abilityOrder?: AbilityId[];
};

export type PlantedMineSave = {
  x: number;
  y: number;
};

export type FlameWallSave = {
  points: PlantedMineSave[];
  // Общий остаток: полное горение, сжатие костров и гашение земли.
  left: number;
};

export type SavedRun = {
  version: 1;
  score: number;
  coins: number;
  hp: number;
  haste: number;
  artilleryCooldownMs: number;
  minesCooldownMs: number;
  nuclearCooldownMs: number;
  ionCooldownMs: number;
  wallCooldownMs: number;
  bomberCooldownMs: number;
  empCooldownMs: number;
  pushCooldownMs: number;
  napalmCooldownMs: number;
  flameCooldownMs: number;
  flameWall: FlameWallSave | null;
  baseCasings?: number;
  ground?: number[];
  landmarks?: LandmarkState;
  wave: number;
  // Только в дебаге после начала выхода. Без поля действует настройка волн.
  waveLikeGame?: boolean;
  phase: WavePhase;
  spawned: number;
  enemies: EnemySave[];
  plantedMines: PlantedMineSave[];
  shop: ShopSave;
  // Два слота сборки. Старая запись без поля — пустые слоты.
  specializations: SpecializationSave['specializations'];
  // Открытый выбор после босса. Старая запись без поля — выбора нет.
  specializationChoice: SpecializationSave['specializationChoice'];
  // Пул открытого выбора. Старая запись без поля сверяет только карточки.
  specializationPool: SpecializationSave['specializationPool'];
  // Волна, на которой выбор уже взят или пропущен. Старая запись без поля ещё не отвечала.
  specializationAnsweredWave: SpecializationSave['specializationAnsweredWave'];
  // Счётчики этой партии. Старая запись без поля читается как нули.
  stats?: RunStatsSave;
};

export class CombatSave {
  constructor(protected readonly slot = 'normal') {}

  // В старой обычной партии мог остаться ускоренный темп.
  protected readonly maxHaste: number = 1;

  // Читает партию. null — начинать волну 1 с пустым магазином.
  // Битую запись стираем, чтобы следующий заход не спотыкался о неё снова.
  // Дебаг без записи подставляет пустой прогон: это старт проверки, а не сохранение.
  load(): SavedRun | null {
    return this.readStored() ?? this.emptyRun();
  }

  // Настоящая запись в хранилище. Пустой дебаг-прогон сюда не входит:
  // иначе «Продолжить» и старые сложности открывались бы в новой проверке.
  hasStoredRun(): boolean {
    return this.readStored() !== null;
  }

  private readStored(): SavedRun | null {
    let raw: string | null = null;
    try {
      // getItem бросает, если браузер запретил хранилище. Для игры это просто «сохранения нет».
      raw = localStorage.getItem(this.storageKey());
    } catch {
      return null;
    }
    if (!raw) {
      return null;
    }
    try {
      const value: unknown = JSON.parse(raw);
      const parsed = isRecord(value) ? this.parseRun(value) : null;
      if (!parsed) {
        this.clear();
        return null;
      }
      return parsed;
    } catch {
      this.clear();
      return null;
    }
  }

  protected parseRun(value: Record<string, unknown>): SavedRun | null {
    return parseRun(value, this.hpMax(), this.maxHaste);
  }

  save(data: SavedRun): void {
    try {
      localStorage.setItem(this.storageKey(), JSON.stringify(data));
    } catch {
      // Приватный режим или переполненная квота: партия просто не переживёт закрытие вкладки.
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(this.storageKey());
    } catch {
      // Хранилище недоступно — стирать нечего.
    }
  }

  // Обычная партия лежит отдельно от дебага, чтобы проверка юнитов её не затёрла.
  // У каждой сложности свой слот: иначе новая ступень затирала бы чужую партию.
  protected storageKey(): string {
    return CAMPAIGN_KEY + ':' + this.slot;
  }

  // Потолок сохранённого здоровья. Дебаг подставляет свой.
  protected hpMax(): number {
    return TankBaseHp.max;
  }

  // Пустого сохранения нет: сцена сама запускает первую волну.
  protected emptyRun(): SavedRun | null {
    return null;
  }
}

function parseRun(value: Record<string, unknown>, hpMax: number, maxHaste: number): SavedRun | null {
  // version отсекает старый формат. Поле из будущего файла тоже не подойдёт: игра его не понимает.
  if (value.version !== 1) {
    return null;
  }
  const score = requiredNumber(value.score, 0, 1_000_000);
  const coins = requiredNumber(value.coins, 0, 1_000_000);
  const hp =
    typeof value.hp === 'number' && value.hp > 0 ? requiredNumber(value.hp, Number.MIN_VALUE, hpMax) : null;
  const wave = requiredInt(value.wave, 1, 10_000);
  const phase = value.phase === 'combat' || value.phase === 'shop' ? value.phase : null;
  const shop = parseShop(value.shop);
  if (score === null || coins === null || hp === null || wave === null || phase === null || !shop) {
    return null;
  }

  const haste = requiredInt(value.haste, 1, maxHaste) ?? 1;
  const artilleryCooldownMs =
    requiredInt(value.artilleryCooldownMs, 0, artilleryRules.cooldownMs) ?? 0;
  const minesCooldownMs = requiredInt(value.minesCooldownMs, 0, Mines.shop.cooldownMs) ?? 0;
  const nuclearCooldownMs =
    requiredInt(value.nuclearCooldownMs, 0, NuclearStrike.shop.cooldownMs) ?? 0;
  // Старые сохранения не писали перезарядку ионной пушки: луча ещё не было.
  const ionCooldownMs = requiredInt(value.ionCooldownMs, 0, IonCannon.shop.cooldownMs) ?? 0;
  // Старые сохранения не писали перезарядку стены: завесы ещё не было.
  const wallCooldownMs = requiredInt(value.wallCooldownMs, 0, EnergyWall.shop.cooldownMs) ?? 0;
  // Старые сохранения не писали перезарядку бомбардировщика: пролёта ещё не было.
  const bomberCooldownMs = requiredInt(value.bomberCooldownMs, 0, BomberStrike.shop.cooldownMs) ?? 0;
  // Старые сохранения не писали перезарядку ЭМИ: вспышки ещё не было.
  const empCooldownMs = requiredInt(value.empCooldownMs, 0, empRules.cooldownMs) ?? 0;
  const pushCooldownMs = requiredInt(value.pushCooldownMs, 0, pushRules.cooldownMs) ?? 0;
  const napalmCooldownMs = requiredInt(value.napalmCooldownMs, 0, napalmRules.cooldownMs) ?? 0;
  // Старые сохранения не писали перезарядку огнемёта: струя просто ждёт новый заход.
  const flameCooldownMs = requiredInt(value.flameCooldownMs, 0, 60 * 60 * 1000) ?? 0;
  // Старые сохранения не писали стену огня: на поле её не было.
  const flameWall = parseFlameWall(value.flameWall);
  // В магазине список врагов пустой по смыслу фазы, даже если в JSON они остались.
  const enemies = phase === 'shop' ? [] : parseEnemies(value.enemies);
  // Старые сохранения не писали лежащие мины: поля просто нет, зарядов на нём не было.
  const plantedMines = parsePlantedMines(value.plantedMines);
  const spawned =
    phase === 'shop'
      ? 0
      : Math.min(
          MAX_WAVE_SIZE,
          Math.max(enemies.length, requiredInt(value.spawned, 0, MAX_WAVE_SIZE) ?? 0),
        );

  return {
    version: 1,
    score,
    coins,
    hp,
    haste,
    artilleryCooldownMs,
    minesCooldownMs,
    nuclearCooldownMs,
    ionCooldownMs,
    wallCooldownMs,
    bomberCooldownMs,
    empCooldownMs,
    pushCooldownMs,
    napalmCooldownMs,
    flameCooldownMs,
    flameWall,
    baseCasings: requiredInt(value.baseCasings, 0, maxBaseCasings) ?? undefined,
    ground: readGround(value.ground),
    landmarks: readLandmarks(value.landmarks),
    wave,
    phase,
    spawned,
    // В старом снимке награда могла уже попасть в счёт до удаления цели.
    // Её место учитываем в spawned даже без этого поля в файле, но врага не возвращаем.
    enemies: enemies.filter((enemy) => enemy.hp > 0),
    plantedMines,
    shop,
    ...readSpecializationSave(
      value.specializations,
      value.specializationChoice,
      value.specializationPool,
      value.specializationAnsweredWave,
    ),
    stats: readRunStats(value.stats),
  };
}

function parseShop(value: unknown): ShopSave | null {
  if (!isRecord(value)) {
    return null;
  }
  // Здесь проверяем общий потолок. При восстановлении магазин учтёт бонусы этой партии.
  // Старая запись могла хранить уровни выше потолка: лишнее срезаем.
  const blast = requiredInt(value.blast, 0, maxBlastLevel);
  const damage = requiredInt(value.damage, 0, 500);
  const fireRate = requiredInt(value.fireRate, 0, maxFireRateLevel(0));
  // Старые сохранения не писали полёт: снаряд шёл базовые 2 с.
  const flight = requiredInt(value.flight, 0, maxShopFlightLevel(0)) ?? 0;
  // Старые сохранения не писали отталкивание: снаряд врагов не толкал.
  const knockback = requiredInt(value.knockback, 0, maxShopKnockbackLevel(0)) ?? 0;
  // Старые сохранения не писали поворот башни: ствол шёл с базовой скоростью.
  const aimSpeed = requiredInt(value.aimSpeed, 0, maxShopAimSpeedLevel(0)) ?? 0;
  // Старые записи пробивания читаются и больше не действуют: шанс даёт только бронебойный.
  const wire = flag(value.wire);
  const machineGun = flag(value.machineGun);
  const artillery = flag(value.artillery);
  // Старые сохранения не писали мины, атомный взрыв и лазер: этих покупок ещё не было.
  const mines = flag(value.mines) ?? false;
  const laser = flag(value.laser) ?? false;
  // Старые сохранения не писали огнемёт: этой покупки ещё не было.
  const flame = flag(value.flame) ?? false;
  // Старые сохранения не писали РСЗО: этой покупки ещё не было.
  const salvo = flag(value.salvo) ?? false;
  const nuclear = flag(value.nuclear) ?? false;
  // Старые сохранения не писали откат артиллерии и мин: залп и постановка ждали базовую минуту.
  const artilleryCooldown = requiredInt(value.artilleryCooldown, 0, artilleryRules.maxShopCooldownLevel()) ?? 0;
  // Старые сохранения не писали ионную пушку: этой покупки ещё не было.
  const ion = flag(value.ion) ?? false;
  const ionCooldown = requiredInt(value.ionCooldown, 0, IonCannon.maxShopCooldownLevel) ?? 0;
  // Старые сохранения не писали ход ионной пушки: пятно шло базовые 5 с.
  const ionSweep = requiredInt(value.ionSweep, 0, IonCannon.maxShopSweepLevel) ?? 0;
  const minesCooldown = requiredInt(value.minesCooldown, 0, Mines.maxShopCooldownLevel) ?? 0;
  const nuclearCooldown = requiredInt(value.nuclearCooldown, 0, NuclearStrike.maxShopCooldownLevel(0)) ?? 0;
  // Старые сохранения не писали энергетическую стену: этой покупки ещё не было.
  const wall = flag(value.wall) ?? false;
  const wallDuration = requiredInt(value.wallDuration, 0, EnergyWall.maxShopDurationLevel) ?? 0;
  const wallCooldown = requiredInt(value.wallCooldown, 0, EnergyWall.maxShopCooldownLevel) ?? 0;
  // Старые сохранения не писали урон партии у пулемёта, проволоки, огнемёта, РСЗО, артиллерии и мин.
  const mgDamage = requiredInt(value.mgDamage, 0, 500) ?? 0;
  // Старые сохранения не писали перезарядку и полёт пулемёта: пауза 3 с, полёт 2 с.
  const mgFireRate = requiredInt(value.mgFireRate, 0, MachineGun.maxFireRateLevel(0)) ?? 0;
  const mgFlight = requiredInt(value.mgFlight, 0, MachineGun.maxShopFlightLevel(0)) ?? 0;
  const wireDamage = requiredInt(value.wireDamage, 0, 500) ?? 0;
  const flameDamage = requiredInt(value.flameDamage, 0, 500) ?? 0;
  const salvoDamage = requiredInt(value.salvoDamage, 0, 500) ?? 0;
  const artilleryDamage = requiredInt(value.artilleryDamage, 0, 500) ?? 0;
  const ionDamage = requiredInt(value.ionDamage, 0, 500) ?? 0;
  const minesDamage = requiredInt(value.minesDamage, 0, 500) ?? 0;
  // Старые сохранения не писали бомбардировщик: этой покупки ещё не было.
  const bomber = flag(value.bomber) ?? false;
  const bomberCooldown = requiredInt(value.bomberCooldown, 0, BomberStrike.maxShopCooldownLevel) ?? 0;
  const bomberDamage = requiredInt(value.bomberDamage, 0, 500) ?? 0;
  // Старые сохранения не писали ЭМИ: этой покупки ещё не было.
  const emp = flag(value.emp) ?? false;
  const empCooldown = requiredInt(value.empCooldown, 0, empRules.maxShopCooldownLevel()) ?? 0;
  const empStun = requiredInt(value.empStun, 0, empRules.maxShopStunLevel()) ?? 0;
  if (
    blast === null ||
    damage === null ||
    fireRate === null ||
    wire === null ||
    machineGun === null ||
    artillery === null
  ) {
    return null;
  }
  return {
    blast,
    damage,
    fireRate,
    flight,
    knockback,
    aimSpeed,
    wire,
    machineGun,
    laser,
    flame,
    salvo,
    artillery,
    artilleryCooldown,
    ion,
    ionCooldown,
    ionSweep,
    mines,
    minesCooldown,
    nuclear,
    nuclearCooldown,
    wall,
    wallDuration,
    wallCooldown,
    mgDamage,
    mgFireRate,
    mgFlight,
    wireDamage,
    flameDamage,
    salvoDamage,
    artilleryDamage,
    ionDamage,
    minesDamage,
    bomber,
    bomberCooldown,
    bomberDamage,
    emp,
    empCooldown,
    empStun,
    push: flag(value.push) ?? false,
    pushCooldown: requiredInt(value.pushCooldown, 0, pushRules.maxShopCooldownLevel(0)) ?? 0,
    napalm: flag(value.napalm) ?? false,
    napalmCooldown: requiredInt(value.napalmCooldown, 0, napalmRules.maxShopCooldownLevel()) ?? 0,
    napalmDuration: requiredInt(value.napalmDuration, 0, napalmRules.maxShopDurationLevel) ?? 0,
    napalmDamage: requiredInt(value.napalmDamage, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    abilityOrder: parseAbilityOrder(value.abilityOrder),
  };
}

function parseAbilityOrder(value: unknown): AbilityId[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const order: AbilityId[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && (ABILITY_IDS as readonly string[]).includes(entry) && !order.includes(entry as AbilityId)) {
      order.push(entry as AbilityId);
    }
  }
  return order;
}

function parseFlameWall(value: unknown): FlameWallSave | null {
  if (!isRecord(value)) {
    return null;
  }
  const left = requiredInt(value.left, 1, 60 * 60 * 1000);
  if (left === null || !Array.isArray(value.points)) {
    return null;
  }
  const points: PlantedMineSave[] = [];
  for (const entry of value.points) {
    if (points.length >= 64 || !isRecord(entry)) {
      continue;
    }
    const x = finite(entry.x, -400, 8000);
    const y = finite(entry.y, -200, 2000);
    if (x === null || y === null) {
      continue;
    }
    points.push({ x: Math.round(x), y: Math.round(y) });
  }
  if (points.length === 0) {
    return null;
  }
  return { points, left };
}

function parsePlantedMines(value: unknown): PlantedMineSave[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const field = Mines.field;
  const mines: PlantedMineSave[] = [];
  for (const entry of value) {
    if (mines.length >= 48 || !isRecord(entry)) {
      continue;
    }
    const x = finite(entry.x, field.minX, field.maxX);
    const y = finite(entry.y, field.minY, field.maxY);
    if (x === null || y === null) {
      continue;
    }
    mines.push({ x: Math.round(x), y: Math.round(y) });
  }
  return mines;
}

function parseEnemies(value: unknown): EnemySave[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const enemies: EnemySave[] = [];
  for (const entry of value) {
    if (enemies.length >= MAX_WAVE_SIZE || !isRecord(entry)) {
      continue;
    }
    const kind = enemyKind(entry.kind);
    const x = finite(entry.x, -200, GAME.width + 400);
    const y = finite(entry.y, 0, GAME.height);
    const hp = requiredNumber(entry.hp, 0, 100_000);
    const pace = requiredInt(entry.pace, 1, 10_000);
    if (!kind || x === null || y === null || hp === null || pace === null) {
      continue;
    }
    // Место в очереди. Старые записи его не писали: тогда волна подставит порядок в списке.
    const slot = entry.slot === undefined ? undefined : requiredInt(entry.slot, 0, 10_000);
    // Сколько солдат уже вышло из БТР. Чужое или битое число не выбрасывает врага: дверь считается закрытой.
    const dropped = entry.dropped === undefined ? undefined : requiredInt(entry.dropped, 0, 11);
    const saved: EnemySave = { kind, x, y, hp, pace };
    if (slot !== undefined && slot !== null) {
      saved.slot = slot;
    }
    if (dropped !== undefined && dropped !== null && dropped > 0) {
      saved.dropped = dropped;
    }
    // Шаг штурмовика по высоте. Старая запись без точки идёт по сохранённой линии.
    if (kind === 'assault') {
      const postY = entry.postY === undefined ? undefined : finite(entry.postY, 0, GAME.height);
      if (postY !== undefined && postY !== null) {
        saved.postY = postY;
      }
    }
    // Фаза САУ. Старая запись без поля едет вперёд, как раньше.
    if (kind === 'howitzer') {
      const shift = howitzerShift(entry.shift);
      const pause = entry.pause === undefined ? undefined : requiredInt(entry.pause, 0, 10_000);
      if (shift) {
        saved.shift = shift;
      }
      if (shift === 'pause' && pause !== undefined && pause !== null) {
        saved.pause = pause;
      }
    }
    // Фаза ракетчика. Чужая или битая запись оставляет его сидеть на сохранённой точке.
    if (kind === 'rocket') {
      const shift = rocketShift(entry.shift);
      const wait = entry.wait === undefined ? undefined : requiredInt(entry.wait, 0, 10_000);
      const pause = entry.pause === undefined ? undefined : requiredInt(entry.pause, 0, 2_000);
      const postX = entry.postX === undefined ? undefined : finite(entry.postX, -200, GAME.width + 400);
      const postY = entry.postY === undefined ? undefined : finite(entry.postY, 0, GAME.height);
      const shots = entry.shots === undefined ? undefined : requiredInt(entry.shots, 0, 20);
      if (shift) {
        saved.shift = shift;
      }
      if (wait !== undefined && wait !== null) {
        saved.wait = wait;
      }
      if (pause !== undefined && pause !== null) {
        saved.pause = pause;
      }
      if (postX !== undefined && postX !== null && postY !== undefined && postY !== null) {
        saved.postX = postX;
        saved.postY = postY;
      }
      if (shots !== undefined && shots !== null && shots > 0) {
        saved.shots = shots;
      }
    }
    enemies.push(saved);
  }
  return enemies;
}

function rocketShift(value: unknown): EnemySave['shift'] | null {
  return value === 'recoil' || value === 'seek' || value === 'move' || value === 'aim' ? value : null;
}

function howitzerShift(value: unknown): EnemySave['shift'] | null {
  return value === 'in' || value === 'pause' || value === 'out' ? value : null;
}

function enemyKind(value: unknown): EnemySaveKind | null {
  if (typeof value !== 'string' || !(ENEMY_KINDS as readonly string[]).includes(value)) {
    return null;
  }
  return value as EnemySaveKind;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function flag(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function finite(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  if (value < min || value > max) {
    return null;
  }
  return value;
}
