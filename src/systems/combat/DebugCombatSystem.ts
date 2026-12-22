// Дебаг-бой. Те же выстрелы, но двойное нажатие кнопки способности сбрасывает перезарядку.
// Второе нажатие за короткое окно удар не вызывает. После сброса окно пустое.
// Двойной щелчок по РСЗО, огнемёту, лазеру или танку глушит и снова включает их стрельбу.
// Флаг пишется в localStorage: перезагрузка оставляет технику в том же состоянии.
// У танка вместе с пушкой замолкает пулемёт. Щелчок по машине сам выстрел не даёт.

import Phaser from 'phaser';
import type { AbilityId } from '@/abilities/abilityIds';
import { FieldRulerOverlay } from '@/debug/FieldRulerOverlay';
import { GuaranteedCrit } from '@/debug/GuaranteedCrit';
import { HitboxOverlay } from '@/debug/HitboxOverlay';
import { PierceMarkOverlay } from '@/debug/PierceMarkOverlay';
import { ShowGear } from '@/debug/ShowGear';
import { ShowWire } from '@/debug/ShowWire';
import { WeaponQuiet, type QuietWeapon } from '@/debug/WeaponQuiet';
import type { WavePurchases } from '@/shops/wave/WavePurchases';
import { CombatSystem } from './CombatSystem';

const DOUBLE_MS = 400;

type WeaponTap = QuietWeapon;

export class DebugCombatSystem extends CombatSystem {
  private readonly tappedAt: Partial<Record<AbilityId, number>> = {};
  private readonly weaponAt: Record<WeaponTap, number> = {
    tank: -1,
    laser: -1,
    flame: -1,
    salvo: -1,
  };
  // Зажатая кнопка началась на машине: пока её не отпустили, ЛКМ не стреляет.
  private blockShot = false;

  protected override afterConstruct(): void {
    new HitboxOverlay(this.scene, this.enemies, this.shells, () => this.blastRadius());
    new FieldRulerOverlay(this.scene);
    new PierceMarkOverlay(this.scene, this.shells, (shell) => this.shellPierces(shell));
    const onDown = (pointer: Phaser.Input.Pointer): void => {
      this.onWeaponDown(pointer);
    };
    const onUp = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.button === 0) {
        this.blockShot = false;
      }
    };
    this.scene.input.on('pointerdown', onDown);
    this.scene.input.on('pointerup', onUp);
    // Настройки останавливают tick, а скрытие должно сразу убрать машины с поля.
    const paintHidden = (): void => this.paintHiddenPurchases();
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, paintHidden);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.input.off('pointerdown', onDown);
      this.scene.input.off('pointerup', onUp);
      this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, paintHidden);
    });
  }

  override tick(delta: number, allowFire: boolean, autoFire: boolean): void {
    // Бой смотрит на ссылки покупок. На кадр скрытая техника и колючка снимаются,
    // пушка танка остаётся, после шага установки возвращаются на место.
    const shop = this.purchases as WavePurchases;
    const hideGear = !ShowGear.isEnabled;
    const hideWire = !ShowWire.isEnabled;
    const saved = hideGear || hideWire
      ? {
        machineGun: shop.machineGun,
        laser: shop.laser,
        flame: shop.flame,
        salvo: shop.salvo,
        wire: shop.wire,
      }
      : null;
    if (hideGear) {
      shop.machineGun = undefined;
      shop.laser = undefined;
      shop.flame = undefined;
      shop.salvo = undefined;
    }
    if (hideWire) {
      shop.wire = undefined;
    }
    try {
      super.tick(delta, allowFire, autoFire);
    } finally {
      if (saved) {
        if (hideGear) {
          shop.machineGun = saved.machineGun;
          shop.laser = saved.laser;
          shop.flame = saved.flame;
          shop.salvo = saved.salvo;
        }
        if (hideWire) {
          shop.wire = saved.wire;
        }
      }
    }
    this.tank.setQuiet(WeaponQuiet.isQuiet('tank'));
    this.purchases.machineGun?.setQuiet(WeaponQuiet.isQuiet('tank'));
    this.purchases.laser?.setQuiet(WeaponQuiet.isQuiet('laser'));
    this.purchases.flame?.setQuiet(WeaponQuiet.isQuiet('flame'));
    this.purchases.salvo?.setQuiet(WeaponQuiet.isQuiet('salvo'));
    this.paintHiddenPurchases();
  }

  protected override weaponLive(kind: WeaponTap): boolean {
    return !WeaponQuiet.isQuiet(kind);
  }

  // Пока крит не взят, флаг ничего не меняет: иначе проверка без специализации била бы иначе.
  protected override rollCrit(): boolean {
    if (GuaranteedCrit.on && this.critReady()) {
      return true;
    }
    return super.rollCrit();
  }

  private paintHiddenPurchases(): void {
    // wreckGear() уже спрятал разобранные машины. Иначе POST_UPDATE вернул бы живые корпуса на обломки.
    const gear = ShowGear.isEnabled && !this.tank.isDead;
    this.purchases.machineGun?.setVisible(gear);
    this.purchases.laser?.setVisible(gear);
    this.purchases.flame?.setVisible(gear);
    this.purchases.salvo?.setVisible(gear);
    this.purchases.wire?.setVisible(ShowWire.isEnabled);
  }

  protected override handleFireInput(pointer: Phaser.Input.Pointer, autoFire: boolean): void {
    if (this.blockShot && !autoFire) {
      return;
    }
    super.handleFireInput(pointer, autoFire);
  }

  private onWeaponDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0 || this.scene.registry.get('combat') !== true) {
      return;
    }
    if (this.scene.time.paused || this.scene.input.hitTestPointer(pointer).length > 0) {
      return;
    }
    const weapon = this.weaponUnder(pointer.worldX, pointer.worldY);
    if (!weapon) {
      return;
    }
    this.blockShot = true;
    const now = performance.now();
    const last = this.weaponAt[weapon];
    const doubled = last >= 0 && now - last <= DOUBLE_MS;
    this.weaponAt[weapon] = doubled ? -1 : now;
    if (doubled) {
      WeaponQuiet.toggle(weapon);
    }
  }

  // РСЗО выше всех, огнемёт между ней и танком, лазер — под корпусом.
  private weaponUnder(x: number, y: number): WeaponTap | null {
    const salvo = this.purchases.salvo;
    if (salvo?.visible && salvo.containsPoint(x, y)) {
      return 'salvo';
    }
    const flame = this.purchases.flame;
    if (flame?.visible && flame.containsPoint(x, y)) {
      return 'flame';
    }
    if (this.tank.containsPoint(x, y)) {
      return 'tank';
    }
    const laser = this.purchases.laser;
    if (laser?.visible && laser.containsPoint(x, y)) {
      return 'laser';
    }
    return null;
  }

  protected override acceptAbilityRequest(ability: AbilityId): boolean {
    const now = performance.now();
    const last = this.tappedAt[ability];
    const doubled = last !== undefined && now - last <= DOUBLE_MS;
    if (doubled && this.abilities.status(ability).remainingMs > 0) {
      delete this.tappedAt[ability];
      this.abilities.setCooldown(ability, 0);
      return false;
    }
    this.tappedAt[ability] = now;
    return true;
  }
}
