// Обе витрины показывают десятые доли секунды даже для целой длительности оглушения.

import { t } from '@/locale';

export function stunLabel(ms: number): string {
  return t().time.seconds((ms / 1000).toFixed(1));
}
