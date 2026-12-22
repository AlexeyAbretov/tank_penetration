// Сборка одной партии: два слота и открытый выбор. Пустой слот — специализации нет.
import {
  MAX_SPECIALIZATION_RANK,
  MIN_SPECIALIZATION_RANK,
  SPECIALIZATION_SLOT_COUNT,
  isSpecializationId,
  isSpecializationRank,
  type SpecializationId,
  type SpecializationRank,
} from './specializationIds';
import {
  compatible,
  nextRank,
  remainingCompatible,
  type OwnedSpecialization,
  type SpecializationOffer,
} from './specializationRules';

export type SpecializationSlotSave = OwnedSpecialization | null;

export type SpecializationSave = {
  specializations: [SpecializationSlotSave, SpecializationSlotSave];
  specializationChoice: SpecializationOffer | null;
};

export function emptySpecializationSave(): SpecializationSave {
  return {
    specializations: [null, null],
    specializationChoice: null,
  };
}

export class SpecializationBuild {
  private slots: [SpecializationSlotSave, SpecializationSlotSave] = [null, null];
  private choice: SpecializationOffer | null = null;

  owned(): OwnedSpecialization[] {
    return this.slots.filter((slot): slot is OwnedSpecialization => slot !== null);
  }

  pending(): SpecializationOffer | null {
    return copyChoice(this.choice);
  }

  // Открытый выбор пишется сразу: перезагрузка должна вернуть те же карточки.
  openChoice(offer: SpecializationOffer): void {
    this.choice = copyChoice(offer);
  }

  clearChoice(): void {
    this.choice = null;
  }

  // Клик по карточке занимает слот или поднимает ранг. Чужая карточка сборку не меняет.
  choose(id: SpecializationId): boolean {
    if (!this.choice) {
      return false;
    }
    if (this.choice.kind === 'pick') {
      if (!this.choice.ids.includes(id)) {
        return false;
      }
      const empty = this.slots[0] === null ? 0 : this.slots[1] === null ? 1 : null;
      if (empty === null) {
        return false;
      }
      this.slots[empty] = { id, rank: MIN_SPECIALIZATION_RANK };
      this.choice = null;
      return true;
    }
    const card = this.choice.cards.find((entry) => entry.id === id);
    if (!card) {
      return false;
    }
    const index = this.slots.findIndex((slot) => slot?.id === id);
    const slot = index >= 0 ? this.slots[index] : null;
    if (!slot || slot.rank !== card.rank) {
      return false;
    }
    this.slots[index] = { id, rank: card.nextRank };
    this.choice = null;
    return true;
  }

  capture(): SpecializationSave {
    return {
      specializations: [copySlot(this.slots[0]), copySlot(this.slots[1])],
      specializationChoice: copyChoice(this.choice),
    };
  }

  restore(saved: SpecializationSave): void {
    const parsed = readSpecializationSave(saved.specializations, saved.specializationChoice);
    this.slots = parsed.specializations;
    this.choice = parsed.specializationChoice;
  }

  // Сброс обоих слотов. Открытый выбор без сборки больше не к чему привязать.
  reset(): void {
    this.slots = [null, null];
    this.choice = null;
  }
}

// Старая запись без полей — пустая сборка. Битый слот или чужой выбор отбрасываем, партию не стираем.
export function readSpecializationSave(
  slotsValue: unknown,
  choiceValue: unknown,
): SpecializationSave {
  const specializations = readSlots(slotsValue);
  return {
    specializations,
    specializationChoice: readChoice(choiceValue, ownedOf(specializations)),
  };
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

function readChoice(value: unknown, owned: readonly OwnedSpecialization[]): SpecializationOffer | null {
  if (!isRecord(value) || typeof value.kind !== 'string') {
    return null;
  }
  if (value.kind === 'pick') {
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
  const allowed = new Set(remainingCompatible(owned));
  const ids: SpecializationId[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !isSpecializationId(entry) || ids.includes(entry) || !allowed.has(entry)) {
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

function copySlot(slot: SpecializationSlotSave): SpecializationSlotSave {
  return slot ? { id: slot.id, rank: slot.rank } : null;
}

function copyChoice(choice: SpecializationOffer | null): SpecializationOffer | null {
  if (!choice) {
    return null;
  }
  if (choice.kind === 'pick') {
    return { kind: 'pick', ids: choice.ids.slice() };
  }
  return {
    kind: 'upgrade',
    cards: choice.cards.map((card) => ({ id: card.id, rank: card.rank, nextRank: card.nextRank })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
