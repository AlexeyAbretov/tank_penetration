// Дебаг-волны. N и кнопка на счёте убивают живых. Обычная волна сразу открывает следующую, без магазина.
// Пропуск босса открывает выбор специализации, затем магазин. Последняя волна песочницы открывает победу.
// R и кнопка на счёте стирают поле и заново объявляют тот же номер, без монет и очков.
// Очки и монеты приходят как за убийство: и тем, кто уже на поле, и тем, кто ещё не вышел.
// A добавляет в текущую волну ещё одного юнита. У обычной волны это тот же вид.
// У смешанной следующий по списку: штурмовик, стрелок, пикап, ракетчик, багги, вертолёт.
// Поле размера эту добавку не держит: потолок волны — 50. На босс-волне A молчит.
// Пока баннер висит, поле ещё меняет длину очереди. Уже поставленные сверх неё остаются.
// Сцена этот класс не знает: фабрика подставляет его вместо WaveManager.
// Другая клавиша или другой момент пропуска меняются здесь.

import Phaser from 'phaser';
import { DEBUG_RESTART_WAVE_EVENT, DEBUG_SKIP_WAVE_EVENT } from '@/gameConfig';
import type { SavedRun } from '@/saves/CombatSave';
import type { DebugEnemyWaves } from '@/types/EnemyWaves';
import type { EnemySave } from '@/types/EnemySave';
import type { WaveUnit } from '@/types/WaveUnit';
import { WaveManager } from './WaveManager';

function hasWavePlan(saved: Pick<SavedRun, 'phase' | 'spawned' | 'enemies'>): boolean {
  return saved.phase === 'shop' || saved.spawned > 0 || saved.enemies.length > 0;
}

export class DebugWaveManager extends WaveManager<DebugEnemyWaves> {
  private skipKey?: Phaser.Input.Keyboard.Key;
  private restartKey?: Phaser.Input.Keyboard.Key;
  private addKey?: Phaser.Input.Keyboard.Key;
  private skipButtonArmed = false;
  private restartArmed = false;
  // true от объявления волны до первого назначения выходов.
  // В этот промежуток поле настроек меняет фабрику, а счётчик выхода ещё помнит старое число.
  private announced = false;
  // Сколько юнитов очередь выпустит, когда баннер уже снят.
  // Дальше поле настроек это число не двигает.
  private locked = 0;
  // Юниты с клавиши A. В размер волны входят и после гибели: потолок считает состав, не живых.
  private extra = 0;

  protected override onBound(scene: Phaser.Scene): void {
    const keyboard = scene.input.keyboard;
    this.skipKey = keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.N);
    this.restartKey = keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.addKey = keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.armSkipButton(scene);
    this.armRestart(scene);
  }

  // Кнопка зовёт тот же пропуск, что N. На паузе и в настройках часы стоят, и клавиша тоже молчит.
  private armSkipButton(scene: Phaser.Scene): void {
    if (this.skipButtonArmed) {
      return;
    }
    this.skipButtonArmed = true;
    const onSkip = (): void => {
      if (scene.time.paused) {
        return;
      }
      this.skipToNext();
    };
    scene.events.on(DEBUG_SKIP_WAVE_EVENT, onSkip);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(DEBUG_SKIP_WAVE_EVENT, onSkip);
      this.skipButtonArmed = false;
    });
  }

  // R и кнопка зовут один перезапуск. На паузе и в настройках часы стоят, и оба молчат.
  // Клавиша слушается здесь, а не в tick: магазин волны update обрывает раньше менеджера.
  // emitOnRepeat у клавиши выключен, поэтому удержание R волну второй раз не начинает.
  // Сцена на том же событии подписана раньше и успевает закрыть витрину.
  private armRestart(scene: Phaser.Scene): void {
    if (this.restartArmed) {
      return;
    }
    this.restartArmed = true;
    const onKey = (): void => {
      if (scene.time.paused) {
        return;
      }
      scene.events.emit(DEBUG_RESTART_WAVE_EVENT);
    };
    this.restartKey?.on('down', onKey);
    const onRestart = (): void => {
      if (scene.time.paused) {
        return;
      }
      this.replayCurrent();
    };
    scene.events.on(DEBUG_RESTART_WAVE_EVENT, onRestart);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.restartKey?.off('down', onKey);
      scene.events.off(DEBUG_RESTART_WAVE_EVENT, onRestart);
      this.restartArmed = false;
    });
  }

  override tick(): void {
    if (this.skipKey !== undefined && Phaser.Input.Keyboard.JustDown(this.skipKey)) {
      this.skipToNext();
    }
    if (this.addKey !== undefined && Phaser.Input.Keyboard.JustDown(this.addKey)) {
      this.addRegular();
    }
    super.tick();
  }

  // Босс, магазин и поражение клавишу не слушают.
  // Поле «обычных в волне» здесь не читается: тройка в настройках не мешает выпустить четвёртого.
  private addRegular(): void {
    if (this.isGameOver() || this.wave < 1 || this.awaitingClear) {
      return;
    }
    if (this.enemyWaves.isBossWave(this.wave)) {
      return;
    }
    if (this.waveSize() >= this.enemyWaves.regularMax) {
      return;
    }
    this.extra += 1;
    // extra — добавки этой волны. У смешанной по нему выбирается следующий вид.
    this.spawnEnemy(this.extra - 1);
  }

  // Пока баннер висит, база — живое число из поля. После выхода база заперта в locked.
  private waveSize(): number {
    const queued = this.announced ? this.enemyWaves.count(this.wave) : this.locked;
    return queued + this.extra;
  }

  // Тот же номер с баннера. Уже убитые монеты не возвращаются, живые награды не дают.
  // Волна 0 и поражение молчат. Магазин между волнами тоже перезапускает свой номер:
  // сцена к этому моменту витрину уже закрыла.
  private replayCurrent(): void {
    if (this.isGameOver() || this.wave < 1) {
      return;
    }
    // Старый таймер выхода молча сгорает: штамп волны уже другой.
    this.spawnStamp += 1;
    this.wipeField();
    this.clearShots();
    // beginNextWave сам прибавляет номер. Шаг назад оставляет ту же волну.
    this.wave -= 1;
    this.beginNextWave();
  }

  // Живые, трупы и ещё не доигравшие смерть. Награды нет: это не попадание.
  // Твин смерти гасится до destroy, иначе он допишет координаты уже снятому спрайту.
  private wipeField(): void {
    for (const unit of [...this.enemies.getChildren()] as Phaser.GameObjects.GameObject[]) {
      unit.scene?.tweens.killTweensOf(unit);
      unit.destroy();
    }
  }

  // Живые умирают, ещё не вышедшие не появляются. Обычная волна магазин не открывает.
  // Босс после пропуска идёт тем же путём, что обычная зачистка: сначала выбор, затем магазин.
  // Волна 0 и уже открытый магазин не пропускаются — там нечего зачищать.
  private skipToNext(): void {
    if (this.isGameOver() || this.wave < 1 || this.awaitingClear) {
      return;
    }
    // Старый таймер выхода молча сгорает: штамп волны уже другой.
    this.spawnStamp += 1;
    this.finishSkippedWave();
    this.clearShots();
    if (this.isLastWave(this.wave) || this.isBossWave()) {
      this.remainingToSpawn = 0;
      this.awaitingClear = true;
      this.onWaveCleared();
      this.onProgress();
      return;
    }
    this.beginNextWave();
  }

  // Та же награда, что у попадания: сцена сама прибавляет очки, монеты вида и постоянную прибавку.
  // Уже убитые и дошедшие до базы здесь не считаются.
  // Невышедшие берут монеты своего места в очереди: у смешанной волны виды разные.
  private finishSkippedWave(): void {
    // Пока висит баннер, поле настроек ещё меняет длину. Платим за ту очередь, что вышла бы сейчас.
    this.pullCount();
    for (const unit of this.enemies.getChildren() as WaveUnit[]) {
      if (!unit.active || unit.outOfCombat || unit.hp <= 0) {
        continue;
      }
      // При нуле здоровья остаётся труп, как после попадания.
      unit.hp = 0;
      unit.kill();
      this.onKill(unit.coinReward, unit.scoreReward);
    }
    // На баннере очередь ещё вся впереди и начинается с нуля.
    // После выхода платим хвост: первые места уже стоят на поле и получили монеты выше.
    const start = this.announced ? 0 : Math.max(0, this.locked - this.remainingToSpawn);
    for (let i = 0; i < this.remainingToSpawn; i += 1) {
      const { coins, score } = this.enemyWaves.rewardAt(this.wave, start + i);
      this.onKill(coins, score);
    }
  }

  // Пули и ракеты уже в полёте. Иначе они добьют базу на баннере следующей волны.
  private clearShots(): void {
    for (const shot of [...this.enemyShots.getChildren()]) {
      shot.destroy();
    }
  }

  override reset(): void {
    this.announced = false;
    this.locked = 0;
    this.extra = 0;
    this.enemyWaves.unlockWavePlan();
    super.reset();
  }

  override beginNextWave(): void {
    this.announced = true;
    this.locked = 0;
    this.extra = 0;
    this.enemyWaves.unlockWavePlan();
    super.beginNextWave();
  }

  override prepareResume(saved: SavedRun): void {
    if (saved.waveLikeGame !== undefined && hasWavePlan(saved)) {
      this.enemyWaves.lockWavePlan(saved.waveLikeGame);
    }
  }

  // Магазин держит номер только что закрытой волны: выбор специализации смотрит, был ли это босс.
  override resumeShop(wave: number): void {
    this.enemyWaves.lockWavePlan();
    super.resumeShop(wave);
  }

  // Загрузка на баннере: никто ещё не вышел, поле снова может сменить длину.
  override resumeCombat(wave: number, spawned: number, enemies: EnemySave[]): void {
    this.extra = 0;
    this.announced = spawned === 0 && enemies.length === 0;
    if (this.announced) this.enemyWaves.unlockWavePlan();
    else this.enemyWaves.lockWavePlan();
    super.resumeCombat(wave, spawned, enemies);
    // Уже стоящие и ещё не вышедшие держат потолок. Поле настроек после загрузки его не сужает.
    this.locked = this.announced ? 0 : Math.min(this.enemyWaves.regularMax, this.remainingToSpawn + enemies.length);
  }

  override capture() {
    this.pullCount();
    const saved = super.capture();
    if (!saved || !hasWavePlan(saved)) {
      return saved;
    }
    return { ...saved, waveLikeGame: this.enemyWaves.likeGameWaves() };
  }

  // Перед первым выходом фиксируем размер очереди с учётом изменений на баннере.
  protected override onRelease(startIndex: number): void {
    if (startIndex === 0) {
      this.pullCount();
      this.locked = this.remainingToSpawn;
      this.enemyWaves.lockWavePlan();
    }
    this.announced = false;
  }

  // Очередь ужимается, если юниты с клавиши A уже заняли часть потолка.
  // Само поле при этом не меняется: следующая волна снова читает его как есть.
  private pullCount(): void {
    if (!this.announced) {
      return;
    }
    const room = this.enemyWaves.regularMax - this.extra;
    const wanted = this.enemyWaves.count(this.wave);
    this.remainingToSpawn = Math.min(wanted, Math.max(0, room));
  }
}
