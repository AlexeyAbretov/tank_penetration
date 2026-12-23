// Абзацы карточки справки. Пустая строка в тексте языка отделяет одну механику от другой.
// Карточка растёт вместе с ними и не выходит за поле.

import type Phaser from 'phaser';
import { fieldPaper } from './militaryDialog';

const TITLE_BAND = 108;
const PAD_BOTTOM = 36;
const MIN_H = 560;
const FRAME_PAD = 40;
const PARA_GAP = 14;
const LINE_H = 18;
const LINE_SPACING = 4;
const FALLBACK_CHARS = 52;
const INSET = 36;

export function helpParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function makeHelpParagraph(
  scene: Phaser.Scene,
  text: string,
  wrapWidth: number,
): Phaser.GameObjects.Text {
  const paragraph = scene.add
    .text(0, 0, text, {
      fontSize: '18px',
      color: fieldPaper,
      align: 'left',
      lineSpacing: LINE_SPACING,
      wordWrap: { width: wrapWidth },
    })
    .setOrigin(0, 0);
  paragraph.setText(text);
  return paragraph;
}

export function helpParagraphsHeight(texts: readonly Phaser.GameObjects.Text[]): number {
  if (texts.length === 0) {
    return 0;
  }
  return texts.reduce((sum, text) => sum + paragraphHeight(text), 0) + PARA_GAP * (texts.length - 1);
}

// Абзац начинается у левого поля карточки, а не от её середины.
export function placeHelpParagraphs(
  texts: readonly Phaser.GameObjects.Text[],
  startY: number,
  cardWidth: number,
): void {
  const left = -cardWidth / 2 + INSET;
  let y = startY;
  for (const text of texts) {
    text.setPosition(left, y);
    y += paragraphHeight(text) + PARA_GAP;
  }
}

export function helpCardHeight(bodyHeight: number, frameHeight: number): number {
  const height = Number.isFinite(bodyHeight) ? Math.max(0, bodyHeight) : 0;
  const need = TITLE_BAND + height + PAD_BOTTOM;
  return Math.min(frameHeight - FRAME_PAD, Math.max(MIN_H, need));
}

function paragraphHeight(text: Phaser.GameObjects.Text): number {
  if (Number.isFinite(text.height) && text.height > 0) {
    return text.height;
  }
  const lines = Math.max(1, Math.ceil((text.text?.length ?? 0) / FALLBACK_CHARS));
  return LINE_H * lines + LINE_SPACING * Math.max(0, lines - 1);
}
