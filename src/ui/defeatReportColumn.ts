// Высота строк колонки отчёта и предел её прокрутки. Окно ставит уже измеренный текст.

export const REPORT_COL_H = 430;
export const REPORT_LINE_H = 20;

// Пустая строка — разделитель блоков. Перенос делает строку выше шага в 20 px.
export function reportLineStep(line: string, drawnHeight: number): number {
  if (line === '') {
    return REPORT_LINE_H;
  }
  return Math.max(REPORT_LINE_H, drawnHeight);
}

export function reportStackedHeight(lines: readonly { text: string; height: number }[]): number {
  let y = 0;
  for (const line of lines) {
    y += reportLineStep(line.text, line.height);
  }
  return y;
}

export function reportColumnContentH(stacked: number, viewH: number): number {
  return Math.max(viewH, stacked);
}

export function reportColumnOffset(
  offset: number,
  delta: number,
  contentH: number,
  viewH: number,
): number {
  const max = Math.max(0, contentH - viewH);
  return Math.min(max, Math.max(0, offset + delta));
}
