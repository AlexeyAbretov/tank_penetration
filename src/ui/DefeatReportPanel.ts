// Отчёт партии. Строки уже собраны: окно только рисует шапку, колонки и кнопку.
// Побитый рекорд отмечает медаль 18×27: слово в строку не входит, знак ставит окно.

import Phaser from 'phaser';
import { setTextureFilter } from '@/gfx/textureFilter';
import type { DefeatReportView } from '@/scenes/defeatReportView';
import {
  fieldInk,
  fieldInkStroke,
  fieldPaper,
  paintFieldPlate,
  paintFieldRule,
  paintOrderBar,
} from './militaryDialog';
import {
  REPORT_COL_H,
  reportColumnContentH,
  reportColumnOffset,
  reportLineStep,
} from './defeatReportColumn';

const PANEL_W = 1240;
const PANEL_H = 688;
const TITLE_Y = -312;
const HEADER_Y = -268;
const COL_TOP = -200;
const COL_BOTTOM = COL_TOP + REPORT_COL_H;
const COL_W = 380;
const COL_GAP = 18;
const BUTTON_Y = 312;
const BUTTON_W = 280;
const RECORD_KEY = 'record-mark';
const MEDAL_W = 18;
const MEDAL_H = 27;
const MEDAL_GAP = 4;
const RULE_GAP = 8;
const COL_BELOW_RULE = 14;

export type DefeatReportDelegate = {
  press(): void;
  dismiss(): void;
};

export class DefeatReportPanel {
  readonly container: Phaser.GameObjects.Container;

  private readonly titleText: Phaser.GameObjects.Text;
  private readonly headerText: Phaser.GameObjects.Text;
  private readonly recordRow: Phaser.GameObjects.Container;
  private readonly lastHitText: Phaser.GameObjects.Text;
  private readonly rule: Phaser.GameObjects.Graphics;
  private readonly footerText: Phaser.GameObjects.Text;
  private readonly shopLabel: Phaser.GameObjects.Text;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly columns: Column[];

  // Путь буквальный: singlefile-сборка подменяет его на data:.
  static preload(scene: Phaser.Scene): void {
    if (scene.textures.exists(RECORD_KEY)) {
      return;
    }
    scene.load.image(RECORD_KEY, 'assets/ui/record-mark.png');
  }

  constructor(
    scene: Phaser.Scene,
    private readonly report: DefeatReportDelegate,
    private readonly screen: { width: number; height: number },
  ) {
    this.dim = scene.add.rectangle(0, 0, screen.width, screen.height, 0x000000, 0.62).setInteractive();
    this.dim.on('pointerup', () => {
      if (this.container.visible) {
        this.report.dismiss();
      }
    });
    const panel = scene.add.graphics();
    paintFieldPlate(panel, PANEL_W, PANEL_H);
    this.rule = scene.add.graphics();
    paintFieldRule(this.rule, COL_TOP - COL_BELOW_RULE, PANEL_W / 2 - 36);

    this.titleText = scene.add
      .text(0, TITLE_Y, '', {
        fontSize: '36px',
        color: fieldInk,
        stroke: fieldInkStroke,
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.headerText = scene.add
      .text(0, HEADER_Y, '', {
        fontSize: '16px',
        color: fieldPaper,
        align: 'center',
      })
      .setOrigin(0.5, 0);
    this.recordRow = scene.add.container(0, HEADER_Y);
    this.lastHitText = scene.add
      .text(0, HEADER_Y, '', {
        fontSize: '16px',
        color: fieldPaper,
        align: 'center',
      })
      .setOrigin(0.5, 0);
    this.footerText = scene.add
      .text(0, 248, '', {
        fontSize: '15px',
        color: fieldPaper,
        align: 'center',
      })
      .setOrigin(0.5, 0);

    this.container = scene.add.container(screen.width / 2, screen.height / 2, [
      this.dim,
      panel,
      this.rule,
      this.titleText,
      this.headerText,
      this.recordRow,
      this.lastHitText,
      this.footerText,
    ]);

    const leftX = -COL_W - COL_GAP;
    this.columns = [
      new Column(scene, this.container, leftX, COL_TOP, COL_W, REPORT_COL_H),
      new Column(scene, this.container, 0, COL_TOP, COL_W, REPORT_COL_H),
      new Column(scene, this.container, COL_W + COL_GAP, COL_TOP, COL_W, REPORT_COL_H),
    ];

    const button = scene.add.container(0, BUTTON_Y);
    const face = scene.add.graphics();
    paintOrderBar(face, BUTTON_W, 48);
    this.shopLabel = scene.add.text(0, 0, '', { fontSize: '18px', color: fieldInk }).setOrigin(0.5);
    button.add([face, this.shopLabel]);
    button.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-BUTTON_W / 2, -24, BUTTON_W, 48),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    button.on('pointerup', () => {
      if (this.container.visible) {
        this.report.press();
      }
    });
    this.container.add(button);
    this.container.setDepth(85).setVisible(false);
    this.layout();
  }

  show(view: DefeatReportView): void {
    this.paint(view);
    this.container.setVisible(true);
  }

  hide(): void {
    this.container.setVisible(false);
  }

  isOpen(): boolean {
    return this.container.visible;
  }

  applyLanguage(view: DefeatReportView): void {
    if (this.container.visible) {
      this.paint(view);
    }
  }

  layout(): void {
    this.container.setPosition(this.screen.width / 2, this.screen.height / 2);
    this.dim.setSize(this.screen.width, this.screen.height);
    for (const column of this.columns) {
      column.syncClip();
    }
  }

  private paint(view: DefeatReportView): void {
    this.titleText.setText(view.title);
    this.headerText.setText(view.header.slice(0, 2).join('\n'));
    const tail = view.header.slice(2);
    this.lastHitText.setText(tail.join('\n'));
    this.lastHitText.setVisible(tail.length > 0);
    const rowH = this.paintRecord(view.record);
    let y = HEADER_Y + this.headerText.height;
    this.recordRow.setY(y);
    y += rowH;
    if (tail.length > 0) {
      this.lastHitText.setY(y);
      y += this.lastHitText.height;
    }
    const ruleY = y + RULE_GAP;
    this.rule.clear();
    paintFieldRule(this.rule, ruleY, PANEL_W / 2 - 36);
    const colTop = ruleY + COL_BELOW_RULE;
    const colH = Math.max(80, COL_BOTTOM - colTop);
    for (const column of this.columns) {
      column.place(colTop, colH);
    }
    this.footerText.setText(view.footer.join('\n'));
    this.shopLabel.setText(view.action);
    this.columns[0]?.setLines(view.left);
    this.columns[1]?.setLines(view.middle);
    this.columns[2]?.setLines(view.right);
  }

  // Медаль стоит сразу после той половины, чей рекорд эта партия побила.
  private paintRecord(record: DefeatReportView['record']): number {
    this.recordRow.removeAll(true);
    const scene = this.container.scene;
    if (scene.textures.exists(RECORD_KEY)) {
      setTextureFilter(scene.textures.get(RECORD_KEY), Phaser.Textures.FilterMode.NEAREST);
    }
    const style = { fontSize: '16px', color: fieldPaper };
    const bits: { obj: Phaser.GameObjects.Text | Phaser.GameObjects.Image; w: number; h: number }[] = [];
    const addText = (value: string): void => {
      const text = scene.add.text(0, 0, value, style).setOrigin(0, 0.5);
      bits.push({ obj: text, w: text.width, h: text.height });
      this.recordRow.add(text);
    };
    const addMedal = (): void => {
      if (!scene.textures.exists(RECORD_KEY)) {
        return;
      }
      const medal = scene.add.image(0, 0, RECORD_KEY).setOrigin(0, 0.5);
      medal.setDisplaySize(MEDAL_W, MEDAL_H);
      bits.push({ obj: medal, w: MEDAL_W, h: MEDAL_H });
      this.recordRow.add(medal);
    };
    addText(record.wave);
    if (record.waveMedal) {
      addMedal();
    }
    addText(' · ');
    addText(record.score);
    if (record.scoreMedal) {
      addMedal();
    }
    let total = 0;
    for (let i = 0; i < bits.length; i += 1) {
      total += bits[i]!.w;
      if (i > 0) {
        total += MEDAL_GAP;
      }
    }
    const rowH = bits.reduce((h, bit) => Math.max(h, bit.h), 0);
    let x = -total / 2;
    for (const bit of bits) {
      bit.obj.setPosition(x, rowH / 2);
      x += bit.w + MEDAL_GAP;
    }
    return rowH;
  }
}

class Column {
  private readonly root: Phaser.GameObjects.Container;
  private readonly well: Phaser.GameObjects.Rectangle;
  private readonly body: Phaser.GameObjects.Container;
  private readonly maskShape: Phaser.GameObjects.Graphics | null;
  private offset = 0;
  private contentH = 0;
  private stacked = 0;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    private readonly w: number,
    private h: number,
  ) {
    this.well = scene.add.rectangle(0, this.h / 2, this.w, this.h, 0x12170e);
    this.body = scene.add.container(0, 0);
    // GeometryMask в WebGL ничего не режет: лишние строки рисуются ниже колодца.
    // CustomContext ставит ножницы в пикселях холста. В Canvas колбэк не вызывается,
    // там колонку режет прежняя маска.
    if (scene.game.renderer.type === Phaser.WEBGL) {
      this.maskShape = null;
      this.root = scene.add.customcontext(x, y, [this.well, this.body], (context) => {
        this.clipWebGL(context);
      });
    } else {
      this.root = scene.add.container(x, y, [this.well, this.body]);
      this.maskShape = scene.make.graphics(undefined, false);
      this.body.setMask(this.maskShape.createGeometryMask());
    }
    parent.add(this.root);
    this.well.setInteractive();
    this.well.on('wheel', (_pointer: Phaser.Input.Pointer, _dx: number, dy: number) => {
      this.scroll(dy);
    });
  }

  // Шапка с медалью выше прежней строки: колонка встаёт под черту и укорачивается до низа.
  place(y: number, h: number): void {
    this.h = h;
    this.root.setY(y);
    this.well.setPosition(0, h / 2);
    this.well.setSize(this.w, h);
    this.contentH = reportColumnContentH(this.stacked, h);
    this.offset = reportColumnOffset(this.offset, 0, this.contentH, h);
    this.body.y = -this.offset;
    this.syncClip();
  }

  setLines(lines: readonly string[]): void {
    this.body.removeAll(true);
    const scene = this.root.scene;
    let y = 0;
    for (const line of lines) {
      const text = scene.add
        .text(-this.w / 2 + 12, y, line, {
          fontSize: '15px',
          color: fieldPaper,
          wordWrap: { width: this.w - 24, useAdvancedWrap: true },
        })
        .setOrigin(0, 0);
      this.body.add(text);
      y += reportLineStep(line, text.height);
    }
    this.stacked = y;
    this.contentH = reportColumnContentH(y, this.h);
    this.offset = 0;
    this.body.y = 0;
  }

  // Маска Canvas живёт в мире и сама за контейнером не едет. После сдвига плашки её ставят заново.
  syncClip(): void {
    if (!this.maskShape) {
      return;
    }
    const matrix = this.root.getWorldTransformMatrix();
    const top = matrix.transformPoint(-this.w / 2, 0);
    this.maskShape.clear();
    this.maskShape.fillStyle(0xffffff);
    this.maskShape.fillRect(top.x, top.y, this.w, this.h);
  }

  private clipWebGL(context: Phaser.Renderer.WebGL.DrawingContext): void {
    const camera = this.root.scene.cameras.main;
    const matrix = this.root.getWorldTransformMatrix();
    const top = matrix.transformPoint(-this.w / 2, 0);
    const bottom = matrix.transformPoint(this.w / 2, this.h);
    const zoom = camera.zoom;
    const x = Math.round((top.x - camera.scrollX) * zoom);
    const y = Math.round((top.y - camera.scrollY) * zoom);
    const right = Math.round((bottom.x - camera.scrollX) * zoom);
    const lower = Math.round((bottom.y - camera.scrollY) * zoom);
    context.setScissorEnable(true);
    context.setScissorBox(x, y, Math.max(0, right - x), Math.max(0, lower - y));
  }

  private scroll(dy: number): void {
    this.offset = reportColumnOffset(this.offset, dy * 0.4, this.contentH, this.h);
    this.body.y = -this.offset;
  }
}
