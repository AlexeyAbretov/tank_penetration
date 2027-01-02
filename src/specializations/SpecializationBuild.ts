// Два слота специализаций и открытый выбор одной партии.
import { MIN_SPECIALIZATION_RANK, type SpecializationId } from './specializationIds';
import {
  compatible,
  currentOfferPool,
  nextRank,
  type OwnedSpecialization,
  type SpecializationOffer,
} from './specializationRules';
import {
  readSpecializationSave,
  type SpecializationSave,
  type SpecializationSlotSave,
} from './specializationSave';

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

  // Поднимает ранг уже взятой специализации. Пятый ранг дальше не растёт.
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
