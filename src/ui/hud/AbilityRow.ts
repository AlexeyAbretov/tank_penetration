// Над лентой слева стоят купленные способности, справа — постоянные переключатели.
import Phaser from 'phaser';
import { abilitySlotDigit, AUTO_APPLY_IDS, type AbilityId, type AutoApplyId } from '@/abilities/abilityIds';
import { t, type KeyLine } from '@/locale';
import { preloadTextures } from '@/gfx/textures';
import { cooldownLabel } from '../cooldownLabel';
import { abilityList, type AbilityIconSpec } from './abilityList';
import { AutoAimAbilityIcon } from './icons/AutoAimAbilityIcon';
import { AutoFireAbilityIcon } from './icons/AutoFireAbilityIcon';
import { AutoShopAbilityIcon } from './icons/AutoShopAbilityIcon';
import type { AbilityIcon, AutoApplyBadge, HudFrame } from './hudTypes';
import { covers, nearest } from './hudControls';

const AUTO_POWER_HIT = 16;
// Выключатель автоприменения на ободе: справа и выше центра иконки.
const AUTO_MARK = { x: 15, y: -22 };

type IconCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

// Угол цифры слота. По умолчанию по диагонали от знака автоприменения.
export const ABILITY_KEY_CORNER: IconCorner = 'bottom-left';

const CORNER_SIGN: Record<IconCorner, { x: -1 | 1; y: -1 | 1 }> = {
  'top-left': { x: -1, y: -1 },
  'top-right': { x: 1, y: -1 },
  'bottom-left': { x: -1, y: 1 },
  'bottom-right': { x: 1, y: 1 },
};

function cornerOffset(corner: IconCorner): { x: number; y: number } {
  const sign = CORNER_SIGN[corner];
  return { x: sign.x * Math.abs(AUTO_MARK.x), y: sign.y * Math.abs(AUTO_MARK.y) };
}

function setIconVisible(root: Phaser.GameObjects.Container, visible: boolean): void {
  root.setVisible(visible);
  if (visible) {
    root.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-32, -32, 64, 64),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
  } else {
    root.disableInteractive();
  }
}

class RoundToggle {
  private purchased = false;

  constructor(
    readonly root: Phaser.GameObjects.Container,
    private readonly glow: Phaser.GameObjects.Image,
    private readonly onVisibility: () => void,
    private readonly rowShown: () => boolean,
  ) {}

  onClick(request: () => void): void {
    this.root.on('pointerup', request);
  }

  get owned(): boolean {
    return this.purchased;
  }

  get enabled(): boolean {
    return this.glow.visible;
  }

  set(owned: boolean, enabled: boolean): void {
    this.purchased = owned;
    this.show(this.rowShown());
    this.root.setAlpha(enabled ? 1 : 0.72);
    this.glow.setVisible(enabled);
  }

  // Скрытие ряда не забывает покупку: после показа круг встаёт на прежнее место.
  show(shown: boolean): void {
    const visible = this.purchased && shown;
    if (this.root.visible !== visible) {
      setIconVisible(this.root, visible);
      this.onVisibility();
    }
  }
}

export class AbilityRow {
  static preload(scene: Phaser.Scene): void {
    AutoAimAbilityIcon.preload(scene);
    AutoFireAbilityIcon.preload(scene);
    AutoShopAbilityIcon.preload(scene);

    abilityList.forEach((ability) => {
      preloadTextures(scene, ability.texture, ability.path);
    });
  }

  // Шаг и отступ ряда способностей. Один и тот же слева и справа.
  private readonly skillStep = 88;
  private readonly skillInset = 56;
  private readonly abilities: AbilityIcon[];
  private readonly autoApplies: AutoApplyBadge[];
  private readonly toggles: RoundToggle[] = [];
  readonly autoShop: RoundToggle;
  readonly autoAim: RoundToggle;
  readonly autoFire: RoundToggle;
  // Дебаг прячет весь ряд. Обычная партия оставляет его видимым.
  private rowShown = true;
  // Порядок слотов с боя. Пока его нет, ряд собирается как купленные в порядке списка.
  private ownedOrder: readonly AbilityId[] | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly frame: HudFrame,
    private readonly syncControls: () => void,
  ) {
    for (const ability of abilityList) {
      nearest(scene, ability.texture);
    }
    this.abilities = abilityList.map((spec, index) => this.makeAbility(scene, index, spec));
    this.autoApplies = AUTO_APPLY_IDS.map((id) => this.makeAutoApply(scene, id));
    // Автопокупка остаётся доступной поверх витрины волны (70).
    this.autoShop = this.addToggle(AutoShopAbilityIcon.iconKey, 80);
    this.autoAim = this.addToggle(AutoAimAbilityIcon.iconKey);
    this.autoFire = this.addToggle(AutoFireAbilityIcon.iconKey);
  }

  addToggle(texture: string, depth = 53): RoundToggle {
    const { scene } = this;
    nearest(scene, texture);
    const glyph = scene.add.image(0, 0, texture);
    const glow = scene.add
      .image(0, 0, texture)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.5)
      .setVisible(false);
    const root = scene.add
      .container(0, this.skillY(), [glyph, glow])
      .setDepth(depth)
      .setVisible(false);
    const toggle = new RoundToggle(root, glow, () => this.layout(), () => this.rowShown);
    this.toggles.push(toggle);
    return toggle;
  }

  private skillY(): number {
    return this.frame.bannerY - 48;
  }

  setOwnedOrder(order: readonly AbilityId[]): void {
    this.ownedOrder = order;
    this.layout();
  }

  // Слева купленные удары идут от края вправо. Справа круги — от края влево. Дыр между ними нет.
  layout(): void {
    const y = this.skillY();
    let fromLeft = 0;
    for (const id of this.slotOrder()) {
      const icon = this.ability(id);
      if (!icon?.owned) {
        continue;
      }
      icon.root.setPosition(this.skillInset + fromLeft * this.skillStep, y);
      fromLeft += 1;
    }
    let fromRight = 0;
    for (const { root } of this.toggles) {
      if (root.visible) {
        root.setPosition(this.frame.width - this.skillInset - fromRight * this.skillStep, y);
        fromRight += 1;
      }
    }
    this.placeAutoApplies();
    this.paintSlotKeys();
  }

  onAbility(id: AbilityId, request: () => void): void {
    const icon = this.ability(id);
    if (icon) {
      icon.request = request;
    }
  }

  onAutoApply(id: AutoApplyId, request: () => void): void {
    const badge = this.autoApplyBadge(id);
    if (badge) {
      badge.request = request;
    }
  }

  // Прячет иконки, выключатели автоприменения и правые круги. Покупки при этом не снимаются.
  setShown(shown: boolean): void {
    if (this.rowShown === shown) {
      return;
    }
    this.rowShown = shown;
    for (const icon of this.abilities) {
      setIconVisible(icon.root, shown && icon.owned);
    }
    for (const badge of this.autoApplies) {
      this.paintBadgeVisible(badge, shown && badge.shown);
    }
    for (const toggle of this.toggles) {
      toggle.show(shown);
    }
    this.layout();
  }

  // Выключатель есть, когда автоприменение куплено и сама способность уже стоит на поле.
  setAutoApply(id: AutoApplyId, purchased: boolean, enabled: boolean): void {
    const badge = this.autoApplyBadge(id);
    const ability = this.ability(id);
    if (!badge || !ability) {
      return;
    }
    const shown = purchased && ability.owned;
    const appeared = badge.shown !== shown;
    if (appeared) {
      badge.shown = shown;
    }
    this.paintBadgeVisible(badge, shown && this.rowShown);
    if (!shown || (!appeared && badge.enabled === enabled)) {
      return;
    }
    badge.enabled = enabled;
    this.paintAutoApply(badge);
  }

  coversPointer(pointer: Phaser.Input.Pointer): boolean {
    return this.toggles.some(({ root }) => covers(root, pointer))
      || this.coversAutoApply(pointer)
      || this.abilities.some(({ root }) => covers(root, pointer));
  }

  // Круг шире штриха: в край дуги тоже надо попадать.
  private coversAutoApply(pointer: Phaser.Input.Pointer): boolean {
    return this.autoApplies.some((badge) => {
      if (!badge.root.visible) {
        return false;
      }
      const dx = pointer.worldX - badge.root.x;
      const dy = pointer.worldY - badge.root.y;
      return dx * dx + dy * dy <= AUTO_POWER_HIT * AUTO_POWER_HIT;
    });
  }

  setAbility(id: AbilityId, owned: boolean, cooldownMs: number, spanMs?: number): void {
    const icon = this.ability(id);
    if (!icon) {
      return;
    }
    // Полный круг затемнения — текущий откат покупки, а не всегда базовые 3 минуты.
    if (spanMs !== undefined && spanMs > 0) {
      icon.cooldownMs = spanMs;
    }
    this.paintAbility(icon, owned, cooldownMs);
  }

  // У выключателей нет отдельных клавиш. Цифры показываем только для купленных способностей.
  controlHints(): readonly KeyLine[] {
    const { ability } = t().keys;
    return this.slotOrder()
      .filter((id) => this.ability(id)?.owned)
      .flatMap((id, slot) => {
        const digit = abilitySlotDigit(slot);
        return digit === undefined ? [] : [{ key: String(digit), action: ability[id] }];
      });
  }

  private slotOrder(): readonly AbilityId[] {
    if (this.ownedOrder) {
      return this.ownedOrder;
    }
    return this.abilities.filter((icon) => icon.owned).map((icon) => icon.id);
  }

  // Ряд над баннером. Пока круг скрыт, место черновое: купленные соберёт layout.
  private makeAbility(scene: Phaser.Scene, index: number, spec: AbilityIconSpec): AbilityIcon {
    const glyph = scene.add.image(0, 0, spec.texture);
    // Вторая копия в сложении светлит только готовую кнопку. На перезарядке её нет.
    const glow = scene.add.image(0, 0, spec.texture).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setVisible(false);
    const sweep = scene.add.graphics();
    const time = scene.add
      .text(0, 2, '', {
        fontSize: '22px',
        color: '#f3d56a',
        stroke: '#2a0a08',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    const spot = cornerOffset(ABILITY_KEY_CORNER);
    const key = scene.add
      .text(spot.x, spot.y, '', {
        fontSize: '16px',
        color: '#f3d56a',
        stroke: '#2a0a08',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    const root = scene.add
      .container(this.skillInset + index * this.skillStep, this.skillY(), [glyph, glow, sweep, time, key])
      .setDepth(53)
      .setVisible(false);
    const icon: AbilityIcon = {
      id: spec.id,
      root,
      glow,
      sweep,
      time,
      key,
      lit: false,
      owned: false,
      cooldownMs: spec.cooldownMs,
      iconRadius: spec.iconRadius,
    };
    root.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      // Знак питания лежит на ободе. Его клик способность не вызывает.
      if (this.coversAutoApply(pointer)) {
        return;
      }
      icon.request?.();
    });
    return icon;
  }

  private ability(id: AbilityId): AbilityIcon | undefined {
    return this.abilities.find((icon) => icon.id === id);
  }

  private autoApplyBadge(id: AutoApplyId): AutoApplyBadge | undefined {
    return this.autoApplies.find((badge) => badge.id === id);
  }

  // На ободе иконки, сверху справа. Глубина 54: выше способности (53) и ниже магазина волны (70).
  private placeAutoApplies(): void {
    for (const badge of this.autoApplies) {
      const ability = this.ability(badge.id);
      if (!ability) {
        continue;
      }
      badge.root.setPosition(ability.root.x + AUTO_MARK.x, ability.root.y + AUTO_MARK.y);
    }
  }

  // Цифра слота видна, пока способность куплена. Пустой слот подпись не держит.
  private paintSlotKeys(): void {
    const order = this.slotOrder();
    for (const icon of this.abilities) {
      const digit = icon.owned ? abilitySlotDigit(order.indexOf(icon.id)) : undefined;
      const label = digit === undefined ? '' : String(digit);
      if (icon.key.text !== label) {
        icon.key.setText(label);
      }
    }
  }

  private paintBadgeVisible(badge: AutoApplyBadge, visible: boolean): void {
    badge.root.setVisible(visible);
    if (visible) {
      if (!badge.root.input?.enabled) {
        badge.root.setInteractive({
          hitArea: new Phaser.Geom.Circle(0, 0, AUTO_POWER_HIT),
          hitAreaCallback: Phaser.Geom.Circle.Contains,
          useHandCursor: true,
        });
      }
    } else if (badge.root.input?.enabled) {
      badge.root.disableInteractive();
    }
  }

  private makeAutoApply(scene: Phaser.Scene, id: AutoApplyId): AutoApplyBadge {
    const disc = scene.add.graphics();
    const root = scene.add.container(0, 0, [disc]).setDepth(54).setVisible(false);
    const badge: AutoApplyBadge = { id, root, disc, shown: false, enabled: false };
    root.on(
      'pointerup',
      (_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        badge.request?.();
      },
    );
    return badge;
  }

  // Тот же знак питания. Золото — включено, песочный — выключено. Тёмная кромка держит его на траве и на ободе.
  private paintAutoApply(badge: AutoApplyBadge): void {
    const g = badge.disc;
    g.clear();
    this.paintPowerMark(g, 0x2a0a08, 5.4);
    this.paintPowerMark(g, badge.enabled ? 0xf3d56a : 0xc4b49a, 3.2);
  }

  // Дуга с разрывом сверху и черта в этом разрыве. Концы штриха круглые.
  private paintPowerMark(g: Phaser.GameObjects.Graphics, color: number, stroke: number): void {
    const arcR = 7.5;
    const cy = 1;
    const gap = 0.62;
    const start = -Math.PI / 2 + gap;
    const end = -Math.PI / 2 - gap;
    g.lineStyle(stroke, color, 1);
    g.beginPath();
    g.arc(0, cy, arcR, start, end, false);
    g.strokePath();
    g.fillStyle(color, 1);
    g.fillCircle(Math.cos(start) * arcR, cy + Math.sin(start) * arcR, stroke / 2);
    g.fillCircle(Math.cos(end) * arcR, cy + Math.sin(end) * arcR, stroke / 2);
    const stemTop = cy - arcR - 2.2;
    const stemBottom = cy;
    g.fillCircle(0, stemTop, stroke / 2);
    g.fillCircle(0, stemBottom, stroke / 2);
    g.fillRect(-stroke / 2, stemTop, stroke, stemBottom - stemTop);
  }

  private paintAbility(icon: AbilityIcon, owned: boolean, cooldownMs: number): void {
    const visible = owned && this.rowShown;
    if (icon.owned !== owned || icon.root.visible !== visible) {
      icon.owned = owned;
      setIconVisible(icon.root, visible);
      this.layout();
      this.syncControls();
    }
    if (!owned) {
      return;
    }

    const cooling = cooldownMs > 0;
    const lit = !cooling;
    if (icon.lit !== lit) {
      icon.lit = lit;
      icon.glow.setVisible(lit);
    }
    // Дольше минуты три цифры секунд не влезают в кружок, поэтому 3:00.
    const label = cooling ? cooldownLabel(cooldownMs, false, false) : '';
    if (icon.time.text !== label) {
      icon.time.setText(label);
    }

    icon.sweep.clear();
    if (!cooling) {
      return;
    }
    const ratio = Math.min(1, cooldownMs / icon.cooldownMs);
    const radius = icon.iconRadius - 4;
    icon.sweep.fillStyle(0x000000, 0.62);
    if (ratio > 0.98) {
      icon.sweep.fillCircle(0, 0, radius);
      return;
    }
    icon.sweep.slice(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
    icon.sweep.fillPath();
  }
}
