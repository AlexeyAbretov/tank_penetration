// Волны врагов: объявление, спавн и переход в магазин после зачистки.
// Объект создаётся при старте игры и передаётся в конструктор сцены. Каждый кадр сцена зовёт tick().
// Сам менеджер врагов не двигает: он только ставит их на поле и следит, жив ли ещё кто-то.

import Phaser from 'phaser';
import type { SavedRun } from '@/saves/CombatSave';
import type { EnemySave, WavePhase } from '@/types/EnemySave';
import type { EnemyWaves } from '@/types/EnemyWaves';
import type { TroopKind } from '@/types/SpawnContext';
import type { WaveUnit } from '@/types/WaveUnit';
import type { WorldPoint } from '@/types/WorldPoint';

export class WaveManager<Waves extends EnemyWaves = EnemyWaves> {
  // Номер текущей волны. 0 — бой ещё не начался, сохранять такую партию нечего.
  wave = 0;

  // Магазин открыт после зачистки: следующая волна ещё не объявлена.
  nextShopBrief(): string | null {
    return this.enemyWaves.shopBrief(this.wave + 1);
  }

  // Контроллер предлагает специализацию после босса. В дебаге босс бывает раньше десятой волны.
  isBossWave(wave = this.wave): boolean {
    return wave > 0 && this.enemyWaves.isBossWave(wave);
  }
  // Сколько врагов из списка ещё не вышло. 0 значит, что спавн этой волны закончен.
  remainingToSpawn = 0;
  // true между волнами: отряд уже зачищен, магазин открыт или вот-вот откроется.
  // tick в этом состоянии зачистку второй раз не объявляет.
  awaitingClear = true;

  private scene!: Phaser.Scene;
  // Группа, в которую add() кладёт вышедшего врага. По ней же считаются живые.
  // Открыта наследнику: дебаг-пропуск сам убивает тех, кто уже на поле.
  protected enemies!: Phaser.Physics.Arcade.Group;
  // Та же группа, что у стрелков: сюда они складывают пули.
  // Дебаг-пропуск чистит её, чтобы залп не добил базу уже на следующей волне.
  protected enemyShots!: Phaser.Physics.Arcade.Group;
  // Куда целятся дальнобойные. Сцена отдаёт точку; менеджер класс танка не знает.
  private fireTarget!: WorldPoint;
  // Поражение обрывает отложенные выходы. Иначе враг появится уже на экране «БАЗА РАЗБИТА».
  protected isGameOver!: () => boolean;
  // Сцена открывает магазин или выбор. Сам менеджер про покупки не знает.
  protected onWaveCleared!: () => void;
  // Старт и зачистка волны запрашивают снимок в конце кадра. Между ними работает автозапись сцены.
  protected onProgress!: () => void;
  // Сцена обновляет номер волны, при необходимости баннер и включает музыку.
  // banner — показать объявление; без него номер обновляется тихо (магазин, середина боя).
  private onWaveBegan!: (wave: number, banner?: { boss: boolean; title: string | null }) => void;
  // Очки и монеты за убийство. Обычная волна сюда не пишет: награду даёт бой.
  // Дебаг-пропуск зовёт сам: враг умирает без попадания, а невышедший вообще не появляется.
  protected onKill: (coinReward: number, scoreReward: number) => void = () => {};

  // Поколение отложенных выходов. Новый заезд увеличивает штамп, и старый таймер врага уже не выпускает.
  // Наследник тоже может его увеличить, когда отменяет ещё не вышедших.
  protected spawnStamp = 0;

  // Фабрика и размер холста известны до сцены. Группы и колбэки появляются в create(), их ставит bind().
  constructor(
    protected readonly enemyWaves: Waves,
    private readonly game: { width: number },
    protected readonly isLastWave: (wave: number) => boolean = () => false,
  ) {}

  // restart() поднимает ту же сцену и тот же менеджер, а группы и интерфейс создаёт заново.
  bind(
    scene: Phaser.Scene,
    enemies: Phaser.Physics.Arcade.Group,
    enemyShots: Phaser.Physics.Arcade.Group,
    fireTarget: WorldPoint,
    isGameOver: () => boolean,
    onWaveCleared: () => void,
    onProgress: () => void,
    onWaveBegan: (wave: number, banner?: { boss: boolean; title: string | null }) => void,
    onKill: (coinReward: number, scoreReward: number) => void,
  ): void {
    this.scene = scene;
    this.enemies = enemies;
    this.enemyShots = enemyShots;
    this.fireTarget = fireTarget;
    this.isGameOver = isGameOver;
    this.onWaveCleared = onWaveCleared;
    this.onProgress = onProgress;
    this.onWaveBegan = onWaveBegan;
    this.onKill = onKill;
    this.reset();
    this.onBound(scene);
  }

  // После bind. Дебаг-наследник здесь вешает свою клавишу. Обычная партия метод не занимает.
  protected onBound(_scene: Phaser.Scene): void {}

  // Перед списком выходов. Дебаг-наследник здесь подхватывает новое число из поля настроек.
  // Обычная партия длину посреди баннера не меняет, поэтому метод пустой.
  protected onRelease(_startIndex: number): void {}

  // От плана сохранённой волны может зависеть предел песочницы.
  prepareResume(_saved: SavedRun): void {}

  // Снимок для CombatSave. null — волна ещё не началась.
  // В магазине список врагов пустой: они уже уничтожены, а номер волны сохраняется как есть.
  capture(): { wave: number; phase: WavePhase; spawned: number; enemies: EnemySave[] } | null {
    if (this.wave < 1) {
      return null;
    }
    if (this.awaitingClear) {
      return { wave: this.wave, phase: 'shop', spawned: 0, enemies: [] };
    }
    const total = this.enemyWaves.count(this.wave);
    const enemies: EnemySave[] = [];
    for (const unit of this.enemies.getChildren() as WaveUnit[]) {
      // Между смертельным hit и kill здоровье уже на нуле, хотя спрайт ещё активен.
      if (!unit.active || unit.outOfCombat || unit.hp <= 0) {
        continue;
      }
      const kind = this.enemyWaves.kindOf(unit);
      if (!kind) {
        continue;
      }
      enemies.push({
        kind,
        x: unit.x,
        y: unit.y,
        hp: unit.hp,
        pace: unit.paceRank,
        slot: unit.slot,
        // Ноль у всех, кроме БТР, который уже открыл дверь. Старая запись поля не ждёт.
        ...( (unit.routeMark ?? 0) > 0 ? { dropped: unit.routeMark } : {}),
        ...(unit.stanceSave?.() ?? {}),
      });
    }
    return {
      wave: this.wave,
      phase: 'combat',
      // Сколько мест в списке уже занято вышедшими. Ещё не вышедшие доспавнятся после загрузки.
      spawned: Math.max(0, total - this.remainingToSpawn),
      enemies,
    };
  }

  // Волна уже зачищена, магазин ещё открыт. Номер не увеличиваем: «дальше» само вызовет следующую.
  resumeShop(wave: number): void {
    this.wave = wave;
    this.remainingToSpawn = 0;
    this.awaitingClear = true;
    this.onWaveBegan(wave);
  }

  // Середина волны: живые враги встают на сохранённые места, ещё не вышедшие доспавниваются.
  resumeCombat(wave: number, spawned: number, enemies: EnemySave[]): void {
    this.wave = wave;
    this.awaitingClear = false;
    for (let i = 0; i < enemies.length; i += 1) {
      this.restoreEnemy(enemies[i], i);
    }
    const total = this.enemyWaves.count(wave);
    // Берём большее из двух чисел: запись «сколько вышло» и сколько реально положили на поле.
    // Так дыра в сохранении не заставит фабрику выпустить лишнюю копию.
    const already = Math.min(total, Math.max(spawned, enemies.length));
    this.remainingToSpawn = total - already;
    if (already === 0) {
      // Волна записана, но никто ещё не вышел: снова объявляем и ждём announceMs.
      this.onWaveBegan(wave, this.waveBanner(wave));
      this.callLater(this.enemyWaves.timing.announceMs, () => {
        if (this.isGameOver()) {
          return;
        }
        this.releaseFrom(0);
      });
      return;
    }
    // Баннер не повторяем: игрок уже видел эту волну до перезагрузки.
    this.onWaveBegan(wave);
    this.releaseFrom(already);
  }

  // Новая партия с нуля. Номер 0, первая волна ещё впереди.
  reset(): void {
    this.wave = 0;
    this.remainingToSpawn = 0;
    this.awaitingClear = true;
    // Старые таймеры прошлого заезда не должны выпустить врага в новую партию.
    this.spawnStamp += 1;
  }

  // Старт новой партии. delayedCall живёт в таймерах сцены и переживает кадры, пока не сработает.
  scheduleFirstWave(): void {
    this.callLater(this.enemyWaves.timing.startDelayMs, () => this.beginNextWave());
  }

  beginNextWave(): void {
    if (this.isGameOver()) {
      return;
    }

    this.wave += 1;
    this.awaitingClear = false;
    this.remainingToSpawn = this.enemyWaves.count(this.wave);
    this.onWaveBegan(this.wave, this.waveBanner(this.wave));

    // Запрашиваем запись до выхода врагов. Закрытие вкладки на баннере не откатит номер.
    this.onProgress();
    this.callLater(this.enemyWaves.timing.announceMs, () => {
      if (this.isGameOver()) {
        return;
      }
      this.releaseWave();
    });
  }

  // Конец волны: спавн закончен и на поле не осталось тех, кто ещё дерётся.
  // outOfCombat в livingEnemyCount не считается: труп и дошедший до базы волну не держат.
  tick(): void {
    if (this.isGameOver() || this.awaitingClear || this.remainingToSpawn > 0) {
      return;
    }
    if (this.livingEnemyCount() > 0) {
      return;
    }
    this.awaitingClear = true;
    this.onWaveCleared();
    this.onProgress();
  }

  private releaseWave(): void {
    this.releaseFrom(0);
  }

  private releaseFrom(startIndex: number): void {
    this.onRelease(startIndex);
    // Очередь уже лежит в remainingToSpawn: onRelease успел её поправить.
    // Второй запрос к фабрике здесь разошёлся бы с тем, что волна ещё должна выпустить.
    const total = startIndex + this.remainingToSpawn;
    const gap = this.enemyWaves.spawnGap(this.wave);

    for (let i = startIndex; i < total; i += 1) {
      // (i - startIndex) — очередь среди тех, кто ещё не вышел. После загрузки она снова с нуля.
      this.callLater((i - startIndex) * gap, () => {
        if (this.isGameOver()) {
          return;
        }
        this.spawnEnemy(i);
        this.remainingToSpawn = Math.max(0, this.remainingToSpawn - 1);
      });
    }
  }

  // Солдат из двери встаёт в тот же отряд, что и вышедшие по списку волны.
  private deployTroop(kind: TroopKind, x: number, y: number): void {
    if (this.isGameOver()) {
      return;
    }
    const unit = this.enemyWaves.deploy(kind, this.spawnContext(x, y));
    this.enemies.add(unit);
    unit.march();
  }

  private spawnContext(x: number, y: number) {
    return {
      scene: this.scene,
      x,
      y,
      wave: this.wave,
      shots: this.enemyShots,
      fireTarget: this.fireTarget,
      deploy: (kind: TroopKind, dx: number, dy: number) => this.deployTroop(kind, dx, dy),
    };
  }

  private restoreEnemy(enemy: EnemySave, index: number): void {
    const unit = this.enemyWaves.restore(
      enemy.kind,
      this.spawnContext(enemy.x, enemy.y),
      enemy.hp,
      enemy.pace,
      // Старая запись без места берёт порядок в списке. Новая хранит место очереди.
      enemy.slot ?? index,
      enemy.dropped ?? 0,
    );
    this.enemies.add(unit);
    // march включает скорость. Без него спрайт стоит в точке появления.
    unit.march();
    unit.restoreStance?.(enemy);
  }

  // Наследник дебага зовёт ещё раз: клавиша A кладёт юнита сверх списка волны.
  protected spawnEnemy(index = 0): void {
    if (this.isGameOver()) {
      return;
    }

    // Правее края и со сдвигом от уже идущих: въезжает в кадр, не повторяя их линию.
    const { x, y } = this.entryPoint();
    // index — место в списке волны. Фабрика по нему выбирает вид и здоровье.
    // fireTarget — точка, в которую целятся стрелки; её задала сцена в bind().
    const unit = this.enemyWaves.create(index, this.spawnContext(x, y));
    this.enemies.add(unit);
    unit.march();
  }

  // Полоса от верха поля до баннера. Дорожек нет: новый встаёт в середину
  // промежутка между уже идущими, то есть со сдвигом от их линий.
  // Пока живых не больше шести, зазор полный: 118 по вертикали и 200 по горизонтали.
  // Дальше зазор сжимается. Пол 36×32 не даёт двоим встать в один пиксель.
  private entryPoint(): { x: number; y: number } {
    const yMin = 168;
    const yMax = 544;
    const baseX = this.game.width + 24;
    const loose = { x: 200, y: 118 };
    const tight = { x: 36, y: 32 };

    const others = (this.enemies.getChildren() as WaveUnit[]).filter(
      (unit) => unit.active && !unit.outOfCombat,
    );
    // До шестого живого строй редкий. С седьмого зазор сжимается и к десятому доходит до пола.
    const t = Math.min(1, Math.max(0, others.length - 6) / 4);
    const sepX = loose.x + (tight.x - loose.x) * t;
    const sepY = loose.y + (tight.y - loose.y) * t;

    if (others.length === 0) {
      return {
        x: baseX + Phaser.Math.Between(0, 36),
        y: Phaser.Math.Between(yMin, yMax),
      };
    }

    const marks = [yMin, yMax, ...others.map((unit) => unit.y)].sort((a, b) => a - b);
    const fits: { x: number; y: number; room: number }[] = [];
    for (let i = 0; i < marks.length - 1; i += 1) {
      const top = marks[i];
      const bottom = marks[i + 1];
      if (top === undefined || bottom === undefined || bottom <= yMin || top >= yMax) {
        continue;
      }
      if (bottom - top < 1) {
        continue;
      }
      const y = Phaser.Math.Clamp((top + bottom) / 2, yMin, yMax);
      let room = yMax - yMin;
      let x = baseX;
      for (const unit of others) {
        const dy = Math.abs(y - unit.y);
        room = Math.min(room, dy);
        if (dy >= sepY) {
          continue;
        }
        const share = dy / sepY;
        const minX = unit.x + sepX * Math.sqrt(1 - share * share);
        if (minX > x) {
          x = minX;
        }
      }
      fits.push({ x, y, room });
    }

    let front = fits[0]?.x ?? baseX;
    for (const fit of fits) {
      if (fit.x < front) {
        front = fit.x;
      }
    }
    // Передняя шеренга равноправна по X. Из неё берём больший сдвиг от уже идущих.
    const open = fits.filter((fit) => fit.x <= front + 24);
    let bestRoom = -1;
    for (const fit of open) {
      if (fit.room > bestRoom) {
        bestRoom = fit.room;
      }
    }
    const shifted = open.filter((fit) => fit.room >= bestRoom - 16);
    const picked = shifted[Phaser.Math.Between(0, shifted.length - 1)] ?? {
      x: baseX,
      y: (yMin + yMax) / 2,
    };
    // В толпе случайный добор короче, иначе он снова разводит уже сжатый строй.
    const slack = Math.round(36 - 28 * t);
    const jitter = Math.min(8, Math.round(picked.room / 4));
    return {
      x: picked.x + Phaser.Math.Between(0, slack),
      y: Phaser.Math.Clamp(Math.round(picked.y) + Phaser.Math.Between(-jitter, jitter), yMin, yMax),
    };
  }

  // Баннер босса несёт имена. Особая волна пишет сценарий под номером.
  private waveBanner(wave: number): { boss: boolean; title: string | null } {
    const boss = this.enemyWaves.isBossWave(wave);
    return {
      boss,
      title: boss ? this.enemyWaves.bossTitle(wave) : this.enemyWaves.specialTitle(wave),
    };
  }

  // Таймер этой волны. Чужой штамп значит, что выход уже отменён.
  private callLater(delay: number, fn: () => void): void {
    const stamp = this.spawnStamp;
    this.scene.time.delayedCall(delay, () => {
      if (stamp !== this.spawnStamp || this.isGameOver()) {
        return;
      }
      fn();
    });
  }

  // Живые бойцы. active === false — спрайт уже уничтожен. outOfCombat — выбыл из волны.
  private livingEnemyCount(): number {
    return (this.enemies.getChildren() as WaveUnit[]).filter(
      (unit) => unit.active && !unit.outOfCombat,
    ).length;
  }
}
