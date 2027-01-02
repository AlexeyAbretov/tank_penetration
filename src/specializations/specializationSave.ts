// Проверка слотов, открытого выбора и волны ответа при чтении партии.
import {
  MAX_SPECIALIZATION_RANK,
  MIN_SPECIALIZATION_RANK,
  SPECIALIZATION_SLOT_COUNT,
  isOfferedSpecializationId,
  isSpecializationId,
  isSpecializationRank,
  type SpecializationId,
  type SpecializationRank,
} from './specializationIds';
import {
  compatible,
  currentOfferPool,
  nextRank,
  offeredCompatible,
  sameOfferPool,
  type OwnedSpecialization,
  type SpecializationOffer,
} from './specializationRules';

export type SpecializationSlotSave = OwnedSpecialization | null;

export type SpecializationSave = {
  specializations: [SpecializationSlotSave, SpecializationSlotSave];
  specializationChoice: SpecializationOffer | null;
  // Пул, из которого собрали открытый выбор. Старая запись без поля читается по самим карточкам.
  specializationPool: SpecializationId[] | null;
  // Волна, на которой выбор уже взят или пропущен. Старая запись без поля ещё не отвечала.
  specializationAnsweredWave: number | null;
};

export function emptySpecializationSave(): SpecializationSave {
  return {
    specializations: [null, null],
    specializationChoice: null,
    specializationPool: null,
    specializationAnsweredWave: null,
  };
}

// Старая запись без полей — пустая сборка. Битый слот, чужой выбор или смена пула отбрасываем, партию не стираем.
export function readSpecializationSave(
  slotsValue: unknown,
  choiceValue: unknown,
  poolValue?: unknown,
  answeredWaveValue?: unknown,
): SpecializationSave {
  const specializations = readSlots(slotsValue);
  const specializationChoice = readChoice(choiceValue, ownedOf(specializations), poolValue);
  return {
    specializations,
    specializationChoice,
    specializationPool: specializationChoice?.kind === 'pick' ? currentOfferPool() : null,
    specializationAnsweredWave: readAnsweredWave(answeredWaveValue),
  };
}

function readAnsweredWave(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 10_000) {
    return null;
  }
  return value;
}

function readSlots(value: unknown): [SpecializationSlotSave, SpecializationSlotSave] {
  const slots: [SpecializationSlotSave, SpecializationSlotSave] = [null, null];
  if (!Array.isArray(value)) {
    return slots;
  }
  for (let index = 0; index < SPECIALIZATION_SLOT_COUNT; index++) {
    slots[index] = readSlot(value[index]);
  }
  if (slots[0] && slots[1] && (slots[0].id === slots[1].id || !compatible(slots[0].id, slots[1].id))) {
    slots[1] = null;
  }
  return slots;
}

function readSlot(value: unknown): SpecializationSlotSave {
  if (!isRecord(value) || typeof value.id !== 'string' || !isSpecializationId(value.id)) {
    return null;
  }
  const rank = readRank(value.rank);
  if (rank === null) {
    return null;
  }
  return { id: value.id, rank };
}

function readRank(value: unknown): SpecializationRank | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const rank = Math.round(value);
  if (rank < MIN_SPECIALIZATION_RANK || rank > MAX_SPECIALIZATION_RANK || !isSpecializationRank(rank)) {
    return null;
  }
  return rank;
}

function readChoice(
  value: unknown,
  owned: readonly OwnedSpecialization[],
  poolValue: unknown,
): SpecializationOffer | null {
  if (!isRecord(value) || typeof value.kind !== 'string') {
    return null;
  }
  if (value.kind === 'pick') {
    // Пул сменился: старые карточки больше не тот набор, который собрала бы текущая игра.
    if (!sameOfferPool(poolValue)) {
      return null;
    }
    return readPick(value.ids, owned);
  }
  if (value.kind === 'upgrade') {
    return readUpgrade(value.cards, owned);
  }
  return null;
}

function readPick(value: unknown, owned: readonly OwnedSpecialization[]): SpecializationOffer | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 3) {
    return null;
  }
  if (owned.length >= SPECIALIZATION_SLOT_COUNT) {
    return null;
  }
  const allowed = new Set(offeredCompatible(owned));
  const ids: SpecializationId[] = [];
  for (const entry of value) {
    if (
      typeof entry !== 'string'
      || !isSpecializationId(entry)
      || !isOfferedSpecializationId(entry)
      || ids.includes(entry)
      || !allowed.has(entry)
    ) {
      return null;
    }
    ids.push(entry);
  }
  return { kind: 'pick', ids };
}

function readUpgrade(value: unknown, owned: readonly OwnedSpecialization[]): SpecializationOffer | null {
  if (!Array.isArray(value) || owned.length < SPECIALIZATION_SLOT_COUNT) {
    return null;
  }
  const expected = owned
    .filter((slot) => slot.rank < MAX_SPECIALIZATION_RANK)
    .map((slot) => ({
      id: slot.id,
      rank: slot.rank,
      nextRank: nextRank(slot.rank),
    }));
  if (expected.length === 0 || value.length !== expected.length) {
    return null;
  }
  const cards: { id: SpecializationId; rank: SpecializationRank; nextRank: SpecializationRank }[] = [];
  for (let index = 0; index < expected.length; index++) {
    const entry = value[index];
    const want = expected[index]!;
    if (!isRecord(entry) || want.nextRank === null) {
      return null;
    }
    const rank = readRank(entry.rank);
    const upgrade = readRank(entry.nextRank);
    if (entry.id !== want.id || rank !== want.rank || upgrade !== want.nextRank) {
      return null;
    }
    cards.push({ id: want.id, rank: want.rank, nextRank: want.nextRank });
  }
  return { kind: 'upgrade', cards };
}

function ownedOf(slots: readonly SpecializationSlotSave[]): OwnedSpecialization[] {
  return slots.filter((slot): slot is OwnedSpecialization => slot !== null);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
