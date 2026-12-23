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
    build: 'LOADOUT',
    infoTitle: 'STATS',
    bannerWave: (wave) => `WAVE ${wave}`,
    bannerNamed: (wave, title) => `WAVE ${wave}\n${title}`,
    boss: 'BOSS',
    bossNamed: (title) => `BOSS\n${title}`,
    stats: (damage) => `DMG  ${damage}`,
    info: {
      damage: 'Damage',
      blast: 'Blast radius',
      pierce: 'Pierce',
      reload: 'Reload',
      flight: 'Flight',
      aim: 'Traverse',
      aimSpeed: (value) => `${value}°/s`,
      knockback: 'Knockback',
      absorb: 'Absorb',
      hp: 'Health',
      fireMode: 'Fire',
      auto: 'auto',
      lmb: 'LMB',
      autoAim: 'Auto-aim',
      notBought: 'not bought',
      bought: 'bought',
      gunState: 'Machine gun',
      gunReady: 'installed',
      gunMissing: 'not installed',
      bullets: 'Bullets',
      coins: 'Coins per kill',
      points: 'Score per kill',
      autoShop: 'Auto-buy',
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
      easy: 'EASY',
      hard: 'HARD',
    },
    sandboxHint: (wave) => `All prices 1. Ends after wave ${wave}. Separate save.`,
    briefTitle: 'BASICS',
    brief:
      'The tank stands on the left. The mouse aims the turret, the left button fires.\n\n'
      + 'Enemies come in waves from the right. A wave ends when the field is empty.\n\n'
      + 'Between waves the shop opens. Kills give coins.\n\n'
      + 'The assault soldier walks to the base and hits it up close. On most difficulties the squad spreads out by height.\n\n'
      + 'The rifleman stops in the middle of the field and shoots.\n\n'
      + 'The pickup stops on the same line and fires the machine gun.\n\n'
      + 'The rocket soldier kneels farther out and launches rockets.\n\n'
      + 'The buggy stays at the right edge and launches rockets that steer toward the tank.\n\n'
      + 'The helicopter flies on the right, hovers, and takes turns with rockets and the machine gun.\n\n'
      + 'Every tenth wave is a boss.',
    diffs: {
      rookie: 'After a shot the rocket soldier stays in place.\n\nAssault infantry keep their lane.',
      normal:
        'After a shot the rocket soldier changes height and keeps away from other rocket soldiers.\n\n'
        + 'Every assault soldier steps aside after a nearby blast.\n\n'
        + 'He also walks around an incendiary patch.',
      veteran:
        'After a shot the rocket soldier changes height and steps back a little.\n\n'
        + 'Assault infantry keep a gap on the march.\n\n'
        + 'After a blast they step aside.',
      nightmare:
        'After a shot the rocket soldier changes height and steps back a little.\n\n'
        + 'After two shots he may move farther.\n\n'
        + 'Assault infantry keep a gap on the march.\n\n'
        + 'After a blast they step aside.',
      sandbox:
        'After a shot the rocket soldier changes height, the same as on Standard.\n\n'
        + 'Assault infantry spread out the same as on Standard.',
      easy:
        'After a shot the rocket soldier changes height, the same as on Standard.\n\n'
        + 'Assault infantry spread out the same as on Standard.',
      hard:
        'After a shot the rocket soldier changes height, the same as on Standard.\n\n'
        + 'Assault infantry spread out the same as on Standard.',
    },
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
    burn: (seconds) => `duration ${seconds} s`,
    burnStep: (now, next) => `duration ${now} → ${next} s`,
    patch: (value) => `patch ${value}% of blast radius`,
    patchStep: (now, next) => `patch ${now}% → ${next}%`,
    fireChance: (value) => `${value}% fire chance`,
    fireChanceStep: (now, next) => `fire ${now}% → ${next}%`,
    fireShare: (value) => `burn ${value}% of shell damage`,
    fireShareStep: (now, next) => `burn ${now}% → ${next}% of shell damage`,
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
    always: 'always',
    seconds: (value) => `${value} s`,
    share: (value) => `${value}%`,
    spreadDeg: (value) => `±${value}°`,
    times: (value) => `×${value}`,
    now: (text) => `Now: ${text}`,
    nowHe: (blast, direct) => `blast ${blast}, direct hit ${direct}`,
    nowArmor: (blast, pierce) => `blast ${blast}, pierce ${pierce}%`,
    nowIncendiary: (chance, seconds, patch, fire) => `fire ${chance}%, ${seconds} s, patch ${patch}, burn ${fire}`,
    nowDouble: (damage, fire) => `shell damage ${damage}, fire ${fire} s`,
    nowCrit: (chance, mul, fire) => `crit ${chance}% ×${mul}, fire ${fire} s`,
    nowCassette: (damage, fire) => `burst damage ${damage}, fire ${fire} s`,
    stat: {
      radius: 'Blast radius',
      directHit: 'Direct hit',
      pierce: 'Pierce chance',
      secondPierce: 'Second pierce',
      vehicleDamage: 'Vehicle damage',
      fireChance: 'Fire chance',
      burn: 'Duration',
      patch: 'Patch radius',
      fireShare: 'Burn',
      secondChance: 'Second shell chance',
      shellDamage: 'Each shell damage',
      spread: 'Second shell spread',
      reload: 'Reload',
      critChance: 'Crit chance',
      critMul: 'Multiplier',
      bossCrit: 'Boss crit',
      splitChance: 'Split chance',
      fragments: 'Fragments',
      burstDamage: 'Burst damage',
      fragmentDamage: 'Fragment damage',
      fragmentRadius: 'Fragment radius',
    },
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
    damage: (step) => `+${step} damage`,
    blastArea: (step) => `+${step} blast area`,
    blast: (step) => `+${step} blast`,
    reload: (sec) => `−${sec} s reload`,
    reloadMin: (min) => `−${min} min reload`,
    aim: (step) => `+${step}°/s traverse`,
    flight: (sec) => `−${sec} s flight`,
    knock: (step) => `+${step} knockback`,
    absorb: (step) => `+${step}% absorb`,
    hp: (step) => `+${step} health`,
    bullet: (step) => `+${step} bullet`,
    bulletDamage: (step) => `+${step} bullet damage`,
    beam: (step) => `+${step} beam`,
    rocket: (step) => `+${step} rocket`,
    shell: (step) => `+${step} shell`,
    mine: (step) => `+${step} mine`,
    sweep: (sec) => `−${sec} s sweep`,
    stun: (sec) => `+${sec} s stun`,
    napalmWidth: 'Fire width in cells',
    napalmDuration: (sec) => `+${sec} s ground fire`,
    napalmDamage: (step) => `+${step} damage per second`,
    duration: (sec) => `+${sec} s duration`,
    width: (pct) => `+${pct}% width`,
    coin: (step) => `+${step} coin`,
    point: (step) => `+${step} point`,
    buy: 'Buy',
    install: 'Install',
    afterInstall: 'after install',
    afterBuy: 'after purchase',
    max: 'maximum',
    maxShort: 'max',
  },

  auto: {
    fire: 'autofire',
    fireInfo: 'fires when an enemy is in view',
    aim: 'auto-aim',
    aimHeld: 'holds one target',
    aimOffer: 'the turret holds an enemy in view',
    shop: 'autobuy',
    shopHeld: (sec) => `next wave after ${sec} s`,
    shopOffer: 'the wave shop spends coins',
    use: 'auto-use',
    strike: (sec) => `strike after ${sec} s`,
    beam: (sec) => `beam after ${sec} s`,
    flyover: (sec) => `flyover after ${sec} s`,
    wall: 'blocks an incoming shot',
    nuclear: 'crowds or low base HP',
    emp: 'air raids, crowds or boss attacks',
    push: 'crowds or boss attacks',
    napalm: 'ground target in strip',
    mines: (sec) => `mines after ${sec} s`,
  },

  phrase: {
    ahead: 'in front of the tank',
    holds: 'holds infantry',
    alongAim: 'along the aim',
    downsRpg: 'downs RPGs',
    stream: (sec) => `stream / ${sec} s`,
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
    waves: 'Waves',
    debugWaves: 'Debug',
    gameWaves: 'Game',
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
  },
};
