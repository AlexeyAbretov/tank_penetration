// Русские тексты. Форма этого объекта — образец: другой язык обязан повторить ключи.
// Для способностей переводится только действие. Цифру HUD берёт из назначения клавиш.

import type { AbilityId } from '@/abilities/abilityIds';

export const ru = {
  name: 'Русский',

  boot: {
    label: 'Загрузка',
    progress: (pct: number): string => `Загрузка ${pct}%`,
  },

  menu: {
    title: 'TANK\nPENETRATION',
    newGame: 'НОВАЯ ИГРА',
    settings: 'НАСТРОЙКИ',
  },

  settings: {
    title: 'НАСТРОЙКИ',
    music: 'Громкость музыки',
    effects: 'Громкость эффектов',
    focus: 'Пауза при потере фокуса',
    language: 'Язык',
    on: 'ВКЛ',
    off: 'ВЫКЛ',
    done: 'ГОТОВО',
  },

  hud: {
    wave: (wave: number): string => `ВОЛНА  ${wave}`,
    pause: 'ПАУЗА',
    resume: 'Esc, чтобы продолжить',
    newGame: 'НОВАЯ ИГРА',
    mainMenu: 'ГЛАВНОЕ МЕНЮ',
    keys: 'КЛАВИШИ',
    build: 'СБОРКА',
    infoTitle: 'ХАРАКТЕРИСТИКИ',
    bannerWave: (wave: number): string => `ВОЛНА ${wave}`,
    bannerNamed: (wave: number, title: string): string => `ВОЛНА ${wave}\n${title}`,
    boss: 'БОСС',
    bossNamed: (title: string): string => `БОСС\n${title}`,
    stats: (damage: string): string => `УРОН  ${damage}`,
    info: {
      damage: 'Урон',
      blast: 'Радиус взрыва',
      pierce: 'Пробивание',
      reload: 'Перезарядка',
      flight: 'Полёт',
      aim: 'Поворот',
      aimSpeed: (value: number): string => `${value}°/с`,
      knockback: 'Отталкивание',
      absorb: 'Поглощение',
      hp: 'Здоровье',
      fireMode: 'Стрельба',
      auto: 'авто',
      lmb: 'ЛКМ',
      autoAim: 'Автонаведение',
      notBought: 'не куплено',
      bought: 'куплено',
      gunState: 'Пулемёт',
      gunReady: 'установлен',
      gunMissing: 'не установлен',
      bullets: 'Пули',
      coins: 'Монеты за убийство',
      points: 'Очки за убийство',
      autoShop: 'Автопокупка',
    },
  },

  keys: {
    aim: { key: 'мышь', action: 'прицел' },
    fire: { key: 'ЛКМ', action: 'огонь' },
    haste: { key: '+', action: 'темп' },
    pause: { key: 'Esc', action: 'пауза' },
    ability: {
      artillery: 'удар',
      mines: 'мины',
      nuclear: 'атом',
      ion: 'луч',
      wall: 'стена',
      bomber: 'бомбы',
      emp: 'ЭМИ',
      push: 'импульс',
      napalm: 'напалм',
    } satisfies Record<AbilityId, string>,
  },

  shop: {
    title: 'МАГАЗИН',
    nextWave: 'СЛЕДУЮЩАЯ ВОЛНА',
  },

  wave: {
    meatGrinder: 'МЯСОРУБКА',
    shopBrief: (title: string, parts: readonly string[]): string => `${title}: ${parts.join(', ')}`,
    heads: (kind: string, count: number): string => {
      const words: Record<string, readonly [string, string, string]> = {
        assault: ['штурмовик', 'штурмовика', 'штурмовиков'],
        gunner: ['стрелок', 'стрелка', 'стрелков'],
        truck: ['пикап', 'пикапа', 'пикапов'],
        rocket: ['ракетчик', 'ракетчика', 'ракетчиков'],
        buggy: ['багги', 'багги', 'багги'],
        heli: ['вертолёт', 'вертолёта', 'вертолётов'],
      };
      const forms = words[kind] ?? [kind, kind, kind];
      const n10 = count % 10;
      const n100 = count % 100;
      const form = n10 === 1 && n100 !== 11 ? forms[0]
        : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? forms[1]
          : forms[2];
      return `${count} ${form}`;
    },
  },

  demo: {
    over: 'ДЕМО ОКОНЧЕНО',
    complete: 'ДЕМО ПРОЙДЕНО',
    body:
      'Это демоверсия. Партия идёт до 50-й волны на ступени «Новичок».\n\n'
      + 'В полной игре есть выбор сложности, специализации выстрела, смена эскиза поля после боссов, отчёт партии, текущая статистика и волны после 50-й.',
  },

  defeat: {
    victory: 'ПОБЕДА',
    title: 'БАЗА РАЗБИТА',
    newGame: 'НОВАЯ ИГРА',
    fight: 'В БОЙ',
    toShop: 'К МАГАЗИНУ',
    statsTitle: 'СТАТИСТИКА',
    close: 'ЗАКРЫТЬ',
    report: {
      difficulty: (name: string): string => `Сложность: ${name}`,
      wave: (wave: number): string => `Волна ${wave}`,
      time: (value: string): string => `Время боя ${value}`,
      score: (value: string): string => `Очки партии ${value}`,
      recordWave: (wave: number): string => `Рекорд волны ${wave}`,
      bestScore: (value: string): string => `Лучшие очки ${value}`,
      lastHit: (source: string, amount: string): string => `Последний удар: ${source}, ${amount}`,
      summary: 'Итог',
      cleared: (count: number): string => `Зачищено волн ${count}`,
      kills: (count: number): string => `Убито ${count}`,
      coins: (value: string): string => `Монеты ${value}`,
      hp: (value: string): string => `Здоровье базы ${value}`,
      build: 'Сборка',
      killsByKind: 'Убито по видам',
      damage: 'Урон по врагам',
      damageTotal: (value: string): string => `Всего ${value}`,
      damageRow: (name: string, value: string, share: string): string => `${name}: ${value} (${share})`,
      share: (pct: number): string => `${pct}%`,
      tankShots: 'Стрельба танка',
      shots: (count: number): string => `Выстрелы ${count}`,
      hits: (count: number): string => `Прямые попадания ${count}`,
      misses: (count: number): string => `Промахи ${count}`,
      crits: (count: number): string => `Криты ${count}`,
      pierces: (count: number): string => `Пробития ${count}`,
      seconds: (count: number): string => `Вторые снаряды ${count}`,
      splits: (count: number): string => `Распады кассеты ${count}`,
      machineGun: 'Пулемёт',
      mgShots: (count: number): string => `Пули ${count}`,
      mgHits: (count: number): string => `Попадания ${count}`,
      base: 'Урон по базе',
      baseTotal: (value: string): string => `Всего ${value}`,
      baseRow: (name: string, damage: string, hits: number): string => `${name}: ${damage}, ударов ${hits}`,
      absorbed: (value: string): string => `Поглощено ${value}`,
      ricocheted: (count: number): string => `Отведено рикошетом ${count}`,
      wallBlocked: (count: number): string => `Погашено стеной ${count}`,
      air: 'Сбито в воздухе',
      airRockets: (count: number): string => `Ракеты ${count}`,
      airDrones: (count: number): string => `Ударные дроны ${count}`,
      abilities: 'Способности',
      abilityLaunch: (name: string, count: number): string => `${name}: пуски ${count}`,
      abilityDamage: (damage: string, kills: number): string => `урон ${damage}, убийств ${kills}`,
      empExtra: (stunned: number, rockets: number, drones: number): string =>
        `оглушено ${stunned}, ракет ${rockets}, дронов ${drones}`,
      pushExtra: (count: number): string => `отброшено ${count}`,
      wallExtra: (count: number): string => `погашено ${count}`,
      laser: (bursts: number, rockets: number, drones: number): string =>
        `Лазер: очереди ${bursts}, ракет ${rockets}, дронов ${drones}`,
      previous: 'Прошлая партия',
      current: 'Эта партия',
      compare: (wave: number, time: string, kills: number, score: string): string =>
        `волна ${wave}, ${time}, убито ${kills}, очки ${score}`,
      kinds: {
        assault: 'штурмовик',
        gunner: 'стрелок',
        truck: 'пикап',
        rocket: 'ракетчик',
        buggy: 'багги',
        heli: 'вертолёт',
        super: 'суперсолдат',
        tank: 'тяжёлый танк',
        carrier: 'дрономатка',
        btr: 'БТР',
      },
      sources: {
        tank: 'танк',
        incendiary: 'огонь снаряда',
        mg: 'пулемёт',
        flame: 'огнемёт',
        salvo: 'РСЗО',
        wire: 'проволока',
        ricochet: 'рикошет',
        artillery: 'артиллерия',
        ion: 'ионная пушка',
        mines: 'мины',
        nuclear: 'атомный взрыв',
        bomber: 'бомбардировщик',
        napalm: 'напалм',
      },
      baseKinds: {
        assault: 'штурмовик',
        bullet: 'пули',
        rocket: 'ракеты',
        heavy: 'снаряд тяжёлого танка',
        drone: 'ударный дрон',
      },
      abilityNames: {
        artillery: 'Артиллерия',
        mines: 'Мины',
        nuclear: 'Атомный взрыв',
        ion: 'Ионная пушка',
        wall: 'Стена',
        bomber: 'Бомбардировщик',
        emp: 'ЭМИ',
        push: 'Импульс',
        napalm: 'Напалм',
      },
    },
  },

  difficulty: {
    title: 'СЛОЖНОСТЬ',
    stats: (hp: number, damage: number, price: string, reward: number) =>
      `Здоровье врагов ${hp}% · Урон ${damage}% · Цены ${price} · Награды ${reward}%`,
    options: {
      rookie: 'НОВИЧОК',
      normal: 'СТАНДАРТ',
      veteran: 'ВЕТЕРАН',
      nightmare: 'КОШМАР',
      sandbox: 'ПЕСОЧНИЦА',
      easy: 'ЛЁГКАЯ',
      hard: 'СЛОЖНАЯ',
    },
    sandboxHint: (wave: number): string => `Всё по 1. До ${wave}-й волны.`,
    resume: 'Продолжить',
    briefTitle: 'МЕХАНИКА',
    brief:
      'Танк стоит слева. Мышь наводит башню, левая кнопка стреляет.\n\n'
      + 'Враги идут волнами справа. Волна кончается, когда на поле никого не осталось.\n\n'
      + 'Между волнами открывается магазин. Монеты дают за убитых.\n\n'
      + 'Штурмовик идёт к базе и бьёт в упор. На большинстве сложностей строй расходится по высоте.\n\n'
      + 'Стрелок встаёт на середине поля и стреляет.\n\n'
      + 'Пикап встаёт там же и бьёт из пулемёта.\n\n'
      + 'Ракетчик садится дальше и пускает ракеты.\n\n'
      + 'Багги стоит у правого края и пускает ракеты, которые сами летят к танку.\n\n'
      + 'Вертолёт летает справа, зависает и по очереди бьёт ракетами и пулемётом.\n\n'
      + 'Каждая десятая волна — босс.',
    diffs: {
      rookie: 'Ракетчик после пуска остаётся на месте.\n\nШтурмовик идёт по своей линии.',
      normal:
        'Ракетчик после пуска меняет высоту и держится подальше от других ракетчиков.\n\n'
        + 'Каждый штурмовик после близкого разрыва делает шаг в сторону.\n\n'
        + 'Он же обходит пятно зажигательного.',
      veteran:
        'Ракетчик после пуска меняет высоту и чуть отходит назад.\n\n'
        + 'Штурмовики держат зазор на марше.\n\n'
        + 'После разрыва они отходят в сторону.',
      nightmare:
        'Ракетчик после пуска меняет высоту и чуть отходит назад.\n\n'
        + 'После двух пусков может уйти дальше.\n\n'
        + 'Штурмовики держат зазор на марше.\n\n'
        + 'После разрыва они отходят в сторону.',
      sandbox:
        'Ракетчик после пуска меняет высоту, как на стандарте.\n\n'
        + 'Штурмовики расходятся, как на стандарте.',
      easy:
        'Ракетчик после пуска меняет высоту, как на стандарте.\n\n'
        + 'Штурмовики расходятся, как на стандарте.',
      hard:
        'Ракетчик после пуска меняет высоту, как на стандарте.\n\n'
        + 'Штурмовики расходятся, как на стандарте.',
    },
  },

  specialization: {
    title: 'СПЕЦИАЛИЗАЦИЯ',
    upgradeTitle: 'ПРОКАЧКА',
    decline: 'ОТКАЗАТЬСЯ',
    names: {
      he: 'ФУГАС',
      armorPiercing: 'БРОНЕБОЙНЫЙ',
      incendiary: 'ЗАЖИГАТЕЛЬНЫЙ',
      doubleShot: 'ДВОЙНОЙ ВЫСТРЕЛ',
      crit: 'КРИТИЧЕСКИЙ УДАР',
      cassette: 'КАССЕТНЫЙ СНАРЯД',
    },
    rank: (rank: number): string => `ранг ${rank}`,
    rankStep: (rank: number, next: number): string => `ранг ${rank} → ${next}`,
    radius: (value: string): string => `радиус ${value}`,
    radiusStep: (now: string, next: string): string => `радиус ${now} → ${next}`,
    directHit: (value: string): string => `прямое попадание ${value} урона`,
    directHitStep: (now: string, next: string): string => `прямое попадание ${now} → ${next}`,
    alwaysPierce: 'первая цель всегда пробивается',
    secondPierce: (value: number): string => `${value}% шанс пробить вторую`,
    secondPierceStep: (now: number, next: number): string => `вторая прошивка ${now}% → ${next}%`,
    vehicleDamage: (value: number): string => `+${value}% урона по технике`,
    burn: (seconds: string): string => `длительность ${seconds} с`,
    burnStep: (now: string, next: string): string => `длительность ${now} → ${next} с`,
    patch: (value: number): string => `пятно ${value}% радиуса`,
    patchStep: (now: number, next: number): string => `пятно ${now}% → ${next}%`,
    fireChance: (value: number): string => `${value}% шанс огня`,
    fireChanceStep: (now: number, next: number): string => `огонь ${now}% → ${next}%`,
    fireShare: (value: number): string => `горение ${value}% урона снаряда`,
    fireShareStep: (now: number, next: number): string => `горение ${now}% → ${next}% урона`,
    secondChance: (value: number): string => `${value}% шанс второго снаряда`,
    secondChanceStep: (now: number, next: number): string => `второй снаряд ${now}% → ${next}%`,
    shellDamage: (value: string): string => `урон снаряда ${value}`,
    shellDamageStep: (now: string, next: string): string => `урон снаряда ${now} → ${next}`,
    spread: (value: number): string => `отклонение ±${value}°`,
    spreadStep: (now: number, next: number): string => `отклонение ±${now}° → ±${next}°`,
    critChance: (value: number): string => `${value}% шанс крита`,
    critChanceStep: (now: number, next: number): string => `крит ${now}% → ${next}%`,
    critMul: (value: string): string => `урон ×${value}`,
    critMulStep: (now: string, next: string): string => `урон ×${now} → ×${next}`,
    bossCrit: (value: string): string => `крит по боссу ×${value}`,
    splitChance: (value: number): string => `${value}% шанс распада`,
    splitChanceStep: (now: number, next: number): string => `распад ${now}% → ${next}%`,
    fragments: (count: number): string => {
      const word = count % 10 >= 2 && count % 10 <= 4 ? 'осколка' : 'осколков';
      return `${count} ${word}`;
    },
    fragmentsStep: (now: number, next: number): string => `осколки ${now} → ${next}`,
    burstDamage: (value: string): string => `урон разрыва ${value}`,
    burstDamageStep: (now: string, next: string): string => `урон разрыва ${now} → ${next}`,
    fragmentDamage: (value: number): string => `осколок ${value}% урона`,
    fragmentDamageStep: (now: number, next: number): string => `осколок ${now}% → ${next}%`,
    fragmentRadius: (value: number): string => `радиус осколка ${value}`,
    fragmentRadiusStep: (now: number, next: number): string => `радиус осколка ${now} → ${next}`,
    reload: (value: string): string => `перезарядка ${value}`,
    reloadStep: (now: string, next: string): string => `перезарядка ${now} → ${next}`,
    pctPlus: (value: number): string => `+${value}%`,
    pctMinus: (value: number): string => `−${value}%`,
    always: 'всегда',
    seconds: (value: string): string => `${value} с`,
    share: (value: number): string => `${value}%`,
    spreadDeg: (value: number): string => `±${value}°`,
    times: (value: string): string => `×${value}`,
    now: (text: string): string => `Сейчас: ${text}`,
    nowHe: (blast: number, direct: string): string => `взрыв ${blast}, прямой урон ${direct}`,
    nowArmor: (blast: number, pierce: number): string => `взрыв ${blast}, пробивание ${pierce}%`,
    nowIncendiary: (chance: number, seconds: string, patch: number, fire: string): string =>
      `огонь ${chance}%, ${seconds} с, пятно ${patch}, горение ${fire}`,
    nowDouble: (damage: string, fire: string): string => `урон снаряда ${damage}, огонь ${fire} с`,
    nowCrit: (chance: number, mul: string, fire: string): string =>
      `крит ${chance}% ×${mul}, огонь ${fire} с`,
    nowCassette: (damage: string, fire: string): string => `урон разрыва ${damage}, огонь ${fire} с`,
    stat: {
      radius: 'Радиус взрыва',
      directHit: 'Прямое попадание',
      pierce: 'Шанс пробития',
      secondPierce: 'Вторая прошивка',
      vehicleDamage: 'Урон по технике',
      fireChance: 'Шанс огня',
      burn: 'Длительность',
      patch: 'Радиус пятна',
      fireShare: 'Горение',
      secondChance: 'Шанс второго снаряда',
      shellDamage: 'Урон каждого снаряда',
      spread: 'Отклонение второго',
      reload: 'Перезарядка',
      critChance: 'Шанс крита',
      critMul: 'Множитель',
      bossCrit: 'Крит по боссу',
      splitChance: 'Шанс распада',
      fragments: 'Осколков',
      burstDamage: 'Урон разрыва',
      fragmentDamage: 'Урон осколка',
      fragmentRadius: 'Радиус осколка',
    },
  },

  tabs: {
    tank: 'Танк',
    gun: 'Пулемёт',
    wire: 'Колючая проволока',
    flame: 'Огнемёт',
    laser: 'Лазерная установка',
    salvo: 'РСЗО',
    artillery: 'Артиллерия',
    ion: 'Ионная пушка',
    mines: 'Мина',
    nuclear: 'Атомный взрыв',
    wall: 'Энергетическая стена',
    bomber: 'Бомбардировщик',
    emp: 'ЭМИ',
    push: 'Импульс отталкивания',
    napalm: 'Напалм',
    resources: 'Ресурсы',
  },

  card: {
    damage: (step: number): string => `+${step} урон`,
    blastArea: (step: number): string => `+${step} область взрыва`,
    blast: (step: number): string => `+${step} взрыв`,
    reload: (sec: string): string => `−${sec} с перезарядки`,
    reloadMin: (min: string): string => `−${min} мин перезарядки`,
    aim: (step: number): string => `+${step}°/с поворот`,
    flight: (sec: string): string => `−${sec} с полёта`,
    knock: (step: number): string => `+${step} отталкивание`,
    absorb: (step: number): string => `+${step}% поглощение урона`,
    hp: (step: number): string => `+${step} здоровья`,
    bullet: (step: number): string => `+${step} пуля`,
    bulletDamage: (step: number): string => `+${step} урон пули`,
    beam: (step: number): string => `+${step} луч`,
    rocket: (step: number): string => `+${step} ракета`,
    shell: (step: number): string => `+${step} снаряд`,
    mine: (step: number): string => `+${step} мина`,
    sweep: (sec: string): string => `−${sec} с хода`,
    stun: (sec: string): string => `+${sec} с оглушения`,
    napalmWidth: 'Ширина огня в клетках',
    napalmDuration: (sec: string): string => `+${sec} с горения земли`,
    napalmDamage: (step: number): string => `+${step} урон в секунду`,
    duration: (sec: string): string => `+${sec} с длительности`,
    width: (pct: number): string => `+${pct}% ширины`,
    coin: (step: number): string => `+${step} монета`,
    point: (step: number): string => `+${step} очко`,
    buy: 'Покупка',
    install: 'Установка',
    afterInstall: 'после установки',
    afterBuy: 'после покупки',
    max: 'максимум',
    maxShort: 'макс.',
  },

  auto: {
    fire: 'автострельба',
    fireInfo: 'стреляет, когда враг в кадре',
    aim: 'автонаведение',
    aimHeld: 'держит одну цель',
    aimOffer: 'башня держит врага в кадре',
    shop: 'автопокупка',
    shopHeld: (sec: string): string => `через ${sec} с на следующую волну`,
    shopOffer: 'магазин волны тратит монеты',
    use: 'автоприменение',
    strike: (sec: string): string => `удар сам через ${sec} с`,
    beam: (sec: string): string => `луч сам через ${sec} с`,
    flyover: (sec: string): string => `пролёт сам через ${sec} с`,
    wall: 'гасит входящий выстрел',
    nuclear: 'при натиске или угрозе базе',
    emp: 'при налёте, натиске или атаке босса',
    push: 'при натиске или атаке босса',
    napalm: 'когда враг в полосе огня',
    mines: (sec: string): string => `мины сами через ${sec} с`,
  },

  phrase: {
    ahead: 'перед танком',
    holds: 'держит пехоту',
    alongAim: 'вдоль прицела',
    downsRpg: 'сбивает РПГ',
    stream: (sec: string): string => `струя / ${sec} с`,
    quarter: 'четверть поля',
    salvoField: 'залп по полю',
    queue: (sec: string): string => `очередь / ${sec} с`,
    rocketEvery: (cooldown: string): string => `ракета / ${cooldown}`,
    salvoEvery: (label: string, sec: number): string => `${label} / ${sec} с`,
    flameBoth: (level: number, now: number, next: number): string => `ур. ${level} · струя и пятно ${now}→${next}`,
    reload: (cooldown: string): string => `откат ${cooldown}`,
    volley: (count: number, damage: number, cooldown: string): string => `${count}×${damage} · откат ${cooldown}`,
    stun: (stun: string): string => `оглушение ${stun}`,
    stunReload: (stun: string, cooldown: string): string => `оглушение ${stun} · откат ${cooldown}`,
    pushReload: (cooldown: string): string => `выталкивает врагов за край · откат ${cooldown}`,
    napalm: (time: string, cooldown: string): string => `огонь по центру ${time} · откат ${cooldown}`,
    damageReload: (damage: number, cooldown: string): string => `${damage} · откат ${cooldown}`,
    screen: (cooldown: string): string => `весь экран · ${cooldown}`,
    allDamage: (hold: string, cooldown: string): string => `весь урон · ${hold} · ${cooldown}`,
  },

  line: {
    now: (level: number, value: string | number): string => `ур. ${level} · ${value}`,
    step: (level: number, now: string | number, next: string | number): string => `ур. ${level} · ${now}→${next}`,
    plus: (level: number, now: number, next: number): string => `ур. ${level} · +${now}→+${next}`,
    pct: (level: number, value: number): string => `ур. ${level} · ${value}%`,
    pctStep: (level: number, now: number, next: number): string => `ур. ${level} · ${now}%→${next}%`,
    times: (level: number, value: string): string => `ур. ${level} · ×${value}`,
    timesStep: (level: number, now: string, next: string): string => `ур. ${level} · ×${now}→×${next}`,
  },

  time: {
    seconds: (value: string): string => `${value} с`,
  },

  // 3 и 4 — «ракеты», с пяти — «ракет». Единица тоже «ракет»: так карточка писала и раньше.
  rockets: (count: number): string => {
    const word = count % 10 >= 2 && count % 10 <= 4 ? 'ракеты' : 'ракет';
    return `${count} ${word}`;
  },

  boss: {
    super: 'СУПЕРСОЛДАТ',
    heavy: 'ТЯЖЁЛЫЙ ТАНК',
    carrier: 'ДРОНОМАТКА',
    btr: 'БТР',
    all: 'ВСЕ БОССЫ',
    join: (names: readonly string[]): string => {
      if (names.length === 0) {
        return '';
      }
      const last = names[names.length - 1] ?? '';
      if (names.length === 1) {
        return last;
      }
      return `${names.slice(0, -1).join(', ')} И ${last}`;
    },
  },

  debug: {
    mark: 'DEBUG',
    quiet: 'DEBUG  ПАУЗА',
    waves: 'Волны',
    debugWaves: 'Дебаг',
    gameWaves: 'Игра',
    waveCount: 'Обычных в волне',
    tankHp: 'Здоровье танка',
    hitbox: 'Хитбокс',
    ruler: 'Линейка',
    pierce: 'Пробитие',
    gear: 'Техника',
    wire: 'Колючка',
    icons: 'Иконки',
    pierces: 'пробивает',
    misses: 'не пробивает',
    space: { key: 'пробел', action: 'пауза без экрана' },
    doubleTap: { key: 'двойное нажатие', action: 'сброс отката' },
    addUnit: { key: 'A', action: 'ещё юнит' },
    fieldCycle: { key: 'B / Shift+B', action: 'эскиз вперёд / назад' },
    fieldAuto: { key: 'C', action: 'эскиз по боссам' },
    field: (wave: number, pinned: boolean) => `  Поле ${wave === 100 ? '100+' : wave}${pinned ? ' •' : ' авто'}`,
    restart: { key: 'R', action: 'перезапуск волны' },
    skip: { key: 'N', action: 'пропуск волны' },
    lose: { key: 'F', action: 'проигрыш' },
    resetSpecializations: { key: 'U', action: 'сброс специализаций' },
    openSpecializationChoice: { key: 'O', action: 'выбор специализации' },
  },
};

type Widen<T> = T extends (...args: infer A) => infer R
  ? (...args: A) => Widen<R>
  : T extends string
    ? string
    : T extends object
      ? { [K in keyof T]: Widen<T[K]> }
      : T;

export type Locale = Widen<typeof ru>;

export type KeyLine = Locale['keys']['aim'];
