// Снимки боя без Phaser. Оставляем настоящие обработчики урона, волн и сохранений.
import { GameSceneFactory } from '../src/scenes/GameSceneFactory';
import { NuclearStrike } from '../src/entities/NuclearStrike';

export { GameSceneFactory };
export { BattleClock } from '../src/controllers/BattleClock';
export { GameObjects } from './phaserStub.mjs';
export { CombatSystem } from '../src/systems/CombatSystem';
export { Rocket } from '../src/entities/Rocket';
export { BuggyRocket } from '../src/entities/BuggyRocket';
export { StrikeDrone } from '../src/entities/StrikeDrone';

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

export function prepareCombat(units, shop) {
  const [, , , game] = GameSceneFactory.scenes();
  const { waves } = game;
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
  NuclearStrike.boom = () => {};
  game.combat = Object.assign(Object.create(game.Combat.prototype), {
    scene: game, infantry, enemyShots, callbacks: { onKill },
    effects: { infantryDeath: { play() {} } },
    artilleryCooldownMs: 0, minesCooldownMs: 0, nuclearCooldownMs: 0, ionCooldownMs: 0,
    wallCooldownMs: 0, bomberCooldownMs: 0, empCooldownMs: 0, flameCooldownMs: 0,
    ionDamage: () => 1,
    captureMines: () => [],
    captureFlameWall: () => null,
  });
  return game;
}
