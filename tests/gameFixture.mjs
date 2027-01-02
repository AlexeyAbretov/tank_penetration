// Снимки боя без Phaser. Оставляем настоящие обработчики урона, волн и сохранений.
import EventEmitter from 'eventemitter3';
import { RunResultController } from '@/controllers/RunResultController';
import { SpecializationChoiceController } from '@/controllers/SpecializationChoiceController';
import { RunSnapshot } from '@/scenes/RunSnapshot';
import { RunWallet } from '@/scenes/RunWallet';
import { GameSceneFactory } from '@/scenes/GameSceneFactory';
import { SpecializationBuild } from '@/specializations/specializationBuild';
import { combatBonuses } from '@/systems/combat/combatBonuses';
import { emptyRunStats } from '@/saves/runStatsSave';

export { GameSceneFactory, combatBonuses, RunWallet, SpecializationBuild };
export { difficultyHealth, difficultyDamage, difficultyPrice, difficultyReward, setDifficulty } from '@/difficulty';
export { GAME } from '@/gameConfig';
export { GroundDamage, readGround } from '@/systems/combat/GroundDamage';
export { createGroundMarks } from '@/gfx/groundMarks';
export { setLanguage, t } from '@/locale';
export { ShopPanel } from '@/ui/shops/ShopPanel';
export { SpecializationChoicePanel } from '@/ui/SpecializationChoicePanel';
export { DifficultyPanel } from '@/ui/difficulty/DifficultyPanel';
export { specializationChoiceView } from '@/ui/specializationChoiceView';
export { ProgressShopPanel } from '@/ui/shops/ProgressShopPanel';
export { WavePurchases } from '@/shops/wave/WavePurchases';
export { abilityList } from '@/ui/hud/abilityList';
export { ArtilleryAbility } from '@/abilities/artillery/ArtilleryAbility';
export { BarbedWire } from '@/entities/BarbedWire';
export { BomberStrike } from '@/abilities/bomber/BomberStrike';
export { EnemyShot } from '@/entities/projectiles/EnemyShot';
export { HeavyShell } from '@/entities/projectiles/HeavyShell';
export { EnemyUnit } from '@/entities/enemies/EnemyUnit';
export { Btr } from '@/entities/enemies/Btr';
export { HeavyTank } from '@/entities/enemies/HeavyTank';
export { GunnerInfantry } from '@/entities/enemies/GunnerInfantry';
export { Helicopter } from '@/entities/enemies/Helicopter';
export { PickupTruck } from '@/entities/enemies/pickup/PickupTruck';
export { RocketBuggy } from '@/entities/enemies/RocketBuggy';
export { HowitzerSounds } from '@/sounds/HowitzerSounds';
export { Howitzer } from '@/entities/enemies/Howitzer';
export { DroneCarrier } from '@/entities/enemies/DroneCarrier';
export { EnergyWall } from '@/abilities/wall/EnergyWall';
export { IonCannon } from '@/abilities/ion/IonCannon';
export { Mines } from '@/abilities/mines/Mines';
export { NuclearStrike } from '@/abilities/nuclear/NuclearStrike';
export { ABILITY_IDS, AUTO_APPLY_IDS } from '@/abilities/abilityIds';
export { BattleClock } from '@/controllers/BattleClock';
export { CombatSystem } from '@/systems/combat/CombatSystem';
export { ShellCombat } from '@/systems/combat/ShellCombat';
export { LaserCombat } from '@/systems/combat/LaserCombat';
export { MachineGunCombat } from '@/systems/combat/MachineGunCombat';
export { RicochetHits } from '@/systems/combat/RicochetHits';
export { ProjectileSystem } from '@/systems/combat/ProjectileSystem';
export { Rocket } from '@/entities/projectiles/Rocket';
export { RocketInfantry } from '@/entities/enemies/RocketInfantry';
export { AssaultInfantry } from '@/entities/enemies/AssaultInfantry';
export {
  aimSpeedFor,
  blastRadiusFor,
  fireDelayFor,
  knockbackPxFor,
  maxFireRateLevel,
  maxProgressAimSpeedLevel,
  maxProgressBlastLevel,
  maxShopAimSpeedLevel,
  maxShopBlastLevel,
} from '@/entities/tank/tankUpgrades';
export { Tank } from '@/entities/tank/Tank';
export { exhaustAt, trailAt } from '@/gfx/engine';
export { BurnEffect } from '@/gfx/BurnEffect';
export { wreckSmokeAt } from '@/gfx/wreckSmoke';
export { GuidedRocket } from '@/entities/projectiles/GuidedRocket';
export { HowitzerShell } from '@/entities/projectiles/HowitzerShell';
export { StrikeDrone } from '@/entities/projectiles/StrikeDrone';
export { default as Phaser, GameObjects, Physics } from './phaserStub.mjs';
export { EmpFlash } from '@/abilities/emp/EmpFlash';

// Настоящий конструктор боя связывает клавиши, способности и обработчик импульса.
export function abilityCombat(profile, purchases, bonuses) {
  const keys = new Map();
  const sounds = [];
  const holds = [];
  const shots = [];
  const units = [{ active: true, hold: ms => holds.push(ms), dropHold() {} }];
  const scene = {
    events: new EventEmitter(),
    registry: new Map(),
    time: { now: 0 },
    textures: { exists: () => false },
    add: { particles: () => ({ setDepth() {} }) },
    physics: { add: { group: () => ({ clear() {} }) } },
    input: { keyboard: { addKey(code) {
      const key = { justDown: false };
      keys.set(code, key);
      return key;
    } } },
  };
  class Combat extends profile.Combat {
    // Отладочные рамки требуют холста.
    afterConstruct() {}
  }
  const combat = new Combat(scene, {}, { getChildren: () => units }, purchases, bonuses,
    { getChildren: () => shots }, { baseHealthRatio: () => 1, onKill() {} }, {
      descent: { play: () => sounds.push('descent') },
      forceField: { play: () => sounds.push('spread') },
      laserShot: { play: () => sounds.push('wall') },
      ionCannon: { stopSweep() {}, startSweep() {}, playImpact() {} },
    });
  return { combat, scene, keys, sounds, holds, units, shots };
}

// Заглушка танка для сцены: вид берёт готовый список, спрайты Phaser не создаёт.
export function lookTank() {
  let ids = [];
  return {
    setLook(next) {
      ids = next.slice();
    },
    look() {
      return ids.slice();
    },
  };
}

export function soldier(slot) {
  return {
    slot, x: 500, y: 300, hp: 1, paceRank: 1, active: true, outOfCombat: false,
    displayWidth: 30, displayHeight: 40, originX: 0.5, originY: 1,
    scaleX: 1, displayOriginX: 15,
    body: { offset: { x: 0, y: 0 }, sourceWidth: 30 },
    coinReward: 1, scoreReward: 10,
    march() {},
    held: () => false,
    dropHold() {},
    mechanical: () => false,
    takes: () => true,
    hitCenter() { return { x: this.x, y: this.y - this.displayHeight * 0.42 }; },
    hitRect() { return null; },
    ionSole: () => null,
    hit(damage) {
      this.hp = Math.max(0, this.hp - damage);
      return this.hp === 0;
    },
    kill(blastAt) {
      this.outOfCombat = true;
      this.blastAt = blastAt;
    },
    sever(angle) {
      this.angle = angle;
      this.kill();
    },
  };
}

export function prepareResult(game) {
  game.run.result = new RunResultController(game.run, game.profile, {
    syncMode: () => game.syncMode(),
    blocksPlay: () => game.blocksPlay(),
    cancelShopTimers: () => game.cancelShopTimers(),
    closeSettings: () => game.closeSettings(),
  });
}

export function prepareChoice(game, panel = {
  visible: false,
  isOpen() { return this.visible; },
  open() { this.visible = true; },
  hide() { this.visible = false; },
}) {
  prepareResult(game);
  const { run } = game;
  run.choice = new SpecializationChoiceController(
    panel, run.specializations, game.profile.waves, run.player, run.shop, () => run.snapshot.write(),
    {
      syncMode: () => game.syncMode(),
      cancelShopTimers: () => game.cancelShopTimers(),
      openShopAfterChoice: () => game.openShopAfterChoice(),
    },
    id => run.stats.noteSpecialization(id),
  );
}

// Снимок использует те же объекты, которые меняются при попадании и восстановлении.
export function prepareSnapshot(game, bonuses) {
  const { campaign, waves } = game.profile;
  const run = game.run;
  run.wallet = new RunWallet(
    run.hud,
    bonuses,
    () => run.snapshot.request(),
    () => run.snapshot.write(),
    () => campaign.progressSave.load().score,
  );
  // Повторный снимок той же партии сохраняет уже восстановленную сборку.
  run.specializations ??= new SpecializationBuild();
  run.snapshot = new RunSnapshot(campaign.combatSave, { ...run, registry: game.registry, waves });
  run.snapshot.enable();
  prepareChoice(game);
}

export function prepareCombat(units, shop, progress = {}) {
  const [, , , game] = GameSceneFactory.scenes();
  const { profile } = game;
  const { waves } = profile;
  const bonuses = combatBonuses(Object.assign(profile.campaign.progressSave.load(), progress));
  const run = game.run = { commands: { forfeitPressed: () => false, pausePressed: () => false } };
  game.registry = new Map();
  run.hud = { setBalance() {}, setCoins() {} };
  run.shop = { capture: () => shop };
  run.player = {
    health: 100, isGameOver: false,
    damage(amount) {
      this.health -= amount;
      this.isGameOver = this.health <= 0;
    },
  };
  // Ранний выход проверяет запись урона от таймера или физики до update.
  run.difficulty = { isOpen: () => false };
  game.settingsOpen = true;
  game.time = { now: 0, delayedCall() {} };
  const enemies = { getChildren: () => units, add: unit => units.push(unit) };
  const enemyShots = { getChildren: () => [] };
  const onKill = (coins, score) => run.wallet.reward(coins, score);
  // Клавиши дебага и события сцены в этих проверках не нужны.
  waves.onBound = () => {};
  waves.bind(game, enemies, enemyShots, {}, () => run.player.isGameOver,
    () => {}, () => run.snapshot.request(), () => {}, onKill);
  waves.wave = 1;
  waves.awaitingClear = false;
  waves.remainingToSpawn = waves.enemyWaves.count(1) - units.length;
  waves.enemyWaves.kindOf = () => 'assault';
  waves.enemyWaves.restore = (_kind, ctx, hp, paceRank, slot) => ({
    ...soldier(slot), x: ctx.x, y: ctx.y, hp, paceRank,
  });
  run.combat = Object.assign(Object.create(profile.Combat.prototype), {
    scene: game, enemies, enemyShots, callbacks: { onKill },
    effects: { infantryDeath: { play() {} } },
    abilities: { status: () => ({ remainingMs: 0 }) }, flame: { cooldown: 0 },
    ionDamage: () => 1,
    captureMines: () => [],
    captureFlameWall: () => null,
  });
  prepareSnapshot(game, bonuses);
  stubFinishRun(run);
  return game;
}

// Заглушка сцены после гибели: счётчики, окно отчёта и покупки, которых нет у короткого прогона.
export function stubFinishRun(run) {
  run.stats ??= {
    addFightMs() {},
    noteWaveCleared() {},
    buildReport(input) {
      return stubDefeatReport(input);
    },
  };
  run.report ??= { show() {}, hide() {}, isOpen: () => false, applyLanguage() {}, layout() {} };
  run.specializations ??= { owned: () => [] };
  run.wallet ??= { score: 0 };
  run.wallet.getCoins ??= () => 0;
  run.player ??= { isGameOver: false };
  run.player.health ??= 0;
  run.shop ??= {};
  run.shop.purchases ??= {};
  run.shop.purchases.ownedAbilities ??= () => [];
  run.choice ??= { hide() {}, isOpen: () => false };
  return run;
}

export function stubDefeatReport(input) {
  const stats = emptyRunStats();
  return {
    ...stats,
    victory: input.victory,
    forfeit: input.forfeit,
    difficulty: input.difficulty,
    wave: input.wave,
    clearedWaves: input.victory ? input.wave : stats.clearedWaves,
    score: input.score,
    coins: input.coins,
    hp: input.hp,
    recordWave: Math.max(input.recordWave ?? 0, input.wave),
    bestScore: Math.max(input.bestScore ?? 0, input.score),
    beatWaveRecord: input.wave > (input.recordWave ?? 0),
    beatScoreRecord: input.score > (input.bestScore ?? 0),
    lastHit: null,
    ownedAbilities: [...(input.ownedAbilities ?? [])],
    laserOwned: Boolean(input.laserOwned),
    build: input.build ?? [],
    previous: input.previous ?? null,
  };
}
