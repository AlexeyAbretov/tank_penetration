// Английские тексты. Ключи те же, что в ru.ts: новый язык копирует эту форму.

import type { Locale } from './ru';

export const en: Locale = {
  name: 'English',

  boot: {
    label: 'Loading',
    progress: (pct) => `Loading ${pct}%`,
  },

  menu: {
    title: 'TANK\nPENETRATION',
    resumeSandbox: 'RESUME SANDBOX',
    continue: 'CONTINUE',
    newGame: 'NEW GAME',
    settings: 'SETTINGS',
  },

  settings: {
    title: 'SETTINGS',
    music: 'Music volume',
    effects: 'Effects volume',
    focus: 'Pause on lost focus',
    language: 'Language',
    on: 'ON',
    off: 'OFF',
    done: 'DONE',
  },

  hud: {
    wave: (wave) => `WAVE  ${wave}`,
    pause: 'PAUSE',
    resume: 'Esc to continue',
    newGame: 'NEW GAME',
    mainMenu: 'MAIN MENU',
    keys: 'KEYS',
    bannerWave: (wave) => `WAVE ${wave}`,
    bannerNamed: (wave, title) => `WAVE ${wave}\n${title}`,
    boss: 'BOSS',
    bossNamed: (title) => `BOSS\n${title}`,
    stats: (row) => {
      const mode = row.auto ? 'AUTO' : 'LMB';
      const coins = row.coins > 0 ? `   COINS +${row.coins}` : '';
      const points = row.points > 0 ? `   SCORE +${row.points}` : '';
      return `DMG  ${row.damage}   BLAST  ${row.blast}   PIERCE  ${row.pierce}%   FIRE  ${row.fire} s   FLIGHT  ${row.flight} s${coins}${points}   ${mode}`;
    },
  },

  keys: {
    aim: { key: 'mouse', action: 'aim' },
    fire: { key: 'LMB', action: 'fire' },
    haste: { key: '+', action: 'haste' },
    pause: { key: 'Esc', action: 'pause' },
    ability: {
      artillery: 'strike',
      mines: 'mines',
      nuclear: 'nuke',
      ion: 'beam',
      wall: 'wall',
      bomber: 'bombs',
      emp: 'EMP',
      push: 'repulse',
      napalm: 'napalm',
    },
  },

  shop: {
    title: 'SHOP',
    nextWave: 'NEXT WAVE',
  },

  wave: {
    meatGrinder: 'MEAT GRINDER',
    shopBrief: (title, parts) => `${title}: ${parts.join(', ')}`,
    heads: (kind, count) => {
      const words: Record<string, readonly [string, string]> = {
        assault: ['assault', 'assaults'],
        gunner: ['gunner', 'gunners'],
        truck: ['pickup', 'pickups'],
        rocket: ['rocketman', 'rocketmen'],
        buggy: ['buggy', 'buggies'],
        heli: ['helicopter', 'helicopters'],
      };
      const forms = words[kind] ?? [kind, kind];
      return `${count} ${count === 1 ? forms[0] : forms[1]}`;
    },
  },

  defeat: {
    victory: 'VICTORY',
    title: 'BASE DESTROYED',
    newGame: 'NEW GAME',
    fight: 'TO BATTLE',
  },

  difficulty: {
    title: 'DIFFICULTY',
    stats: (hp: number, damage: number, price: string, reward: number) =>
      `Enemy HP ${hp}% · Damage ${damage}% · Prices ${price} · Rewards ${reward}%`,
    options: {
      rookie: 'ROOKIE',
      normal: 'STANDARD',
      veteran: 'VETERAN',
      nightmare: 'NIGHTMARE',
      sandbox: 'SANDBOX',
    },
    sandboxHint: 'All prices 1. Ends after wave 50. Separate save.',
  },

  specialization: {
    title: 'SPECIALIZATION',
    upgradeTitle: 'UPGRADE',
    decline: 'DECLINE',
    names: {
      he: 'HIGH EXPLOSIVE',
      armorPiercing: 'ARMOR PIERCING',
      incendiary: 'INCENDIARY',
      doubleShot: 'DOUBLE SHOT',
      crit: 'CRITICAL HIT',
      cassette: 'CLUSTER SHELL',
    },
    rank: (rank) => `rank ${rank}`,
    rankStep: (rank, next) => `rank ${rank} → ${next}`,
    radius: (value) => `radius ${value}`,
    radiusStep: (now, next) => `radius ${now} → ${next}`,
    directHit: (value) => `direct hit ${value} damage`,
    directHitStep: (now, next) => `direct hit ${now} → ${next}`,
    alwaysPierce: 'first target always pierced',
    secondPierce: (value) => `${value}% chance to pierce a second`,
    secondPierceStep: (now, next) => `second pierce ${now}% → ${next}%`,
    vehicleDamage: (value) => `+${value}% damage to vehicles`,
    burn: (seconds) => `fire ${seconds} s`,
    burnStep: (now, next) => `fire ${now} → ${next} s`,
    patch: (value) => `patch ${value}% of blast radius`,
    patchStep: (now, next) => `patch ${now}% → ${next}%`,
    fireShare: (value) => `fire ${value}% of shell damage`,
    secondChance: (value) => `${value}% chance of a second shell`,
    secondChanceStep: (now, next) => `second shell ${now}% → ${next}%`,
    shellDamage: (value) => `shell damage ${value}`,
    shellDamageStep: (now, next) => `shell damage ${now} → ${next}`,
    spread: (value) => `spread ±${value}°`,
    spreadStep: (now, next) => `spread ±${now}° → ±${next}°`,
    critChance: (value) => `${value}% crit chance`,
    critChanceStep: (now, next) => `crit ${now}% → ${next}%`,
    critMul: (value) => `damage ×${value}`,
    critMulStep: (now, next) => `damage ×${now} → ×${next}`,
    bossCrit: (value) => `boss crit ×${value}`,
    splitChance: (value) => `${value}% split chance`,
    splitChanceStep: (now, next) => `split ${now}% → ${next}%`,
    fragments: (count) => `${count} ${count === 1 ? 'fragment' : 'fragments'}`,
    fragmentsStep: (now, next) => `fragments ${now} → ${next}`,
    burstDamage: (value) => `burst damage ${value}`,
    burstDamageStep: (now, next) => `burst damage ${now} → ${next}`,
    fragmentDamage: (value) => `fragment ${value}% damage`,
    fragmentDamageStep: (now, next) => `fragment ${now}% → ${next}%`,
    fragmentRadius: (value) => `fragment radius ${value}`,
    fragmentRadiusStep: (now, next) => `fragment radius ${now} → ${next}`,
    reload: (value) => `reload ${value}`,
    reloadStep: (now, next) => `reload ${now} → ${next}`,
    pctPlus: (value) => `+${value}%`,
    pctMinus: (value) => `−${value}%`,
  },

  tabs: {
    tank: 'Tank',
    gun: 'Machine gun',
    wire: 'Barbed wire',
    flame: 'Flamethrower',
    laser: 'Laser',
    salvo: 'MLRS',
    artillery: 'Artillery',
    ion: 'Ion cannon',
    mines: 'Mine',
    nuclear: 'Nuclear blast',
    wall: 'Energy wall',
    bomber: 'Bomber',
    emp: 'EMP',
    push: 'Repulse',
    napalm: 'Napalm',
    resources: 'Resources',
  },

  card: {
    damage: '+1 damage',
    blastArea: '+2 blast area',
    blast: '+2 blast',
    reload002: '−0.02 s reload',
    reload001: '−0.01 s reload',
    reload1: '−1 s reload',
    reload01: '−0.10 s reload',
    reloadMin: '−0.1 min reload',
    flight01: '−0.10 s flight',
    knock3: '+3 knockback',
    knock1: '+1 knockback',
    pierce1: '+1% pierce',
    absorb: '+1% absorb',
    hp: '+10 health',
    bullet: '+1 bullet',
    bulletDamage: '+1 bullet damage',
    beam: '+1 beam',
    rocket: '+1 rocket',
    shell: '+1 shell',
    mine: '+1 mine',
    sweep01: '−0.10 s sweep',
    sweep02: '−0.20 s sweep',
    stun: '+0.10 s stun',
    napalmWidth: 'Fire width in cells',
    napalmDuration: '+0.5 s ground fire',
    napalmDamage: '+1 damage per second',
    duration: '+0.10 s duration',
    width: '+10% width',
    coin: '+1 coin',
    point: '+1 point',
    buy: 'Buy',
    install: 'Install',
    afterInstall: 'after install',
    afterBuy: 'after purchase',
    max: 'maximum',
    maxShort: 'max',
  },

  auto: {
    fire: 'autofire',
    fireInfo: 'the tank fires on its own',
    aim: 'auto-aim',
    aimHeld: 'holds one target',
    aimOffer: 'the turret holds an enemy',
    shop: 'autobuy',
    shopHeld: 'next wave after 1 s',
    shopOffer: 'the wave shop spends coins',
    use: 'auto-use',
    strike: 'strike after 1 s',
    beam: 'beam after 1 s',
    flyover: 'flyover after 1 s',
    wall: 'blocks an incoming shot',
    nuclear: 'crowds or low base HP',
    emp: 'air raids, crowds or boss attacks',
    push: 'crowds or boss attacks',
    napalm: 'ground target in strip',
    mines: 'mines after 1 s',
  },

  phrase: {
    ahead: 'in front of the tank',
    holds: 'holds infantry',
    alongAim: 'along the aim',
    downsRpg: 'downs RPGs',
    stream: 'stream / 10 s',
    quarter: 'quarter of the field',
    salvoField: 'salvo across the field',
    queue: (sec) => `burst / ${sec} s`,
    rocketEvery: (cooldown) => `rocket / ${cooldown}`,
    salvoEvery: (label, sec) => `${label} / ${sec} s`,
    flameBoth: (level, now, next) => `lv. ${level} · stream and pool ${now}→${next}`,
    reload: (cooldown) => `reload ${cooldown}`,
    volley: (count, damage, cooldown) => `${count}×${damage} · reload ${cooldown}`,
    stun: (stun) => `stun ${stun}`,
    stunReload: (stun, cooldown) => `stun ${stun} · reload ${cooldown}`,
    pushReload: (cooldown) => `pushes enemies off-screen · reload ${cooldown}`,
    napalm: (time, cooldown) => `center fire ${time} · reload ${cooldown}`,
    damageReload: (damage, cooldown) => `${damage} · reload ${cooldown}`,
    screen: (cooldown) => `full screen · ${cooldown}`,
    allDamage: (hold, cooldown) => `all damage · ${hold} · ${cooldown}`,
  },

  line: {
    now: (level, value) => `lv. ${level} · ${value}`,
    step: (level, now, next) => `lv. ${level} · ${now}→${next}`,
    plus: (level, now, next) => `lv. ${level} · +${now}→+${next}`,
    pct: (level, value) => `lv. ${level} · ${value}%`,
    pctStep: (level, now, next) => `lv. ${level} · ${now}%→${next}%`,
    times: (level, value) => `lv. ${level} · ×${value}`,
    timesStep: (level, now, next) => `lv. ${level} · ×${now}→×${next}`,
  },

  time: {
    seconds: (value) => `${value} s`,
  },

  rockets: (count) => (count === 1 ? `${count} rocket` : `${count} rockets`),

  boss: {
    super: 'SUPERSOLDIER',
    heavy: 'HEAVY TANK',
    carrier: 'DRONE CARRIER',
    btr: 'APC',
    all: 'ALL BOSSES',
    join: (names) => {
      if (names.length === 0) {
        return '';
      }
      const last = names[names.length - 1] ?? '';
      if (names.length === 1) {
        return last;
      }
      return `${names.slice(0, -1).join(', ')} AND ${last}`;
    },
  },

  debug: {
    mark: 'DEBUG',
    quiet: 'DEBUG  PAUSE',
    waveCount: 'Regulars in a wave',
    tankHp: 'Tank health',
    hitbox: 'Hitbox',
    ruler: 'Ruler',
    pierce: 'Pierce',
    gear: 'Gear',
    wire: 'Wire',
    icons: 'Icons',
    pierces: 'pierces',
    misses: 'does not pierce',
    space: { key: 'space', action: 'quiet pause' },
    doubleTap: { key: 'double tap', action: 'reset cooldown' },
    addUnit: { key: 'A', action: 'one more unit' },
    fieldCycle: { key: 'B / Shift+B', action: 'next / previous field' },
    fieldAuto: { key: 'C', action: 'field by boss waves' },
    field: (wave: number, pinned: boolean) => `  Field ${wave === 100 ? '100+' : wave}${pinned ? ' •' : ' auto'}`,
    restart: { key: 'R', action: 'restart wave' },
    skip: { key: 'N', action: 'skip wave' },
    lose: { key: 'F', action: 'lose' },
    resetSpecializations: { key: 'U', action: 'reset specializations' },
    openSpecializationChoice: { key: 'O', action: 'specialization choice' },
    raiseSpecializations: { key: 'L', action: 'specialization rank +1' },
    guaranteedCrit: { key: 'J', action: 'guaranteed crit' },
  },
};
