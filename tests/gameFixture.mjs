// Снимки боя без Phaser. Оставляем настоящие обработчики урона, волн и сохранений.
import EventEmitter from 'eventemitter3';
import { GameSceneFactory } from '@/scenes/GameSceneFactory';
import { combatBonuses } from '@/systems/combat/combatBonuses';

export { GameSceneFactory, combatBonuses };
export { WavePurchases } from '@/shops/WavePurchases';
export { AbilityList } from '@/abilities/AbilityList';
export { ArtilleryStrikeAbility } from '@/abilities/ArtilleryStrikeAbility';
export { BarbedWire } from '@/entities/BarbedWire';
export { BomberStrike } from '@/entities/BomberStrike';
export { EnemyShot } from '@/entities/EnemyShot';
export { EnergyWall } from '@/entities/EnergyWall';
export { IonCannon } from '@/entities/IonCannon';
export { Mines } from '@/entities/Mines';
export { NuclearStrike } from '@/entities/NuclearStrike';
export { ABILITY_IDS, AUTO_APPLY_IDS } from '@/abilities/Ability.definitions';
export { BattleClock } from '@/controllers/BattleClock';
export { CombatSystem } from '@/systems/CombatSystem';
export { ProjectileSystem } from '@/systems/ProjectileSystem';
export { Rocket } from '@/entities/Rocket';
export { BuggyRocket } from '@/entities/BuggyRocket';
export { StrikeDrone } from '@/entities/StrikeDrone';
export { GameObjects } from './phaserStub.mjs';
export { EmpFlash } from '@/abilities/EmpFlashAbility/EmpFlash';

// Настоящий конструктор боя связывает клавиши, способности и обработчик импульса.
export function abilityCombat(game) {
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
  class Combat extends game.Combat {
    // Отладочные рамки требуют холста.
    afterConstruct() {}
  }
  const combat = new Combat(scene, {}, { getChildren: () => units }, game.shop.purchases, game.bonuses,
    { getChildren: () => shots }, {}, {
      descent: { play: () => sounds.push('descent') },
      empSpread: { play: () => sounds.push('spread') },
      laserShot: { play: () => sounds.push('wall') },
      ionCannon: { stopSweep() {}, startSweep() {}, playImpact() {} },
    });
  return { combat, scene, keys, sounds, holds, units, shots };
}

export function soldier(slot) {
  return {
    slot, x: 500, y: 300, hp: 1, paceRank: 1, active: true, reachedWall: false,
    displayWidth: 30, displayHeight: 40, originX: 0.5, originY: 1,
    coinReward: 1, scoreReward: 10,
    march() {},
    takes: () => true,
    hit(damage) {
      this.hp = Math.max(0, this.hp - damage);
      return this.hp === 0;
    },
    kill(blastAt) {
      this.reachedWall = true;
      this.blastAt = blastAt;
    },
    sever(angle) {
      this.angle = angle;
      this.kill();
    },
  };
}

export function prepareCombat(units, shop, progress = {}) {
  const [, , , game] = GameSceneFactory.scenes();
  const { waves } = game;
  game.bonuses = combatBonuses(Object.assign(game.campaign.progressSave.load(), progress));
  game.persistEnabled = true;
  game.registry = new Map();
  game.hud = { setScore() {}, setCoins() {} };
  game.shop = { capture: () => shop };
  game.player = {
    health: 100, isGameOver: false,
    damage(amount) {
      this.health -= amount;
      this.isGameOver = this.health <= 0;
    },
  };
  // Ранний выход проверяет запись урона от таймера или физики до update.
  game.difficulty = { isOpen: () => false };
  game.settingsOpen = true;
  game.time = { now: 0, delayedCall() {} };
  const infantry = { getChildren: () => units, add: unit => units.push(unit) };
  const enemyShots = { getChildren: () => [] };
  const onKill = (coins, score) => game.onEnemyKill(coins, score);
  // Клавиши дебага и события сцены в этих проверках не нужны.
  waves.onBound = () => {};
  waves.bind(game, infantry, enemyShots, {}, () => game.player.isGameOver,
    () => {}, () => game.requestSave(), () => {}, onKill);
  waves.wave = 1;
  waves.awaitingClear = false;
  waves.remainingToSpawn = waves.enemies.count(1) - units.length;
  waves.enemies.kindOf = () => 'assault';
  waves.enemies.restore = (_kind, ctx, hp, paceRank, slot) => ({
    ...soldier(slot), x: ctx.x, y: ctx.y, hp, paceRank,
  });
  game.combat = Object.assign(Object.create(game.Combat.prototype), {
    scene: game, infantry, enemyShots, callbacks: { onKill },
    effects: { infantryDeath: { play() {} } },
    abilities: { status: () => ({ remainingMs: 0 }) }, flameCooldownMs: 0,
    ionDamage: () => 1,
    captureMines: () => [],
    captureFlameWall: () => null,
  });
  return game;
}
