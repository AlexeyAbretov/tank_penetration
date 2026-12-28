// Эскизы кампании ложатся на исходную поляну после каждой босс-волны.
import Phaser from 'phaser';

const sheet = 'field-studies';
type Patch = [frame: number, x: number, y: number];

// Каждый ряд добавляет детали к предыдущему. Пустой ряд — исходное поле.
const stages: Patch[][] = [
  [],
  [[0, 0, 270], [1, 664, 185]],
  [[2, 768, 266]],
  [[4, 252, 249], [5, 891, 0]],
  [[6, 280, 0], [7, 768, 389]],
  [[9, 494, 0], [10, 780, 105], [20, 512, 400]],
  [[11, 0, 64], [12, 0, 329]],
  [[13, 300, 0], [14, 342, 94]],
  [[15, 329, 354], [16, 799, 251]],
  [[17, 152, 111], [18, 198, 302]],
  [[19, 1260, 147], [1, 407, 138], [10, 624, 293], [17, 601, 140]],
];

export const lastFieldStage = stages.length - 1;

export type FieldStages = NonNullable<ReturnType<typeof createFieldStages>>;

export function preloadFieldStages(scene: Phaser.Scene): void {
  scene.load.spritesheet(sheet, 'assets/field/field-studies.png', {
    frameWidth: 512, frameHeight: 256,
  });
}

// На волнах 1–10 поляна исходная. После босса со следующей волны виден очередной эскиз.
export function campaignFieldStage(wave: number): number {
  if (wave < 1) return 0;
  return Math.min(Math.floor((wave - 1) / 10), lastFieldStage);
}

export function createFieldStages(scene: Phaser.Scene, sandbox: boolean) {
  if (sandbox) return;
  const images: Phaser.GameObjects.Image[] = [];
  let stage = 0;
  let strips = 0;

  const draw = () => {
    for (const image of images) image.destroy();
    images.length = 0;
    const place = (frame: number, x: number, y: number) => {
      images.push(scene.add.image(x, y, sheet, frame).setOrigin(0).setDepth(-0.5));
    };
    for (let row = 1; row <= stage; row++) {
      for (const patch of stages[row]) {
        // Пень и фундамент заменяют обгоревшую крону и пробитую ограду.
        if (stage >= 7 && (patch[0] === 6 || patch[0] === 9)) continue;
        place(...patch);
      }
    }
    // Ствол САУ лежит левее останков БТР, колеи продолжаются до правого края.
    if (stage >= 5) place(21, 1024, 400);
    // На широком поле следы техники доходят до места её выхода.
    for (let i = 0; i < strips; i++) {
      const x = 1280 + i * 512;
      if (stage >= 2) place(3, x, 266);
      if (stage >= 4) place(8, x, 389);
      if (stage >= 5) place(21, x, 400);
    }
  };

  const field = {
    images,
    get stage() { return stage; },
    get previewWave() { return Math.max(1, stage * 10); },
    setStage(next: number) {
      const value = Math.min(Math.max(0, next), lastFieldStage);
      if (value === stage) return;
      stage = value;
      draw();
    },
    setWave(wave: number) {
      field.setStage(campaignFieldStage(wave));
    },
    resize(width: number) {
      const count = Math.max(0, Math.ceil((width - 1280) / 512));
      if (count === strips) return;
      strips = count;
      draw();
    },
    destroy() {
      for (const image of images) image.destroy();
      images.length = 0;
    },
  };

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => field.destroy());
  return field;
}
