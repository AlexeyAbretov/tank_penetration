// Счёт, здоровье, баннер и кнопки боя. HUD объединяет свои зоны ввода для сцены.
import Phaser from 'phaser';
import { t, type KeyLine } from '@/locale';
import { coinMarkKey } from '@/gfx/coinMark';
import { scoreMarkKey } from '@/gfx/scoreMark';
import { hpMarkColor } from '@/gfx/textures';
import { gameVersion } from '@/gameVersion';
import { AbilityRow } from './AbilityRow';
import type { HudFrame } from './hudTypes';
import { covers, drawMetalPlate, nearest } from './hudControls';
import { KeyHelp } from './KeyHelp';
import { PauseScreen } from './PauseScreen';

export class GameHud {
  // Ключ текстуры ленты. Путь к файлу — только в preload, строка буквальная для singlefile.
  static readonly bannerKey = 'banner';

  // Качает плитку ленты. Сам загрузчик сцены этот путь не знает.
  static preload(scene: Phaser.Scene): void {
    AbilityRow.preload(scene);
    if (scene.textures.exists(GameHud.bannerKey)) {
      return;
    }

    scene.load.image(GameHud.bannerKey, 'assets/banner.png');
  }

  private readonly scoreText: Phaser.GameObjects.Text;
  private readonly scoreMark: Phaser.GameObjects.Image;
  private readonly scoreAspect: number;
  private readonly waveText: Phaser.GameObjects.Text;
  private readonly coinsText: Phaser.GameObjects.Text;
  private readonly coinMark: Phaser.GameObjects.Image;
  private readonly coinAspect: number;
  private readonly tankStatsText: Phaser.GameObjects.Text;
  // Числа строки над полем.
  private tankStats = {
    damage: 0,
    blastRadius: 0,
    pierceChance: 0,
    fireDelayMs: 0,
    flightMs: 0,
    coinBonus: 0,
    pointBonus: 0,
  };
  private tankStatsReady = false;
  private readonly banner: Phaser.GameObjects.TileSprite;
  private readonly title: Phaser.GameObjects.Text;
  private readonly versionText: Phaser.GameObjects.Text;
  // Тёмное окно в плитке ленты, в пикселях assets/banner.png.
  // Слева камуфляж под название, справа эта плашка.
  private readonly versionPlate = { left: 133, right: 235, top: 8, bottom: 27 };
  private readonly hpFrame: Phaser.GameObjects.Image;
  private readonly hpTrack: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly waveBanner: Phaser.GameObjects.Text;
  readonly abilityRow: AbilityRow;
  readonly pauseScreen: PauseScreen;
  private readonly keys: KeyHelp;
  protected readonly plates: Phaser.GameObjects.Rectangle[];
  private readonly hastePlate: Phaser.GameObjects.Rectangle;
  private readonly hasteFace: Phaser.GameObjects.Graphics;
  private readonly hasteIcon: Phaser.GameObjects.Graphics;
  private readonly pausePlate: Phaser.GameObjects.Rectangle;
  private readonly pauseFace: Phaser.GameObjects.Graphics;
  private readonly pauseLeft: Phaser.GameObjects.Rectangle;
  private readonly pauseRight: Phaser.GameObjects.Rectangle;
  private readonly settingsPlate: Phaser.GameObjects.Rectangle;
  private readonly settingsFace: Phaser.GameObjects.Graphics;
  private readonly settingsGear: Phaser.GameObjects.Graphics;
  private wave = 0;
  private bannerWave = 0;
  private bannerBoss = false;
  private bannerTitle: string | null = null;
  private bannerLive = false;
  protected readonly frame: HudFrame;
  private maxHp: number;
  private hasteCycle?: () => void;
  private pauseRequest?: () => void;
  private settingsRequest?: () => void;

  protected readonly statusY = 28;
  // Ряд плашек у полоски HP.
  protected readonly plateSize = 40;
  protected readonly plateGap = 6;
  protected readonly plateY = 28;

  // Сколько своих плашек наследник ставит между шестерёнкой и паузой.
  // Ноль — они стоят вплотную. Вызов идёт из конструктора базы, до полей наследника.
  protected platesBetweenSettingsAndPause(): number {
    return 0;
  }

  // slots — шаги влево от паузы. 0 — сама пауза, 1 — место сразу слева от неё.
  protected plateXLeftOfPause(slots: number): number {
    const icon = this.plateSize;
    const hpLeft = this.frame.width - 152 - 140;
    const hasteX = hpLeft - 8 - icon / 2;
    const pauseX = hasteX - this.plateGap - icon;
    return pauseX - slots * (this.plateGap + icon);
  }

  protected readonly statusStyle = {
    fontSize: '18px',
    stroke: '#2a0a08',
    strokeThickness: 4,
  };

  constructor(scene: Phaser.Scene, frame: HudFrame, maxHp: number) {
    this.frame = frame;
    this.maxHp = maxHp;

    nearest(scene, GameHud.bannerKey);

    this.banner = scene.add
      .tileSprite(frame.width / 2, 677, frame.width, 86, GameHud.bannerKey)
      .setOrigin(0.5)
      .setDepth(50);
    // Высота картинки становится высотой ленты, пиксель остаётся квадратным.
    this.banner.setTileScale(86 / this.banner.frame.height);

    // Центр ленты. Список клавиш открывается кнопкой справа, на самой ленте его больше нет.
    this.title = scene.add
      .text(frame.width / 2, 677, 'TANK PENETRATION', {
        fontSize: '32px',
        color: '#f3d56a',
        stroke: '#4a1208',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(51);
    this.versionText = scene.add
      .text(0, 677, `v${gameVersion}`, {
        fontSize: '20px',
        color: '#f3d56a',
        stroke: '#4a1208',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(51);

    const scoreFrame = scene.textures.get(scoreMarkKey).get();
    this.scoreAspect = scoreFrame.width / scoreFrame.height;
    this.scoreMark = scene.add
      .image(28, this.statusY, scoreMarkKey)
      .setOrigin(0, 0.5)
      .setDepth(51);
    this.scoreText = scene.add
      .text(28, this.statusY, '0', { ...this.statusStyle, color: '#f3d56a' })
      .setOrigin(0, 0.5)
      .setDepth(51);
    this.waveText = scene.add
      .text(0, this.statusY, t().hud.wave(0), { ...this.statusStyle, color: '#e8c48a' })
      .setOrigin(0, 0.5)
      .setDepth(51);
    const coinFrame = scene.textures.get(coinMarkKey).get();
    this.coinAspect = coinFrame.width / coinFrame.height;
    this.coinMark = scene.add
      .image(0, this.statusY, coinMarkKey)
      .setOrigin(0, 0.5)
      .setDepth(51);
    this.coinsText = scene.add
      .text(0, this.statusY, '0', { ...this.statusStyle, color: '#f3d56a' })
      .setOrigin(0, 0.5)
      .setDepth(51);
    this.layoutStatus();

    this.tankStatsText = scene.add
      .text(28, 56, '', {
        fontSize: '16px',
        color: '#e8c48a',
        stroke: '#2a0a08',
        strokeThickness: 3,
        lineSpacing: 4,
      })
      .setDepth(51);

    this.waveBanner = scene.add
      .text(frame.width / 2, 120, '', {
        fontSize: '56px',
        color: '#f3d56a',
        stroke: '#4a1208',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(60)
      .setAlpha(0);

    // Рамка HP стоит в 152 px от правого края. Иконки — сразу слева от неё.
    // Лишние плашки есть только у наследника. Без них шестерёнка вплотную к паузе.
    const icon = this.plateSize;
    const pauseX = this.plateXLeftOfPause(0);
    const settingsX = this.plateXLeftOfPause(1 + this.platesBetweenSettingsAndPause());
    const hasteX = pauseX + this.plateGap + icon;
    const iconY = this.plateY;

    this.hastePlate = scene.add
      .rectangle(hasteX, iconY, icon, icon, 0x000000, 0)
      .setDepth(53)
      .setInteractive({ useHandCursor: true });
    this.hasteFace = scene.add.graphics().setPosition(hasteX, iconY).setDepth(53);
    drawMetalPlate(this.hasteFace);
    this.hasteIcon = scene.add.graphics().setPosition(hasteX, iconY).setDepth(54);
    this.drawSpeedometer(1);
    this.hastePlate.on('pointerup', () => this.hasteCycle?.());

    this.pausePlate = scene.add
      .rectangle(pauseX, iconY, icon, icon, 0x000000, 0)
      .setDepth(53)
      .setInteractive({ useHandCursor: true });
    this.pauseFace = scene.add.graphics().setPosition(pauseX, iconY).setDepth(53);
    drawMetalPlate(this.pauseFace);
    // Обычные прямоугольники, не Graphics: скруглённая заливка узкой полоски
    // сдвигает её низ в сторону.
    this.pauseLeft = scene.add.rectangle(pauseX - 4, iconY, 4, 16, 0xf0d56a).setDepth(54);
    this.pauseRight = scene.add.rectangle(pauseX + 4, iconY, 4, 16, 0xf0d56a).setDepth(54);
    this.pausePlate.on('pointerup', () => {
      this.hideKeys();
      this.pauseRequest?.();
    });

    // Выше магазина (глубина 70), но ниже окна настроек (88), паузы (90) и экрана поражения (85).
    // Иначе шестерёнка пропадает под затемнением между волнами.
    this.settingsPlate = scene.add
      .rectangle(settingsX, iconY, icon, icon, 0x000000, 0)
      .setDepth(80)
      .setInteractive({ useHandCursor: true });
    this.settingsFace = scene.add.graphics().setPosition(settingsX, iconY).setDepth(80);
    drawMetalPlate(this.settingsFace);
    this.settingsGear = scene.add.graphics().setPosition(settingsX, iconY).setDepth(81);
    this.drawGear(this.settingsGear);
    this.settingsPlate.on('pointerup', () => {
      this.hideKeys();
      this.settingsRequest?.();
    });

    this.plates = [this.hastePlate, this.pausePlate, this.settingsPlate];
    this.abilityRow = new AbilityRow(scene, frame, () => this.keys.refresh());
    this.keys = new KeyHelp(scene, frame, () => this.controlHints());

    this.hpFrame = scene.add.image(1128, 28, 'hp-frame').setDepth(51);
    this.hpTrack = scene.add.rectangle(1018, 28, 236, 10, 0x1a2214).setOrigin(0, 0.5).setDepth(51);
    this.hpFill = scene.add.rectangle(1018, 28, 236, 10, hpMarkColor).setOrigin(0, 0.5).setDepth(52);

    this.pauseScreen = new PauseScreen(scene, frame);
    this.placeHud();
  }

  // Широкое окно сдвигает правый край. Полоска, кнопки и затемнения едут за ним.
  layout(): void {
    this.placeHud();
  }

  private placeHud(): void {
    const width = this.frame.width;
    const icon = this.plateSize;
    const hpCenter = width - 152;
    const barLeft = hpCenter - 110;
    const pauseX = this.plateXLeftOfPause(0);
    const settingsX = this.plateXLeftOfPause(1 + this.platesBetweenSettingsAndPause());
    const hasteX = pauseX + this.plateGap + icon;
    const y = this.plateY;

    // setSize удлиняет ленту. setDisplaySize растянул бы саму плитку.
    this.banner.setPosition(width / 2, 677).setSize(width, 86);
    this.title.setX(width / 2);
    this.keys.layout();
    this.placeVersion();
    this.waveBanner.setX(width / 2);

    this.hastePlate.setPosition(hasteX, y);
    this.hasteFace.setPosition(hasteX, y);
    this.hasteIcon.setPosition(hasteX, y);
    this.pausePlate.setPosition(pauseX, y);
    this.pauseFace.setPosition(pauseX, y);
    this.pauseLeft.setPosition(pauseX - 4, y);
    this.pauseRight.setPosition(pauseX + 4, y);
    this.settingsPlate.setPosition(settingsX, y);
    this.settingsFace.setPosition(settingsX, y);
    this.settingsGear.setPosition(settingsX, y);
    this.abilityRow.layout();
    this.pauseScreen.layout();

    this.hpFrame.setPosition(hpCenter, 28);
    this.hpTrack.setPosition(barLeft, 28);
    this.hpFill.setPosition(barLeft, 28);
  }

  // Берём последнюю полную плашку перед «?». Если она заходит на название,
  // сдвигаем узор ленты вместе с номером в середину свободного промежутка.
  private placeVersion(): void {
    const frame = this.banner.frame;
    const scale = 86 / frame.height;
    const plate = this.versionPlate;
    const halfWidth = Math.max((plate.right - plate.left) * scale, this.versionText.width) / 2;
    const left = this.title.x + this.title.width / 2 + 12;
    const right = this.keys.buttonLeft - 8;
    const center = (plate.left + plate.right) / 2;
    const tile = Math.floor(((right - halfWidth) / scale - center) / frame.width);
    const naturalX = (tile * frame.width + center) * scale;
    const x = naturalX - halfWidth >= left ? naturalX : (left + right) / 2;
    this.banner.tilePositionX = (naturalX - x) / scale;
    const y = 677 - 43 + ((plate.top + plate.bottom) / 2) * scale;
    this.versionText.setPosition(Math.round(x), Math.round(y));
  }

  setScore(score: number): void {
    this.scoreText.setText(String(score));

    this.layoutStatus();
  }

  setWave(wave: number): void {
    this.wave = wave;
    this.waveText.setText(t().hud.wave(wave));

    this.layoutStatus();
  }

  setCoins(coins: number): void {
    this.coinsText.setText(String(coins));

    this.layoutStatus();
  }

  // Белый знак вместо слов SCORE и COINS. Высота как у числа, зазор как в магазине.
  private layoutStatus(): void {
    const gap = 32;
    const markGap = 6;
    const scoreHeight = this.scoreText.height;
    const coinHeight = this.coinsText.height;

    this.scoreMark.setDisplaySize(scoreHeight * this.scoreAspect, scoreHeight);
    this.scoreMark.setPosition(28, this.statusY);
    this.scoreText.setPosition(28 + this.scoreMark.displayWidth + markGap, this.statusY);
    this.waveText.setX(this.scoreText.x + this.scoreText.width + gap);
    this.coinMark.setDisplaySize(coinHeight * this.coinAspect, coinHeight);
    this.coinMark.setPosition(this.waveText.x + this.waveText.width + gap, this.statusY);
    this.coinsText.setPosition(this.coinMark.x + this.coinMark.displayWidth + markGap, this.statusY);
  }

  setTankStats(
    damage: number,
    blastRadius: number,
    pierceChance: number,
    fireDelayMs: number,
    flightMs: number,
    coinBonus = 0,
    pointBonus = 0,
  ): void {
    this.tankStats = { damage, blastRadius, pierceChance, fireDelayMs, flightMs, coinBonus, pointBonus };
    this.tankStatsReady = true;
    this.paintTankStats();
  }

  setAutoFire(owned: boolean, enabled: boolean): void {
    const toggle = this.abilityRow.autoFire;
    const changed = toggle.enabled !== enabled;
    toggle.set(owned, enabled);
    if (changed && this.tankStatsReady) {
      this.paintTankStats();
    }
  }

  private paintTankStats(): void {
    const stats = this.tankStats;
    this.tankStatsText.setText(
      t().hud.stats({
        damage: stats.damage,
        blast: stats.blastRadius,
        pierce: stats.pierceChance,
        fire: (stats.fireDelayMs / 1000).toFixed(2),
        flight: (stats.flightMs / 1000).toFixed(2),
        coins: stats.coinBonus,
        points: stats.pointBonus,
        auto: this.abilityRow.autoFire.enabled,
      }),
    );
  }

  // Уже нарисованные надписи. Открытый список клавиш собирается заново.
  applyLanguage(): void {
    const copy = t().hud;
    this.waveText.setText(copy.wave(this.wave));
    this.layoutStatus();
    if (this.tankStatsReady) {
      this.paintTankStats();
    }
    this.pauseScreen.applyLanguage();
    this.keys.applyLanguage();
    if (this.bannerLive && this.waveBanner.alpha > 0.05) {
      this.paintWaveBanner(this.bannerWave, this.bannerBoss, this.bannerTitle);
    }
  }

  onHasteCycle(cycle: () => void): void {
    this.hasteCycle = cycle;
  }

  onPause(request: () => void): void {
    this.pauseRequest = request;
  }

  onResume(request: () => void): void {
    this.pauseScreen.onResume(request);
  }

  onSettings(request: () => void): void {
    this.settingsRequest = request;
  }

  setPaused(paused: boolean): void {
    this.pauseScreen.setPaused(paused);
    if (paused) {
      this.hideKeys();
    }
  }

  // Экран поражения лежит выше списка. Пока окно открыто, его затемнение перехватывало бы клики магазина.
  hideKeys(): void {
    this.keys.setKeysOpen(false);
  }

  setHaste(multiplier: number): void {
    this.drawSpeedometer(multiplier);
  }

  // Три дуги разного цвета. Короткая светлая стрелка не сливается со средней в букву Т.
  private drawSpeedometer(level: number): void {
    const g = this.hasteIcon;
    g.clear();
    const cy = 5;
    const radius = 12;
    const gap = 0.22;
    const span = Math.PI;
    const seg = (span - gap * 2) / 3;
    const start = Math.PI;
    const step = Phaser.Math.Clamp(Math.round(level), 1, 3);
    const colors = [0x6ecf4a, 0xf0c14a, 0xe24a3a];
    const dim = [0x2c4a1c, 0x5a4320, 0x5a221c];

    g.lineStyle(1.5, 0x4a3018, 1);
    g.beginPath();
    g.arc(0, cy, radius + 3, start, start + span, false);
    g.strokePath();

    for (let i = 0; i < 3; i += 1) {
      const a0 = start + i * (seg + gap);
      const a1 = a0 + seg;
      g.lineStyle(4, i < step ? colors[i] : dim[i], 1);
      g.beginPath();
      g.arc(0, cy, radius, a0, a1, false);
      g.strokePath();
    }

    const mid = start + (step - 1) * (seg + gap) + seg / 2;
    const tip = 8;
    const ux = Math.cos(mid);
    const uy = Math.sin(mid);
    g.lineStyle(2, 0xfff8ee, 1);
    g.beginPath();
    g.moveTo(ux * 1.5, cy + uy * 1.5);
    g.lineTo(ux * tip, cy + uy * tip);
    g.strokePath();
  }

  // Справка перекрывает всё поле. Скрытые иконки оставляют его доступным для выстрела.
  coversPointer(pointer: Phaser.Input.Pointer): boolean {
    return this.pauseScreen.visible
      || this.keys.coversPointer(pointer)
      || this.plates.some(plate => covers(plate, pointer))
      || this.abilityRow.coversPointer(pointer);
  }

  setMaxHp(maxHp: number): void {
    this.maxHp = maxHp;
  }

  setHp(hp: number): void {
    this.hpFill.width = 236 * (hp / this.maxHp);
  }

  showWaveBanner(wave: number, boss = false, title: string | null = null): void {
    const scene = this.waveBanner.scene;
    this.bannerWave = wave;
    this.bannerBoss = boss;
    this.bannerTitle = title;
    this.bannerLive = true;
    this.paintWaveBanner(wave, boss, title);
    this.waveBanner.setFontSize(boss && title ? 40 : 56);
    this.waveBanner.setLineSpacing(6);
    this.waveBanner.setColor(boss ? '#ff5a48' : '#f3d56a');
    this.waveBanner.setAlpha(1);
    this.waveBanner.setScale(0.86);
    scene.tweens.killTweensOf(this.waveBanner);
    scene.tweens.add({
      targets: this.waveBanner,
      scale: 1.08,
      duration: 280,
      ease: 'Back.Out',
    });
    scene.tweens.add({
      targets: this.waveBanner,
      alpha: 0,
      duration: 500,
      delay: 900,
    });
  }

  private paintWaveBanner(wave: number, boss: boolean, title: string | null): void {
    const copy = t().hud;
    const name = boss ? (title ? copy.bossNamed(title) : copy.boss) : copy.bannerWave(wave);
    this.waveBanner.setText(name);
  }

  protected controlHints(): readonly KeyLine[] {
    const keys = t().keys;
    return [keys.aim, keys.fire, keys.haste, keys.pause, ...this.abilityRow.controlHints()];
  }

  // Сплошной обод и короткие зубцы. Лучи из центра читались как штурвал.
  // Дырку заливаем цветом плашки: у Graphics нет выреза в контуре.
  private drawGear(g: Phaser.GameObjects.Graphics): void {
    const teeth = 8;
    const outer = 13;
    const root = 9.2;
    const step = (Math.PI * 2) / teeth;
    g.fillStyle(0xf0d56a, 1);
    g.beginPath();
    let started = false;
    for (let i = 0; i < teeth; i += 1) {
      const mid = i * step - Math.PI / 2;
      const corners: ReadonlyArray<readonly [number, number]> = [
        [mid - step * 0.33, root],
        [mid - step * 0.14, outer],
        [mid + step * 0.14, outer],
        [mid + step * 0.33, root],
      ];
      for (const [angle, radius] of corners) {
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (!started) {
          g.moveTo(x, y);
          started = true;
        } else {
          g.lineTo(x, y);
        }
      }
    }
    g.closePath();
    g.fillPath();
    g.fillStyle(0x2a261f, 1);
    g.fillCircle(0, 0, 3.4);
    g.lineStyle(1.5, 0xf0d56a, 1);
    g.strokeCircle(0, 0, 3.4);
  }
}
