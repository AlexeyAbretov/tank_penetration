// Сложность партии. Новая строка списка — новая сложность.
// «Новая игра» записывает выбор. Нет записи — старая партия идёт как стандарт.

import { giftPrice, isDebugRun, isDemoRun } from './gameConfig';

export const DIFFICULTIES = [
  { id: 'rookie', price: 0.8, health: 0.75, damage: 0.6, reward: 1 },
  { id: 'normal', price: 1, health: 1, damage: 1, reward: 1 },
  { id: 'veteran', price: 1.1, health: 1.25, damage: 1.3, reward: 1.25 },
  { id: 'nightmare', price: 1.25, health: 1.5, damage: 1.6, reward: 1.5 },
  { id: 'sandbox', price: null, health: 1, damage: 1, reward: 1 },
] as const;

// Старые партии продолжаются без смены баланса и без ограничения волн.
const LEGACY = [
  { id: 'easy', price: null, health: 1, damage: 1, reward: 1 },
  { id: 'hard', price: 2, health: 2, damage: 2, reward: 1 },
] as const;

// Подписи берут проценты из тех же строк, что бой и магазины.
function badgeOf<T extends string>(row: { id: T; health: number; damage: number; price: number | null; reward: number }) {
  return {
    id: row.id,
    health: Math.round(row.health * 100),
    damage: Math.round(row.damage * 100),
    price: row.price === null ? null : String(giftPrice ?? (Math.round(row.price * 100) + '%')),
    reward: Math.round(row.reward * 100),
  };
}

export const difficultyOptions = DIFFICULTIES.map(badgeOf);

export type DifficultyId = (typeof DIFFICULTIES)[number]['id'];

type Difficulty = (typeof DIFFICULTIES)[number] | (typeof LEGACY)[number];
type StoredId = Difficulty['id'];

// Слот сохранения: текущие ступени и старые «Легко» с «Тяжело».
export type SaveSlotId = StoredId;

export const SAVE_SLOT_IDS: readonly SaveSlotId[] = [...DIFFICULTIES, ...LEGACY].map((row) => row.id);

export const LEGACY_DIFFICULTY_IDS = LEGACY.map((row) => row.id);

// Текущая ступень для подписи. Старые easy и hard тоже отдают свои проценты.
export function difficultyBadge(id: StoredId = activeDifficulty()) {
  return badgeOf(byId.get(id)!);
}

const CAMPAIGN_KEY = 'tank-penetration-difficulty:v1';
const DEBUG_KEY = 'tank-penetration-difficulty:debug';

const byId = new Map<StoredId, Difficulty>([...DIFFICULTIES, ...LEGACY].map(row => [row.id, row]));

let sandbox = false;
let picked: StoredId | null = readStored();

export function difficultyChosen(): boolean {
  return isDemoRun() || sandbox || picked !== null;
}

export function setDifficulty(id: SaveSlotId): void {
  // Демо всегда на «Новичке»: чужой слот и песочница сюда не проходят.
  if (isDemoRun()) {
    sandbox = false;
    picked = 'rookie';
    return;
  }
  selectSandbox(id === 'sandbox');
  if (id === 'sandbox') return;
  picked = id;
  try {
    localStorage.setItem(storageKey(), id);
  } catch {
    // Приватный режим: выбор держится, пока открыта вкладка.
  }
}

// Слот кампании без записи песочницы. Нет ключа — стандарт, выбор ещё не сделан.
export function storedCampaignSlot(): SaveSlotId {
  return isDemoRun() ? 'rookie' : picked ?? 'normal';
}

// Песочница не перезаписывает сложность основной кампании.
export function selectSandbox(active: boolean): void {
  sandbox = isDemoRun() ? false : active;
}

export function isSandbox(): boolean {
  return sandbox;
}

// Текущая строка сложности. Песочница не читает ключ кампании.
export function activeDifficulty(): StoredId {
  if (isDemoRun()) {
    return 'rookie';
  }
  return sandbox ? 'sandbox' : picked ?? 'normal';
}

// До целого не округляем: иначе 125% от 1 снова даёт 1. Сотые снимают двоичный хвост процента.
function scaled(amount: number, scale: number): number {
  if (amount <= 0 || scale === 1) return amount;
  return Math.round(amount * scale * 100) / 100;
}

export function difficultyPrice(amount: number): number {
  const price = current().price;
  return price === null ? 1 : scaled(amount, price);
}

export function difficultyHealth(amount: number): number {
  return scaled(amount, current().health);
}

export function difficultyDamage(amount: number): number {
  return scaled(amount, current().damage);
}

export function difficultyReward(amount: number): number {
  return scaled(amount, current().reward);
}

function current(): Difficulty {
  if (isDemoRun()) {
    return byId.get('rookie')!;
  }
  return byId.get(sandbox ? 'sandbox' : picked ?? 'normal')!;
}

function storageKey(): string {
  return isDebugRun() ? DEBUG_KEY : CAMPAIGN_KEY;
}

function readStored(): StoredId | null {
  // Демо сложность не хранит: ступень задаёт профиль, ключ из хранилища не читается.
  if (isDemoRun()) {
    return 'rookie';
  }
  try {
    const raw = localStorage.getItem(storageKey());
    if (raw !== null && raw !== 'sandbox' && byId.has(raw as StoredId)) {
      return raw as StoredId;
    }
  } catch {
    // Нет хранилища — стандарт, пока игрок не выберет.
  }
  return null;
}
