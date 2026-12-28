// Счёт, здоровье, баннер и кнопки боя. HUD объединяет свои зоны ввода для сцены.
// Иконка статистики зовёт сцену: само окно отчёта HUD не рисует.
import Phaser from 'phaser';
import { t, type KeyLine } from '@/locale';
import type { FieldStages } from '@/gfx/fieldStages';
import { coinMarkKey } from '@/gfx/coinMark';
import { scoreMarkKey } from '@/gfx/scoreMark';
import { shownAmount } from '@/gfx/damageFloat';
import { hpMarkColor } from '@/gfx/textures';
import { gameVersion } from '@/gameVersion';
import type { OwnedSpecialization } from '@/specializations/specializationRules';
import { specializationIconSize } from '@/gfx/specializationIcons';
import { DifficultyDiffCard } from '../DifficultyDiffCard';
import { difficultyDiffView, difficultyName } from '../difficultyDiff';
import { combatInfoView, type CombatInfoStats } from '../combatInfoView';
import { shownDamage, specializationBuildView, type TankShotBase } from '../specializationBuildView';
import { SpecializationIconRow } from '../specializationIconRow';
import { AbilityRow } from './AbilityRow';
import { CombatInfoCard } from './CombatInfoCard';
import type { HudFrame } from './hudTypes';
import { covers, drawMetalPlate, nearest } from './hudControls';
import { KeyHelp } from './KeyHelp';
import { PauseScreen } from './PauseScreen';
import { SpecializationCard } from './SpecializationCard';

export class GameHud {
  // Ключ текстуры ленты. Путь к файлу — только в preload, строка буквальная для singlefile.
  static readonly bannerKey = 'banner';

  // Качает плитку ленты. Сам загрузчик сцены этот путь не знает.
  static preload(scene: Phaser.Scene): void {
    AbilityRow.preload(scene);
    if (scene.textures.exists(GameHud.bannerKey)) {
      return;
    }

    scene.load.image(GameHud.bannerKey, 'assets/field/banner.png');
  }

  private readonly scoreText: Phaser.GameObjects.Text;
  private readonly scoreMark: Phaser.GameObjects.Image;
  private readonly scoreAspect: number;
  private readonly waveText: Phaser.GameObjects.Text;
  private readonly coinsText: Phaser.GameObjects.Text;
  private readonly coinMark: Phaser.GameObjects.Image;
  private readonly coinAspect: number;
  private readonly tankStatsText: Phaser.GameObjects.Text;
  private readonly infoPlate: Phaser.GameObjects.Rectangle;
  private readonly infoFace: Phaser.GameObjects.Graphics;
  private readonly infoMark: Phaser.GameObjects.Text;
  private readonly statsPlate: Phaser.GameObjects.Rectangle;
  private readonly statsFace: Phaser.GameObjects.Graphics;
  // Числа окна характеристик. Над полем остаётся только урон.
  private combatInfo: CombatInfoStats = {
    damage: 0,
    blastRadius: 0,
    pierceChance: 0,
    fireDelayMs: 0,
    flightMs: 0,
    aimSpeed: 0,
    knockback: 0,
    absorb: 0,
    hp: 0,
    gunOwned: false,
    gunDamage: 0,
    gunBullets: 0,
    gunFireDelayMs: 0,
    gunFlightMs: 0,
    coins: 0,
    points: 0,
    autoFire: false,
    autoAimOwned: false,
    autoAim: false,
    autoShopOwned: false,
    autoShop: false,
  };
  private tankStatsReady = false;
  private readonly banner: Phaser.GameObjects.TileSprite;
  private readonly title: Phaser.GameObjects.Text;
  private readonly difficultyText: Phaser.GameObjects.Text;
  private readonly versionText: Phaser.GameObjects.Text;
  // Тёмное окно в плитке ленты, в пикселях assets/field/banner.png.
  // Слева камуфляж под название, справа эта плашка.
  private readonly versionPlate = { left: 133, right: 235, top: 8, bottom: 27 };
  private readonly hpFrame: Phaser.GameObjects.Image;
  private readonly hpTrack: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly waveBanner: Phaser.GameObjects.Text;
  readonly abilityRow: AbilityRow;
  readonly pauseScreen: PauseScreen;
  private readonly keys: KeyHelp;
  readonly specializationRow: SpecializationIconRow;
  readonly specializationCard: SpecializationCard;
  readonly combatInfoCard: CombatInfoCard;
  readonly difficultyDiffCard: DifficultyDiffCard;
  private ownedSpecializations: OwnedSpecialization[] = [];
  private shotBase: TankShotBase = { damage: 1, blastRadius: 10, pierceChance: 0, fireDelayMs: 1000 };
  protected readonly plates: Phaser.GameObjects.Rectangle[];
  private readonly pausePlate: Phaser.GameObjects.Rectangle;
  private readonly pauseFace: Phaser.GameObjects.Graphics;
  private readonly pauseLeft: Phaser.GameObjects.Rectangle;
  private readonly pauseRight: Phaser.GameObjects.Rectangle;
  private readonly settingsPlate: Phaser.GameObjects.Rectangle;
  private readonly settingsFace: Phaser.GameObjects.Graphics;
  private readonly settingsGear: Phaser.GameObjects.Graphics;
  private wave = 0;
  protected fieldStages?: FieldStages;
  private bannerWave = 0;
  private bannerBoss = false;
  private bannerTitle: string | null = null;
  private bannerLive = false;
  protected readonly frame: HudFrame;
  private maxHp: number;
  private pauseRequest?: () => void;
  private settingsRequest?: () => void;
  private statsRequest?: () => void;
  private statsHidden = false;
  private difficultyHidden = false;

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
    const pauseX = hpLeft - 8 - icon / 2;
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
    // Сложность стоит слева от названия. Нажатие открывает то же отличие, что плашка выбора.
    this.difficultyText = scene.add
      .text(0, 677, difficultyName(), {
        fontSize: '22px',
        color: '#f3d56a',
        stroke: '#4a1208',
        strokeThickness: 4,
      })
      .setOrigin(1, 0.5)
      .setDepth(51)
      .setInteractive({ useHandCursor: true });
    this.difficultyText.on('pointerup', () => this.toggleDifficultyDiff());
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
      .text(28, this.statusY, '0 / 0', { ...this.statusStyle, color: '#f3d56a' })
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
      .setOrigin(0, 0.5)
      .setDepth(51);
    // Центр строки: верх остаётся на прежнем месте, иконка садится на ту же ось.
    this.tankStatsText.setY(56 + this.tankStatsText.height / 2);
    this.infoPlate = scene.add
      .rectangle(0, this.tankStatsText.y, 24, 24, 0x000000, 0)
      .setDepth(53)
      .setInteractive({ useHandCursor: true });
    this.infoFace = scene.add.graphics().setDepth(53);
    this.infoMark = scene.add
      .text(0, this.tankStatsText.y, 'i', {
        fontSize: '16px',
        color: '#f0d56a',
      })
      .setOrigin(0.5)
      .setDepth(54);
    this.drawInfoMark(this.infoFace);
    this.infoPlate.on('pointerup', () => {
      this.toggleCombatInfo();
    });
    // Столбики статистики стоят сразу после «i» и зовут сцену: само окно отчёта HUD не рисует.
    this.statsPlate = scene.add
      .rectangle(0, this.tankStatsText.y, 24, 24, 0x000000, 0)
      .setDepth(53)
      .setInteractive({ useHandCursor: true });
    this.statsFace = scene.add.graphics().setDepth(53);
    this.drawStatsMark(this.statsFace);
    this.statsPlate.on('pointerup', () => {
      this.hideKeys();
      this.closeBuildCard();
      this.closeCombatInfo();
      this.closeDifficultyDiff();
      this.statsRequest?.();
    });
    this.placeStatsRow();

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
    const iconY = this.plateY;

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

    this.plates = [this.pausePlate, this.settingsPlate];
    this.abilityRow = new AbilityRow(scene, frame, () => this.keys.refresh());
    this.keys = new KeyHelp(scene, frame, () => this.controlHints());
    this.specializationCard = new SpecializationCard(scene, frame);
    this.combatInfoCard = new CombatInfoCard(scene, frame);
    this.difficultyDiffCard = new DifficultyDiffCard(scene, frame, 84);
    this.specializationRow = new SpecializationIconRow(
      scene,
      { x: 28, y: this.statusY },
      () => this.toggleBuildCard(),
      51,
    );
    this.placeSpecializationRow();

    this.hpFrame = scene.add.image(1128, 28, 'hp-frame').setDepth(51);
    this.hpTrack = scene.add.rectangle(1018, 28, 236, 10, 0x1a2214).setOrigin(0, 0.5).setDepth(51);
    this.hpFill = scene.add.rectangle(1018, 28, 236, 10, hpMarkColor).setOrigin(0, 0.5).setDepth(52);

    this.pauseScreen = new PauseScreen(scene, frame);
    this.placeHud();
  }

  // Широкое окно сдвигает правый край. Полоска, кнопки и затемнения едут за ним.
  layout(): void {
    this.placeHud();
    this.fieldStages?.resize(this.frame.width);
  }

  // Слой эскизов собирает партия. Песочница передаёт пустое значение и оставляет исходную поляну.
  bindFieldStages(stages: FieldStages | undefined): void {
    this.fieldStages = stages;
    this.fieldStages?.resize(this.frame.width);
  }

  // Обычная кампания выбирает эскиз по номеру волны. Отладка подменяет этот шаг своим кругом боссов.
  protected applyFieldWave(wave: number): void {
    this.fieldStages?.setWave(wave);
  }

  private placeHud(): void {
    const width = this.frame.width;
    const hpCenter = width - 152;
    const barLeft = hpCenter - 110;
    const pauseX = this.plateXLeftOfPause(0);
    const settingsX = this.plateXLeftOfPause(1 + this.platesBetweenSettingsAndPause());
    const y = this.plateY;

    // setSize удлиняет ленту. setDisplaySize растянул бы саму плитку.
    this.banner.setPosition(width / 2, 677).setSize(width, 86);
    this.title.setX(width / 2);
    this.placeDifficulty();
    this.keys.layout();
    this.placeVersion();
    this.waveBanner.setX(width / 2);

    this.pausePlate.setPosition(pauseX, y);
    this.pauseFace.setPosition(pauseX, y);
    this.pauseLeft.setPosition(pauseX - 4, y);
    this.pauseRight.setPosition(pauseX + 4, y);
    this.settingsPlate.setPosition(settingsX, y);
    this.settingsFace.setPosition(settingsX, y);
    this.settingsGear.setPosition(settingsX, y);
    this.abilityRow.layout();
    this.placeSpecializationRow();
    this.placeStatsRow();
    this.specializationCard.layout();
    this.combatInfoCard.layout();
    this.difficultyDiffCard.layout();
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

  // Слева очки этой партии, справа они же вместе с уже накопленным запасом.
  setScore(run: number, total: number): void {
    this.scoreText.setText(`${shownAmount(run)} / ${shownAmount(total)}`);

    this.layoutStatus();
  }

  setWave(wave: number): void {
    this.wave = wave;
    this.waveText.setText(t().hud.wave(wave));
    this.applyFieldWave(wave);

    this.layoutStatus();
  }

  setCoins(coins: number): void {
    this.coinsText.setText(shownAmount(coins));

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
    this.placeSpecializationRow();
  }

  // Знаки сборки стоят в той же строке, сразу после числа монет.
  private placeSpecializationRow(): void {
    if (!this.specializationRow) {
      return;
    }
    const gap = 32;
    const x = this.coinsText.x + this.coinsText.width + gap;
    const y = this.statusY - specializationIconSize / 2;
    this.specializationRow.layout(x, y);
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
    this.setCombatInfo({
      ...this.combatInfo,
      damage,
      blastRadius,
      pierceChance,
      fireDelayMs,
      flightMs,
      coins: coinBonus,
      points: pointBonus,
    });
  }

  // Готовые числа партии. HUD только рисует урон и окно вкладок.
  setCombatInfo(stats: Omit<CombatInfoStats, 'hp' | 'autoFire' | 'autoAimOwned' | 'autoAim' | 'autoShopOwned' | 'autoShop'>): void {
    this.combatInfo = {
      ...stats,
      hp: this.maxHp,
      autoFire: this.abilityRow?.autoFire.enabled ?? false,
      autoAimOwned: this.abilityRow?.autoAim.owned ?? false,
      autoAim: this.abilityRow?.autoAim.enabled ?? false,
      autoShopOwned: this.abilityRow?.autoShop.owned ?? false,
      autoShop: this.abilityRow?.autoShop.enabled ?? false,
    };
    this.tankStatsReady = true;
    this.paintTankStats();
  }

  // Ряд после монет. Пустая сборка ряд не рисует.
  setSpecializations(owned: readonly OwnedSpecialization[], base?: TankShotBase): void {
    this.ownedSpecializations = owned.map((slot) => ({ id: slot.id, rank: slot.rank }));
    if (base) {
      this.shotBase = base;
    }
    this.specializationRow.setSlots(this.ownedSpecializations);
    this.paintBuildCard();
    if (this.ownedSpecializations.length === 0) {
      this.closeBuildCard();
    }
  }

  onBuildCard(request: (open: boolean) => void): void {
    this.specializationCard.onChange(request);
  }

  buildCardOpen(): boolean {
    return this.specializationCard.isOpen();
  }

  closeBuildCard(): void {
    this.specializationCard.setOpen(false);
  }

  toggleBuildCard(): void {
    if (this.ownedSpecializations.length === 0) {
      return;
    }
    this.hideKeys();
    this.closeCombatInfo();
    this.closeDifficultyDiff();
    this.specializationCard.setOpen(!this.specializationCard.isOpen());
  }

  onCombatInfo(request: (open: boolean) => void): void {
    this.combatInfoCard.onChange(request);
  }

  combatInfoOpen(): boolean {
    return this.combatInfoCard.isOpen();
  }

  closeCombatInfo(): void {
    this.combatInfoCard.setOpen(false);
  }

  toggleCombatInfo(): void {
    this.hideKeys();
    this.closeBuildCard();
    this.closeDifficultyDiff();
    if (this.tankStatsReady) {
      this.paintTankStats();
    }
    this.combatInfoCard.setOpen(!this.combatInfoCard.isOpen());
  }

  onDifficultyDiff(request: (open: boolean) => void): void {
    this.difficultyDiffCard.onChange(request);
  }

  difficultyDiffOpen(): boolean {
    return this.difficultyDiffCard.isOpen();
  }

  closeDifficultyDiff(): void {
    this.difficultyDiffCard.setOpen(false);
  }

  toggleDifficultyDiff(): void {
    this.hideKeys();
    this.closeBuildCard();
    this.closeCombatInfo();
    if (this.difficultyDiffCard.isOpen()) {
      this.closeDifficultyDiff();
      return;
    }
    const view = difficultyDiffView();
    this.difficultyDiffCard.show(view.title, view.body);
  }

  // Подпись стоит слева от названия, на той же линии ленты.
  private placeDifficulty(): void {
    this.difficultyText.setText(difficultyName());
    this.difficultyText.setPosition(this.title.x - this.title.width / 2 - 16, 677);
  }

  private paintBuildCard(): void {
    this.specializationCard.setView(specializationBuildView(this.ownedSpecializations, this.shotBase));
  }

  setAutoFire(owned: boolean, enabled: boolean): void {
    const toggle = this.abilityRow.autoFire;
    toggle.set(owned, enabled);
    if (this.tankStatsReady) {
      this.paintTankStats();
    }
  }

  private paintTankStats(): void {
    this.combatInfo = {
      ...this.combatInfo,
      hp: this.maxHp,
      autoFire: this.abilityRow.autoFire.enabled,
      autoAimOwned: this.abilityRow.autoAim.owned,
      autoAim: this.abilityRow.autoAim.enabled,
      autoShopOwned: this.abilityRow.autoShop.owned,
      autoShop: this.abilityRow.autoShop.enabled,
    };
    this.tankStatsText.setText(t().hud.stats(shownDamage(this.combatInfo.damage)));
    this.placeStatsRow();
    this.combatInfoCard.setView(combatInfoView(this.combatInfo));
  }

  // Иконка стоит сразу после значения урона.
  private placeStatsRow(): void {
    if (!this.infoPlate) {
      return;
    }
    const x = 28 + this.tankStatsText.width + 12;
    const y = this.tankStatsText.y;
    this.infoPlate.setPosition(x + 12, y);
    this.infoFace.setPosition(x + 12, y);
    this.infoMark.setPosition(x + 12, y);
    this.statsPlate.setPosition(x + 40, y);
    this.statsFace.setPosition(x + 40, y);
  }

  private drawInfoMark(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0xc4a15a, 1);
    g.fillCircle(0, 0, 11);
    g.fillStyle(0x1a1814, 1);
    g.fillCircle(0, 0, 8);
  }

  private drawStatsMark(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0xc4a15a, 1);
    g.fillCircle(0, 0, 11);
    g.fillStyle(0x1a1814, 1);
    g.fillCircle(0, 0, 8);
    g.fillStyle(0xf0d56a, 1);
    g.fillRect(-6, 1, 3, 5);
    g.fillRect(-1, -2, 3, 8);
    g.fillRect(4, -5, 3, 11);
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
    this.specializationCard.applyLanguage(specializationBuildView(this.ownedSpecializations, this.shotBase));
    this.combatInfoCard.applyLanguage(combatInfoView(this.combatInfo));
    this.placeDifficulty();
    if (this.difficultyDiffCard.isOpen()) {
      const view = difficultyDiffView();
      this.difficultyDiffCard.show(view.title, view.body);
    }
    if (this.bannerLive && this.waveBanner.alpha > 0.05) {
      this.paintWaveBanner(this.bannerWave, this.bannerBoss, this.bannerTitle);
    }
  }

  onHasteCycle?(cycle: () => void): void;

  onPause(request: () => void): void {
    this.pauseRequest = request;
  }

  onResume(request: () => void): void {
    this.pauseScreen.onResume(request);
  }

  onSettings(request: () => void): void {
    this.settingsRequest = request;
  }

  onStats(request: () => void): void {
    this.statsRequest = request;
  }

  // Демо прячет иконку: наследник зовёт это после конструктора базы.
  protected hideLiveStatsIcon(): void {
    this.statsHidden = true;
    this.statsPlate.setVisible(false).disableInteractive();
    this.statsFace.setVisible(false);
  }

  protected hideDifficultyBadge(): void {
    this.difficultyHidden = true;
    this.difficultyText.setVisible(false).disableInteractive();
  }

  setPaused(paused: boolean): void {
    this.pauseScreen.setPaused(paused);
    if (paused) {
      this.hideKeys();
      this.closeBuildCard();
      this.closeCombatInfo();
      this.closeDifficultyDiff();
    }
  }

  // Экран поражения лежит выше списка. Пока окно открыто, его затемнение перехватывало бы клики магазина.
  hideKeys(): void {
    this.keys.setKeysOpen(false);
  }

  setHaste?(multiplier: number): void;

  // Справка перекрывает всё поле. Скрытые иконки оставляют его доступным для выстрела.
  coversPointer(pointer: Phaser.Input.Pointer): boolean {
    return this.pauseScreen.visible
      || this.keys.coversPointer(pointer)
      || this.specializationCard.coversPointer(pointer)
      || this.combatInfoCard.coversPointer(pointer)
      || this.difficultyDiffCard.coversPointer()
      || (!this.difficultyHidden && covers(this.difficultyText, pointer))
      || this.specializationRow.covers(pointer)
      || covers(this.infoPlate, pointer)
      || (!this.statsHidden && covers(this.statsPlate, pointer))
      || this.plates.some(plate => covers(plate, pointer))
      || this.abilityRow.coversPointer(pointer);
  }

  setMaxHp(maxHp: number): void {
    this.maxHp = maxHp;
    if (this.tankStatsReady) {
      this.paintTankStats();
    }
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
    this.waveBanner.setFontSize(title ? 40 : 56);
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
    const name = boss
      ? (title ? copy.bossNamed(title) : copy.boss)
      : (title ? copy.bannerNamed(wave, title) : copy.bannerWave(wave));
    this.waveBanner.setText(name);
  }

  protected controlHints(): readonly KeyLine[] {
    const keys = t().keys;
    return [keys.aim, keys.fire, keys.pause, ...this.abilityRow.controlHints()];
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
