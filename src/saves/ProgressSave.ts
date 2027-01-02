// Улучшения между проигрышами. Партия стирается со смертью базы,
// а эти уровни и непотраченный score остаются в localStorage.
// Отчёт, рекорды ступени и краткая прошлая партия тоже здесь. Старый прогресс без отчёта открывает магазин как раньше.

import { artilleryRules } from '@/abilities/artillery/artilleryRules';
import { empRules } from '@/abilities/emp/empRules';
import { BomberStrike } from '@/abilities/bomber/BomberStrike';
import { EnergyWall } from '@/abilities/wall/EnergyWall';
import { IonCannon } from '@/abilities/ion/IonCannon';
import { LaserDefense } from '@/entities/LaserDefense';
import { MachineGun } from '@/entities/MachineGun';
import { Mines } from '@/abilities/mines/Mines';
import { NuclearStrike } from '@/abilities/nuclear/NuclearStrike';
import { pushRules } from '@/abilities/push/pushRules';
import { napalmRules } from '@/abilities/napalm/napalmRules';
import { RocketSalvo } from '@/entities/RocketSalvo';
import {
  maxAbsorbChance,
  maxProgressAimSpeedLevel,
  maxProgressBlastLevel,
  maxProgressFlightLevel,
  maxProgressKnockbackLevel,
  maxProgressSpeedLevel,
} from '@/entities/tank/tankUpgrades';
import { TankBaseHp } from '@/entities/tank/TankBaseHp';
import type { DefeatReport, PreviousRunSave } from '@/types/RunReport';
import { requiredInt, requiredNumber } from './requiredInt';
import { readDefeatReport, readPreviousRun } from './runStatsSave';

const CAMPAIGN_KEY = 'tank-penetration-progress:v1';
const SCORE_MAX = 100_000_000;
const LEVEL_MAX = 500;
// Потолка в магазине нет. Число только держит запись в целом.
const MG_DAMAGE_LEVEL_MAX = 1_000_000;

export type SavedProgress = {
  version: 1;
  score: number;
  awaitingShop: boolean;
  victory: boolean;
  coins: number;
  // Сколько лишних очков даёт каждое убийство. 0 — только базовые 10.
  points: number;
  damage: number;
  blast: number;
  // Пиксели отталкивания снарядом танка. 0 — снаряд не толкает.
  knockback: number;
  // Проценты шанса поглотить чужой патрон или снаряд. 0 — каждый наносит урон.
  absorb: number;
  // Сколько раз докуплено здоровье танка. 0 — базовый запас. Шаг и потолок считает TankBaseHp.
  hp: number;
  speed: number;
  // Сколько раз укорочен полёт снаряда. 0 — базовые 2 с через поле.
  flight: number;
  // Сколько раз ускорен поворот башни. 0 — базовые 5°/с. Прогресс сам останавливается на 25°/с.
  aimSpeed: number;
  // Сколько раз докуплена пуля пулемёта. 0 — одна пуля, 9 — десять.
  bullets: number;
  // Сколько раз докуплен урон пули пулемёта. 0 — базовый урон пули.
  mgDamage: number;
  // Сколько раз укорочена пауза пулемёта. 0 — базовые 3 с. Прогресс сам останавливается на 0,50 с.
  mgSpeed: number;
  // Сколько раз укорочен полёт пули. 0 — базовые 2 с. Прогресс сам останавливается на 0,60 с.
  mgFlight: number;
  // Сколько раз докуплен луч лазера. 0 — один луч, 2 — три.
  laserShots: number;
  // Сколько раз укорочен откат лазера. 0 — базовые 3 с. Прогресс сам останавливается на 1 с.
  laserCooldown: number;
  // Сколько раз докуплена ракета РСЗО. 0 — три ракеты, 5 — восемь.
  salvoRockets: number;
  // Сколько раз докуплен снаряд артиллерии. 0 — три снаряда, 3 — шесть.
  artilleryShells: number;
  // Сколько раз докуплена мина. 0 — три мины, 3 — шесть.
  minesCount: number;
  // Сколько раз докуплен урон ракеты РСЗО. 0 — базовый урон. Потолка нет.
  salvoDamage: number;
  // Сколько раз докуплен урон снаряда артиллерии. 0 — базовый урон. Потолка нет.
  artilleryDamage: number;
  // Сколько раз докуплен урон ионной пушки. 0 — базовый урон. Потолка нет.
  ionDamage: number;
  // Сколько раз докуплен урон мины. 0 — базовый урон. Потолка нет.
  minesDamage: number;
  // Сколько раз докуплен урон колючей проволоки. 0 — базовый урон. Потолка нет.
  wireDamage: number;
  // Сколько раз докуплен урон огнемёта. 0 — базовый урон струи и пятна. Потолка нет.
  flameDamage: number;
  // Сколько раз укорочен откат артиллерии. 0 — базовая минута. Прогресс сам останавливается на 40 с.
  artilleryCooldown: number;
  // Сколько раз укорочен откат ионной пушки. 0 — базовая минута. Прогресс сам останавливается на 40 с.
  ionCooldown: number;
  // Сколько раз укорочен ход ионной пушки. 0 — базовые 5 с. Прогресс сам снимает 1 с и останавливается на 4 с.
  ionSweep: number;
  // Сколько раз расширен луч. 0 — базовая ширина. Шаг 10%, потолок 2,5 раза.
  ionWidth: number;
  // Сколько раз укорочен откат мин. 0 — базовая минута. Прогресс сам останавливается на 40 с.
  minesCooldown: number;
  // Сколько раз укорочен откат атомного взрыва. 0 — базовые 3 минуты. Прогресс сам останавливается на 2:30.
  nuclearCooldown: number;
  pushCooldown: number;
  napalmCooldown: number;
  napalmWidth: number;
  napalmDuration: number;
  napalmDamage: number;
  // Сколько раз удлинена энергетическая стена. 0 — базовая 1 с. Прогресс сам прибавляет 1 с и останавливается на 2 с.
  wallDuration: number;
  // Сколько раз укорочен откат энергетической стены. 0 — базовые 3 минуты. Прогресс сам снимает 0,5 с.
  wallCooldown: number;
  // Сколько раз докуплен урон авиабомбы. 0 — базовый урон. Потолка нет.
  bomberDamage: number;
  // Сколько раз укорочен откат бомбардировщика. 0 — базовые 3 минуты. Прогресс сам снимает 1 минуту.
  bomberCooldown: number;
  // Сколько раз укорочен откат ЭМИ. 0 — базовые 3 минуты. Прогресс сам снимает 1 минуту.
  empCooldown: number;
  // Сколько раз удлинено глушение ЭМИ. 0 — базовые 2 с. Прогресс сам прибавляет 0,5 с.
  empStun: number;
  // Куплена ли автострельба. Танк стреляет сам, когда враг уже в кадре и иконка справа включена.
  autoFire: boolean;
  // Выключатель уже купленной автострельбы. Пока false, танк ждёт левую кнопку.
  autoFireOn: boolean;
  // Куплено ли автонаведение. Башня сама держит одну цель в кадре, пока та жива.
  autoAim: boolean;
  // Выключатель уже купленного автонаведения. Пока false, башню ведёт курсор.
  autoAimOn: boolean;
  // Куплена ли автопокупка. Магазин волны сам тратит монеты и уходит на следующую.
  autoShop: boolean;
  // Выключатель уже купленной автопокупки. Пока false, окно магазина волны ждёт игрока.
  autoShopOn: boolean;
  // Куплено ли автоприменение артиллерии. Удар ждёт наземное скопление, наземного босса или низкое здоровье базы.
  autoArtillery: boolean;
  // Выключатель уже купленного автоприменения. Пока false, удар ждёт клавишу или иконку.
  autoArtilleryOn: boolean;
  // Куплено ли автоприменение мин. Постановка сама через секунду после готовности.
  autoMines: boolean;
  // Выключатель уже купленного автоприменения. Пока false, мины ждут клавишу или иконку.
  autoMinesOn: boolean;
  // Куплено ли автоприменение ионной пушки. Луч ждёт двух живых, босса, тяжёлую машину или низкое здоровье базы.
  autoIon: boolean;
  // Выключатель уже купленного автоприменения. Пока false, луч ждёт клавишу или иконку.
  autoIonOn: boolean;
  // Куплено ли автоприменение бомбардировщика. Пролёт ждёт наземную линию, наземного босса, тесное наземное поле или низкое здоровье базы.
  autoBomber: boolean;
  // Выключатель уже купленного автоприменения. Пока false, пролёт ждёт клавишу или иконку.
  autoBomberOn: boolean;
  // Куплено ли автоприменение энергетической стены. Завеса сама через секунду после готовности, если входящий выстрел успеет погаснуть на ней.
  autoWall: boolean;
  // Выключатель уже купленного автоприменения. Пока false, завеса ждёт клавишу или иконку.
  autoWallOn: boolean;
  autoNuclear: boolean;
  autoNuclearOn: boolean;
  autoEmp: boolean;
  autoEmpOn: boolean;
  autoPush: boolean;
  autoPushOn: boolean;
  autoNapalm: boolean;
  autoNapalmOn: boolean;
  // Отчёт последней гибели или победы. Старая запись без поля открывает магазин как раньше.
  defeatReport: DefeatReport | null;
  // Пока true, перезагрузка снова открывает отчёт, а не магазин.
  reportOpen: boolean;
  // Рекорд волны этой ступени. 0 — партий ещё не было.
  recordWave: number;
  // Лучшие очки одной партии этой ступени.
  bestScore: number;
  // Краткая прошлая партия этой ступени. null — сравнивать не с чем.
  previousRun: PreviousRunSave | null;
};

export class ProgressSave {
  constructor(protected readonly slot = 'normal') {}

  // Одна запись на экземпляр. Магазин держит её и меняет поля, сцена читает те же числа.
  private current: SavedProgress | null = null;

  load(): SavedProgress {
    if (this.current) {
      // Кэш мог пережить появление поля: без уровня башня получила бы пустую скорость.
      if (!Number.isFinite(this.current.aimSpeed)) {
        this.current.aimSpeed = 0;
      }
      return this.current;
    }
    this.current = this.read() ?? this.empty();
    return this.current;
  }

  // Флаг магазина очков из записи. Пустой слот не читаем через load():
  // дебаг иначе выдал бы покупки ступеням, которые ещё не открывали.
  storedAwaitingShop(): boolean {
    if (this.current) {
      return this.current.awaitingShop;
    }
    return this.read()?.awaitingShop === true;
  }

  // Магазин очков уже держит ссылку на эту запись, даже когда новую игру выбрали в меню.
  reset(): void {
    const progress = this.load();
    Object.assign(progress, this.empty());
    this.save(progress);
  }

  save(data: SavedProgress): void {
    this.current = data;
    try {
      localStorage.setItem(this.storageKey(), JSON.stringify(data));
    } catch {
      // Приватный режим или переполненная квота: улучшения живут до закрытия вкладки.
    }
  }

  // Обычный прогресс лежит отдельно от дебага, чтобы проверка юнитов его не затёрла.
  // У каждой сложности свой слот: иначе новая ступень затирала бы чужие уровни.
  protected storageKey(): string {
    return CAMPAIGN_KEY + ':' + this.slot;
  }

  protected empty(): SavedProgress {
    return {
      version: 1,
      score: 0,
      awaitingShop: false,
      victory: false,
      coins: 0,
      points: 0,
      damage: 0,
      blast: 0,
      knockback: 0,
      absorb: 0,
      hp: 0,
      speed: 0,
      flight: 0,
      aimSpeed: 0,
      bullets: 0,
      mgDamage: 0,
      mgSpeed: 0,
      mgFlight: 0,
      laserShots: 0,
      laserCooldown: 0,
      salvoRockets: 0,
      artilleryShells: 0,
      minesCount: 0,
      salvoDamage: 0,
      artilleryDamage: 0,
      ionDamage: 0,
      minesDamage: 0,
      wireDamage: 0,
      flameDamage: 0,
      artilleryCooldown: 0,
      ionCooldown: 0,
      ionSweep: 0,
      ionWidth: 0,
      minesCooldown: 0,
      nuclearCooldown: 0,
      pushCooldown: 0,
      napalmCooldown: 0,
      napalmWidth: 0,
      napalmDuration: 0,
      napalmDamage: 0,
      wallDuration: 0,
      wallCooldown: 0,
      bomberDamage: 0,
      bomberCooldown: 0,
      empCooldown: 0,
      empStun: 0,
      autoFire: false,
      autoFireOn: false,
      autoAim: false,
      autoAimOn: false,
      autoShop: false,
      autoShopOn: false,
      autoArtillery: false,
      autoArtilleryOn: false,
      autoMines: false,
      autoMinesOn: false,
      autoIon: false,
      autoIonOn: false,
      autoBomber: false,
      autoBomberOn: false,
      autoWall: false,
      autoWallOn: false,
      autoNuclear: false,
      autoNuclearOn: false,
      autoEmp: false,
      autoEmpOn: false,
      autoPush: false,
      autoPushOn: false,
      autoNapalm: false,
      autoNapalmOn: false,
      defeatReport: null,
      reportOpen: false,
      recordWave: 0,
      bestScore: 0,
      previousRun: null,
    };
  }

  private read(): SavedProgress | null {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(this.storageKey());
    } catch {
      return null;
    }
    if (!raw) {
      return null;
    }
    try {
      const parsed = parseProgress(JSON.parse(raw));
      if (!parsed) {
        localStorage.removeItem(this.storageKey());
      }
      return parsed;
    } catch {
      try {
        localStorage.removeItem(this.storageKey());
      } catch {
        // Хранилище недоступно — стирать нечего.
      }
      return null;
    }
  }
}

function parseProgress(value: unknown): SavedProgress | null {
  if (!isRecord(value) || value.version !== 1) {
    return null;
  }
  return {
    version: 1,
    score: requiredNumber(value.score, 0, SCORE_MAX) ?? 0,
    awaitingShop: value.awaitingShop === true,
    victory: value.awaitingShop === true && value.victory === true,
    coins: requiredInt(value.coins, 0, LEVEL_MAX) ?? 0,
    points: requiredInt(value.points, 0, LEVEL_MAX) ?? 0,
    damage: requiredInt(value.damage, 0, LEVEL_MAX) ?? 0,
    // Старый прогресс взрыва мог быть выше потолка: лишнее срезаем.
    blast: requiredInt(value.blast, 0, maxProgressBlastLevel) ?? 0,
    // Старые сохранения не писали отталкивание: снаряд врагов не толкал.
    knockback: requiredInt(value.knockback, 0, maxProgressKnockbackLevel) ?? 0,
    // Старые записи пробивания читаются и больше не действуют: шанс даёт только бронебойный.
    // Старые сохранения не писали поглощение: каждый патрон бил по броне.
    absorb: requiredInt(value.absorb, 0, maxAbsorbChance) ?? 0,
    // Старые сохранения не писали здоровье: запас оставался базовым.
    hp: requiredInt(value.hp, 0, TankBaseHp.maxLevel) ?? 0,
    speed: requiredInt(value.speed, 0, maxProgressSpeedLevel) ?? 0,
    // Старые сохранения не писали полёт: снаряд шёл базовые 2 с.
    flight: requiredInt(value.flight, 0, maxProgressFlightLevel) ?? 0,
    // Старые сохранения не писали поворот башни: ствол шёл с базовой скоростью.
    aimSpeed: requiredInt(value.aimSpeed, 0, maxProgressAimSpeedLevel) ?? 0,
    bullets: requiredInt(value.bullets, 0, MachineGun.maxBulletLevel) ?? 0,
    mgDamage: requiredInt(value.mgDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    // Старые сохранения не писали перезарядку и полёт пулемёта: пауза 3 с, полёт 2 с.
    mgSpeed: requiredInt(value.mgSpeed, 0, MachineGun.maxProgressSpeedLevel) ?? 0,
    mgFlight: requiredInt(value.mgFlight, 0, MachineGun.maxProgressFlightLevel) ?? 0,
    laserShots: requiredInt(value.laserShots, 0, LaserDefense.maxShotLevel) ?? 0,
    // Старые сохранения не писали откат лазера: луч ждал базовые 3 с.
    laserCooldown: requiredInt(value.laserCooldown, 0, LaserDefense.maxProgressCooldownLevel) ?? 0,
    // Старые сохранения не писали число ракет, снарядов и мин: залп оставался базовым.
    salvoRockets: requiredInt(value.salvoRockets, 0, RocketSalvo.maxRocketLevel) ?? 0,
    artilleryShells: requiredInt(value.artilleryShells, 0, artilleryRules.maxShellLevel()) ?? 0,
    minesCount: requiredInt(value.minesCount, 0, Mines.maxMineLevel) ?? 0,
    // Старые сохранения не писали урон ракет, снарядов и мин: бил базовый урон.
    salvoDamage: requiredInt(value.salvoDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    artilleryDamage: requiredInt(value.artilleryDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    // Старые сохранения не писали урон ионной пушки: бил базовый урон.
    ionDamage: requiredInt(value.ionDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    minesDamage: requiredInt(value.minesDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    // Старые сохранения не писали урон проволоки: рана оставалась базовой.
    wireDamage: requiredInt(value.wireDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    // Старые сохранения не писали урон огнемёта: струя и пятно били без этой прибавки.
    flameDamage: requiredInt(value.flameDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    // Старые сохранения не писали откат артиллерии и мин: залп и постановка ждали базовую минуту.
    artilleryCooldown: requiredInt(value.artilleryCooldown, 0, artilleryRules.maxProgressCooldownLevel()) ?? 0,
    // Старые сохранения не писали откат ионной пушки: луч ждал базовую минуту.
    ionCooldown: requiredInt(value.ionCooldown, 0, IonCannon.maxProgressCooldownLevel) ?? 0,
    // Старые сохранения не писали ход ионной пушки: пятно шло базовые 5 с.
    ionSweep: requiredInt(value.ionSweep, 0, IonCannon.maxProgressSweepLevel) ?? 0,
    // Старые сохранения не писали ширину луча: столб оставался базовым.
    ionWidth: requiredInt(value.ionWidth, 0, IonCannon.maxProgressWidthLevel) ?? 0,
    minesCooldown: requiredInt(value.minesCooldown, 0, Mines.maxProgressCooldownLevel) ?? 0,
    // Старые сохранения не писали откат атомного взрыва: бомба ждала базовые 3 минуты.
    nuclearCooldown: requiredInt(value.nuclearCooldown, 0, NuclearStrike.maxProgressCooldownLevel) ?? 0,
    pushCooldown: requiredInt(value.pushCooldown, 0, pushRules.maxProgressCooldownLevel()) ?? 0,
    napalmCooldown: requiredInt(value.napalmCooldown, 0, napalmRules.maxProgressCooldownLevel()) ?? 0,
    napalmWidth: requiredInt(value.napalmWidth, 0, napalmRules.maxProgressWidthLevel) ?? 0,
    napalmDuration: requiredInt(value.napalmDuration, 0, napalmRules.maxProgressDurationLevel) ?? 0,
    napalmDamage: requiredInt(value.napalmDamage, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    // Старые сохранения не писали стену: завеса ждала базовую секунду и базовые 3 минуты.
    wallDuration: requiredInt(value.wallDuration, 0, EnergyWall.maxProgressDurationLevel) ?? 0,
    wallCooldown: requiredInt(value.wallCooldown, 0, EnergyWall.maxProgressCooldownLevel) ?? 0,
    // Старые сохранения не писали бомбардировщик: бомба била бы базовым уроном и ждала 3 минуты.
    bomberDamage: requiredInt(value.bomberDamage, 0, MG_DAMAGE_LEVEL_MAX) ?? 0,
    bomberCooldown: requiredInt(value.bomberCooldown, 0, BomberStrike.maxProgressCooldownLevel) ?? 0,
    // Старые сохранения не писали ЭМИ: вспышка ждала 3 минуты и глушила 2 с.
    empCooldown: requiredInt(value.empCooldown, 0, empRules.maxProgressCooldownLevel()) ?? 0,
    empStun: requiredInt(value.empStun, 0, empRules.maxProgressStunLevel()) ?? 0,
    // Старые сохранения не писали автострельбу: она жила в партии и умирала с базой.
    autoFire: value.autoFire === true,
    autoFireOn: value.autoFire === true && value.autoFireOn !== false,
    // Старые сохранения не писали автонаведение: башню вёл курсор.
    autoAim: value.autoAim === true,
    autoAimOn: value.autoAim === true && value.autoAimOn !== false,
    // Старые сохранения не писали автопокупку: магазин волны ждал кнопку.
    autoShop: value.autoShop === true,
    autoShopOn: value.autoShop === true && value.autoShopOn !== false,
    // Старые сохранения не писали автоприменение: удар и мины ждали клавишу.
    autoArtillery: value.autoArtillery === true,
    autoArtilleryOn: value.autoArtillery === true && value.autoArtilleryOn !== false,
    autoMines: value.autoMines === true,
    autoMinesOn: value.autoMines === true && value.autoMinesOn !== false,
    // Старые сохранения не писали автоприменение луча: он ждал клавишу.
    autoIon: value.autoIon === true,
    autoIonOn: value.autoIon === true && value.autoIonOn !== false,
    // Старые сохранения не писали автоприменение пролёта: он ждал клавишу.
    autoBomber: value.autoBomber === true,
    autoBomberOn: value.autoBomber === true && value.autoBomberOn !== false,
    // Старые сохранения не писали автоприменение завесы: она ждала клавишу.
    autoWall: value.autoWall === true,
    autoWallOn: value.autoWall === true && value.autoWallOn !== false,
    autoNuclear: value.autoNuclear === true,
    autoNuclearOn: value.autoNuclear === true && value.autoNuclearOn !== false,
    autoEmp: value.autoEmp === true,
    autoEmpOn: value.autoEmp === true && value.autoEmpOn !== false,
    autoPush: value.autoPush === true,
    autoPushOn: value.autoPush === true && value.autoPushOn !== false,
    autoNapalm: value.autoNapalm === true,
    autoNapalmOn: value.autoNapalm === true && value.autoNapalmOn !== false,
    defeatReport: readDefeatReport(value.defeatReport),
    reportOpen: value.reportOpen === true,
    recordWave: requiredInt(value.recordWave, 0, 10_000) ?? 0,
    bestScore: requiredNumber(value.bestScore, 0, SCORE_MAX) ?? 0,
    previousRun: readPreviousRun(value.previousRun),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
