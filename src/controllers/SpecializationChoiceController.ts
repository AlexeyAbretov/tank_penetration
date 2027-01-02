// Ведёт выбор специализации от показа карточек до возврата в бой или магазин.
import { tankLookIds } from '@/entities/tank/tankLook';
import type { ShopController } from '@/shops/wave/ShopController';
import type { SpecializationBuild } from '@/specializations/SpecializationBuild';
import type { SpecializationId } from '@/specializations/specializationIds';
import { offerForOwned, type SpecializationOffer } from '@/specializations/specializationRules';
import type { WaveManager } from '@/systems/waves/WaveManager';
import type { SpecializationChoicePanel } from '@/ui/SpecializationChoicePanel';
import { specializationChoiceView } from '@/ui/specializationChoiceView';
import type { PlayerController } from './PlayerController';

type ChoiceActions = {
  syncMode(): void;
  cancelShopTimers(): void;
  openShopAfterChoice(): void;
};

export class SpecializationChoiceController {
  private stopped = false;

  constructor(
    private readonly panel: SpecializationChoicePanel,
    private readonly build: SpecializationBuild,
    private readonly waves: WaveManager,
    private readonly player: PlayerController,
    private readonly shop: ShopController,
    private readonly save: () => void,
    private readonly actions: ChoiceActions,
    private readonly onChosen: (id: SpecializationId) => void,
  ) {}

  shutdown(): void {
    this.stopped = true;
  }

  isOpen(): boolean {
    return this.panel.isOpen();
  }

  hide(): void {
    this.panel.hide();
  }

  cancel(): void {
    this.hide();
    this.build.clearChoice();
  }

  syncTankLook(): void {
    this.player.tank?.setLook(tankLookIds(this.build.owned()));
  }

  afterWave(): boolean {
    const wave = this.waves.wave;
    const pending = this.build.pending();
    // После загрузки ответ на этой волне уже может быть записан.
    if (!pending && (!this.waves.isBossWave(wave) || this.build.answeredWave() === wave)) {
      return false;
    }
    return this.present(pending ?? this.newOffer());
  }

  restoreCombat(): void {
    // Посреди волны возвращаем только уже открытые в дебаге карточки.
    this.present(this.build.pending());
  }

  openDebug(): void {
    if (this.isOpen() || this.waves.wave < 1) {
      return;
    }
    this.present(this.build.pending() ?? this.newOffer(), true);
  }

  applyLanguage(): void {
    const offer = this.build.pending();
    if (offer && this.isOpen()) {
      this.panel.applyLanguage(specializationChoiceView(offer));
    }
  }

  reset(): void {
    this.build.reset();
    this.hide();
    this.shop.syncTankStats();
    this.syncTankLook();
    this.save();
    if (this.waves.awaitingClear && !this.shop.shopOpen && !this.player.isGameOver) {
      this.actions.openShopAfterChoice();
    } else {
      this.actions.syncMode();
    }
  }

  private newOffer(): SpecializationOffer | null {
    const offer = offerForOwned(this.build.owned(), Math.random);
    if (offer) {
      this.build.openChoice(offer);
      this.save();
    }
    return offer;
  }

  private present(offer: SpecializationOffer | null, dismissShop = false): boolean {
    if (!offer) {
      return false;
    }
    this.actions.cancelShopTimers();
    if (dismissShop) {
      this.shop.dismiss();
    }
    this.panel.open(specializationChoiceView(offer), id => this.answer(id), () => this.answer());
    this.actions.syncMode();
    return true;
  }

  private answer(id?: SpecializationId): void {
    if (this.stopped || !this.isOpen() || (id !== undefined && !this.build.choose(id))) {
      return;
    }
    this.build.markAnswered(this.waves.wave);
    this.hide();
    if (id !== undefined) {
      this.onChosen(id);
      this.shop.syncTankStats();
    }
    this.syncTankLook();
    this.save();
    if (this.waves.awaitingClear) {
      this.actions.openShopAfterChoice();
    } else {
      this.actions.syncMode();
    }
  }
}
