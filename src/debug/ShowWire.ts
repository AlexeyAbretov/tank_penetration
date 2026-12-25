// Показ купленной колючки в дебаг-партии. Выключенный флаг прячет полосу и снимает её удержание.
// Двойной щелчок по полосе пишет тот же флаг, что переключатель в настройках.
import { DebugToggle } from './DebugToggle';

export const ShowWire = /* @__PURE__ */ new DebugToggle('tank-penetration-show-wire:debug');
