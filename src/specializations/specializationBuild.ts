// Сборка одной партии: два слота и открытый выбор. Пустой слот — специализации нет.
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

export class SpecializationBuild {
  private slots: [SpecializationSlotSave, SpecializationSlotSave] = [null, null];
  private choice: SpecializationOffer | null = null;
  private answeredOnWave: number | null = null;

  owned(): OwnedSpecialization[] {
    return this.slots.filter((slot): slot is OwnedSpecialization => slot !== null);
  }

  pending(): SpecializationOffer | null {
    return copyChoice(this.choice);
  }

  // Открытый выбор пишется сразу: перезагрузка должна вернуть те же карточки, пока пул не сменился.
  openChoice(offer: SpecializationOffer): void {
    this.choice = copyChoice(offer);
  }

  clearChoice(): void {
    this.choice = null;
  }

  answeredWave(): number | null {
    return this.answeredOnWave;
  }

  // Волна уже ответила: слот взят или игрок отказался. Повторно на ней окно не открывается.
  markAnswered(wave: number): void {
    this.answeredOnWave = wave;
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
      specializationPool: this.choice?.kind === 'pick' ? currentOfferPool() : null,
      specializationAnsweredWave: this.answeredOnWave,
    };
  }

  restore(saved: SpecializationSave): void {
    const parsed = readSpecializationSave(
      saved.specializations,
      saved.specializationChoice,
      saved.specializationPool,
      saved.specializationAnsweredWave,
    );
    this.slots = parsed.specializations;
    this.choice = parsed.specializationChoice;
    this.answeredOnWave = parsed.specializationAnsweredWave;
  }

  // Сброс обоих слотов. Открытый выбор без сборки больше не к чему привязать.
  reset(): void {
    this.slots = [null, null];
    this.choice = null;
    this.answeredOnWave = null;
  }

  // Кладёт специализацию в свободный слот без карточки. Занятый слот и запретная пара отказ.
  grant(id: SpecializationId): boolean {
    if (this.owned().some((slot) => slot.id === id)) {
      return false;
    }
    if (!this.owned().every((slot) => compatible(slot.id, id))) {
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

  // Дебаг поднимает ранг уже взятой специализации. Пятый ранг дальше не растёт.
  raise(id: SpecializationId): boolean {
    const index = this.slots.findIndex((slot) => slot?.id === id);
    const slot = index >= 0 ? this.slots[index] : null;
    if (!slot) {
      return false;
    }
    const rank = nextRank(slot.rank);
    if (rank === null) {
      return false;
    }
    this.slots[index] = { id, rank };
    this.choice = null;
    return true;
  }

  raiseOwned(): boolean {
    let raised = false;
    for (const slot of this.owned()) {
      if (this.raise(slot.id)) {
        raised = true;
      }
    }
    return raised;
  }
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
