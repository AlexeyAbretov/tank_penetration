// Колючая проволока перед танком: две полосы спиралей от верха поля до баннера.
// Вторая сдвинута на полвитка и заполняет просветы первой.
// Пехоту, которая идёт к базе, она не пускает и каждые несколько секунд ранит.

import Phaser, { GameObjects, type Physics, type Scene } from 'phaser';
import { setTextureFilter } from '@/gfx/textureFilter';

type WireBlockTarget = {
  reachesBase: boolean;
  active: boolean;
  outOfCombat: boolean;
  body: Physics.Arcade.Body | Physics.Arcade.StaticBody | null;
};

export class BarbedWire extends GameObjects.Image {
  static readonly textureKey = 'barbed-wire';
  // Сырая полоса. В бою из неё собирается текстура из двух слоёв.
  private static readonly sourceKey = 'barbed-wire-coil';
  // Путь в public/. Строка буквальная: singlefile-сборка подменяет её на data:.
  static readonly imagePath = 'assets/defenses/barbed-wire.png';
  // Сдвиг второго слоя в пикселях исходной полосы: спирали попадают в просветы первой.
  private static readonly coilShift = 84;
  // Повтор тех же спиралей. Второй слой замыкается на него, а не на всю высоту картинки:
  // иначе вверх попадает обрубок нижнего края и там остаётся один виток.
  private static readonly coilPeriod = 169;

  // face — правый край, в него упирается пехота.
  // x — левый край витка: полоса из картинки растянута на высоту поля, ширина равна диаметру спирали.
  static readonly bounds = {
    x: 170,
    face: 232,
    top: 72,
    bottom: 630,
  };

  static readonly shop = {
    cost: 50,
    damage: 1,
    hurtIntervalMs: 3000,
  };

  constructor(scene: Phaser.Scene) {
    const top = BarbedWire.bounds.top;
    const height = BarbedWire.bounds.bottom - top;
    const width = BarbedWire.bounds.face - BarbedWire.bounds.x;
    // Картинка якорится центром, поэтому X — середина между левым краем и линией упора.
    super(
      scene,
      (BarbedWire.bounds.x + BarbedWire.bounds.face) / 2,
      top + height / 2,
      BarbedWire.textureKey,
    );
    scene.add.existing(this);
    this.setDisplaySize(width, height);
    // Выше солдат (10), ниже снарядов (15) и танка (25): фигуры упираются в нити и читаются за ними.
    this.setDepth(13);
  }

  // GameScene зовёт до create.
  static preload(scene: Phaser.Scene): void {
    scene.load.image(this.sourceKey, this.imagePath);
  }

  // В бою полоса — картинка из assets/, наложенная дважды.
  static ensureTextures(scene: Scene): void {
    if (scene.textures.exists(this.textureKey)) {
      setTextureFilter(scene.textures.get(this.textureKey), Phaser.Textures.FilterMode.LINEAR);
      return;
    }
    if (!scene.textures.exists(this.sourceKey)) {
      return;
    }
    const width = BarbedWire.bounds.face - BarbedWire.bounds.x;
    const height = BarbedWire.bounds.bottom - BarbedWire.bounds.top;
    const source = scene.textures.get(this.sourceKey).getSourceImage() as CanvasImageSource;
    const frame = scene.textures.get(this.sourceKey).get();
    const canvas = scene.textures.createCanvas(this.textureKey, width, height);
    if (!canvas) {
      return;
    }
    const scale = height / frame.height;
    const shift = Math.round(BarbedWire.coilShift * scale);
    const period = Math.round(BarbedWire.coilPeriod * scale);
    // Верх PNG срезан. Под строкой характеристик оставляем первую целую дугу
    // смещённого слоя. Контур задан в пикселях исходной полосы.
    const ctx = canvas.context;
    ctx.save();
    ctx.scale(width / frame.width, scale);
    ctx.beginPath();
    ctx.moveTo(0, 55);
    ctx.lineTo(40, 48);
    ctx.bezierCurveTo(90, 28, 180, 28, 230, 48);
    ctx.lineTo(frame.width, 55);
    ctx.lineTo(frame.width, frame.height);
    ctx.lineTo(0, frame.height);
    ctx.closePath();
    ctx.clip();
    ctx.resetTransform();
    ctx.drawImage(source, 0, 0, width, height);
    ctx.drawImage(source, 0, shift, width, height);
    ctx.drawImage(source, 0, shift - period, width, height);
    ctx.restore();
    canvas.refresh();
    setTextureFilter(scene.textures.get(this.textureKey), Phaser.Textures.FilterMode.LINEAR);
  }

  // Полоса от левого края витка до линии упора. Скрытая картинка тот же прямоугольник оставляет.
  containsPoint(x: number, y: number): boolean {
    const box = BarbedWire.bounds;
    return x >= box.x && x <= box.face && y >= box.top && y <= box.bottom;
  }

  // true, если этот юнит идёт к базе и его передний край уже на линии проволоки.
  blocks(unit: WireBlockTarget): boolean {
    if (!unit.reachesBase || !unit.active || unit.outOfCombat) {
      return false;
    }
    const body = unit.body;
    // Масштаб 1.45 оставляет левый край на долю пикселя правее линии упора.
    // Строгое сравнение с face видит касание один кадр, и удары раз в 3 с не повторяются.
    return !!body && body.left <= BarbedWire.bounds.face + 1;
  }
}
