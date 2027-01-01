// Навески танка живут до снятия слота, гибели базы или уничтожения контейнера.
import type Phaser from 'phaser';
import { paintQuiet } from '@/gfx/looks';
import type { SpecializationId } from '@/specializations/specializationIds';
import {
  apBarrelLook,
  apGunBox,
  apMarkBox,
  cassetteGunBox,
  cassetteLook,
  critBarrelLook,
  critBeamAt,
  critBeamBakePx,
  critDesignatorBox,
  critGunBox,
  critLook,
  critMount,
  doubleShotGunBox,
  doubleShotLook,
  gunBox,
  heBarrelLook,
  heGunBox,
  heMarkBox,
  hullBox,
  incendiaryBarrelLook,
  incendiaryCanAt,
  incendiaryCanBox,
  incendiaryGunBox,
  incendiaryLook,
  incendiaryStripeAt,
  incendiaryStripeBox,
  layout,
  shellMarkAt,
  shellMarkLook,
  sticksOut,
  turretBox,
  type PartBox,
} from './tankGeometry';
import { critBeamKey, ensureCritBeam } from './tankTextures';

// Первая доступная труба задаёт и картинку, и границы попадания, и положение дула.
const barrels = [
  { id: 'doubleShot', key: 'tank-double-shot-barrel', look: doubleShotLook, box: doubleShotGunBox },
  { id: 'cassette', key: 'tank-cassette-barrel', look: cassetteLook, box: cassetteGunBox },
  { id: 'he', key: 'tank-he-barrel', look: heBarrelLook, box: heGunBox },
  { id: 'armorPiercing', key: 'tank-ap-barrel', look: apBarrelLook, box: apGunBox },
  { id: 'incendiary', key: 'tank-incendiary-barrel', look: incendiaryBarrelLook, box: incendiaryGunBox },
  { id: 'crit', key: 'tank-crit-barrel', look: critBarrelLook, box: critGunBox },
] as const;

export class TankAttachments {
  private shown?: typeof barrels[number];
  // Картинки навесок. Крит, фугас, бронебойный, зажигательный, двойной выстрел и кассета меняют саму трубу, отдельных спрайтов у ствола нет.
  // Зажигательный ещё держит канистры и полосу на корпусе. Фугас и бронебойный ещё ставят маркировку на башне.
  private readonly lookSprites = new Map<SpecializationId, Phaser.GameObjects.Image[]>();
  // Луч крита. Цель не выбирает и пули не ловит.
  private critBeam?: Phaser.GameObjects.Image;
  // Длина видимого луча. Бой передаёт готовое число до передней грани первой фигуры.
  private critReach = critBeamBakePx();
  // Серый тинт выключенной стрельбы. Новая навеска красится тем же, что корпус.
  private quiet = false;

  constructor(
    private readonly root: Phaser.GameObjects.Container & { readonly shake: { x: number; y: number } },
    private readonly hull: Phaser.GameObjects.Image,
    private readonly aim: Phaser.GameObjects.Container,
    private readonly barrel: Phaser.GameObjects.Container,
    private readonly gun: Phaser.GameObjects.Image,
  ) {}

  private get scene(): Phaser.Scene {
    return this.root.scene;
  }

  get shownGunBox(): PartBox {
    const box = this.shown?.box ?? gunBox;
    return box(this.gun.x, this.gun.y);
  }

  // Дополнительные прямоугольники корпуса. Деталь внутри hullBox сюда не входит.
  get hullHitBoxes(): readonly PartBox[] {
    if (!this.lookSprites.has('incendiary')) {
      return [];
    }
    const hull = hullBox();
    return [incendiaryCanBox(), incendiaryStripeBox()].filter((box) => sticksOut(box, hull));
  }

  // Дополнительные прямоугольники башни. Пуля в такую деталь тоже попадает в танк.
  // Луч крита сюда не входит: он только рисует прицел.
  get turretHitBoxes(): readonly PartBox[] {
    const extra: PartBox[] = [];
    if (this.lookSprites.has('crit')) {
      const mount = this.critMount();
      extra.push(critDesignatorBox(this.gun.x, this.gun.y, mount.along, mount.rise));
    }
    const turret = turretBox();
    if (this.lookSprites.has('he')) {
      const mark = heMarkBox();
      if (sticksOut(mark, turret)) {
        extra.push(mark);
      }
    }
    if (this.lookSprites.has('armorPiercing')) {
      const mark = apMarkBox();
      if (sticksOut(mark, turret)) {
        extra.push(mark);
      }
    }
    return extra;
  }

  beamOrigin(): { x: number; y: number } | null {
    if (!this.critBeam || this.quiet) {
      return null;
    }
    const mount = this.critMount();
    return critBeamAt(this.gun.x, this.gun.y, mount.along, mount.rise);
  }

  // Бой уже посчитал, где луч встречает первую фигуру или край поля. Танк врагов не ищет.
  setCritReach(reachPx: number): void {
    if (ensureCritBeam(this.scene)) {
      this.critBeam?.setTexture(critBeamKey);
    }
    this.critReach = reachPx;
    this.applyCritReach();
  }

  setQuiet(quiet: boolean): void {
    this.quiet = quiet;
    for (const sprites of this.lookSprites.values()) {
      for (const sprite of sprites) {
        paintQuiet(sprite, quiet);
      }
    }
    this.syncLookMounts();
  }

  setLook(ids: readonly SpecializationId[]): void {
    this.syncLookSprites(ids);
    this.syncGunLook(ids);
    this.syncLookMounts();
  }

  // Снимает детали, которых больше нет в списке, и ставит недостающие.
  private syncLookSprites(ids: readonly SpecializationId[]): void {
    for (const [id, sprites] of this.lookSprites) {
      if (!ids.includes(id)) {
        for (const sprite of sprites) {
          sprite.destroy();
        }
        this.lookSprites.delete(id);
        if (id === 'crit') {
          this.clearCritBeam();
        }
      }
    }
    for (const id of ids) {
      if (this.lookSprites.has(id)) {
        continue;
      }
      const sprites = this.mountLook(id);
      if (!sprites.length) {
        continue;
      }
      for (const sprite of sprites) {
        paintQuiet(sprite, this.quiet);
      }
      this.lookSprites.set(id, sprites);
    }
  }

  // Пока картинки специализации нет, навеска на поле не появляется.
  private mountLook(id: SpecializationId): Phaser.GameObjects.Image[] {
    if (id === 'crit') {
      return this.mountCritLook();
    }
    if (id === 'incendiary') {
      return this.mountIncendiaryLook();
    }
    if (id === 'he') {
      return this.mountTurretMark('tank-he-mark');
    }
    if (id === 'armorPiercing') {
      return this.mountTurretMark('tank-ap-mark');
    }
    return [];
  }

  // Маркировка на борту башни. Нет файла — на поле её нет. Ствол рисуется поверх.
  private mountTurretMark(key: string): Phaser.GameObjects.Image[] {
    if (!this.scene.textures.exists(key)) {
      return [];
    }
    const look = shellMarkLook;
    const sprite = this.scene.add.image(0, 0, key);
    sprite.setOrigin(look.originX, look.originY);
    const at = shellMarkAt();
    sprite.setPosition(at.x, at.y);
    this.aim.add(sprite);
    return [sprite];
  }

  // Канистры и полоса на корпусе. Нет файла — эта часть на поле не появляется.
  private mountIncendiaryLook(): Phaser.GameObjects.Image[] {
    const sprites: Phaser.GameObjects.Image[] = [];
    const look = incendiaryLook;
    const afterHull = this.root.getIndex(this.hull) + 1;
    if (this.scene.textures.exists('tank-incendiary-cans')) {
      const cans = this.scene.add.image(0, 0, 'tank-incendiary-cans');
      cans.setOrigin(look.originX, look.originY);
      this.root.addAt(cans, afterHull);
      sprites.push(cans);
    }
    if (this.scene.textures.exists('tank-incendiary-stripe')) {
      const stripe = this.scene.add.image(0, 0, 'tank-incendiary-stripe');
      stripe.setOrigin(look.stripeOriginX, look.stripeOriginY);
      this.root.addAt(stripe, afterHull);
      sprites.push(stripe);
    }
    return sprites;
  }

  private mountCritLook(): Phaser.GameObjects.Image[] {
    if (!this.scene.textures.exists('tank-crit-designator')) {
      return [];
    }
    const look = critLook;
    const sprite = this.scene.add.image(0, 0, 'tank-crit-designator');
    sprite.setOrigin(look.originX, look.originY);
    this.barrel.add(sprite);
    this.mountCritBeam();
    return [sprite];
  }

  private critMount(): { along: number; rise: number } {
    return critMount(this.shown?.id === 'doubleShot', this.shown?.id === 'crit');
  }

  private syncGunLook(ids: readonly SpecializationId[]): void {
    const next = barrels.find(({ id, key }) => ids.includes(id) && this.scene.textures.exists(key));
    if (this.shown !== next) {
      this.gun.setTexture(next?.key ?? 'tank-gun');
      this.shown = next;
    }
    // Пустой кадр не должен оставлять танк без ствола.
    this.gun.setSizeToFrame?.();
    const frame = this.gun.frame;
    if (next && frame && (!frame.cutWidth || !frame.cutHeight)) {
      this.gun.setTexture('tank-gun');
      this.shown = undefined;
      this.gun.setSizeToFrame?.();
    }
    const look = this.shown?.look;
    this.gun.setOrigin(look?.originX ?? layout.gunOriginX, look?.originY ?? layout.gunOriginY);
  }

  // Луч сидит на слое ствола: крутится с башней и едет с тряской.
  private mountCritBeam(): void {
    if (this.critBeam || !this.scene.textures.exists(critBeamKey)) {
      return;
    }
    this.critBeam = this.scene.add.image(0, 0, critBeamKey);
    this.critBeam.setOrigin(0, 0.5);
    // Луч тонкий и крутится с башней: округление вершин снова собрало бы край ступенькой.
    this.critBeam.setVertexRoundMode('off');
    this.barrel.add(this.critBeam);
    this.applyCritReach();
  }

  // Обрезка оставляет начало текстуры: сужение к концу не сжимается вместе с длиной.
  private applyCritReach(): void {
    const beam = this.critBeam;
    if (!beam) {
      return;
    }
    const look = critLook;
    const full = critBeamBakePx();
    const reach = Number.isFinite(this.critReach)
      ? Math.min(full, Math.max(0, this.critReach))
      : full;
    if (reach >= full) {
      beam.setCrop();
      return;
    }
    beam.setCrop(0, 0, reach, look.beamH);
  }

  // Ствол на откате увозит целеуказатель и начало луча. Канистры и полоса едут с корпусом.
  syncLookMounts(): void {
    const gunX = this.gun.x;
    const gunY = this.gun.y;
    const crit = this.lookSprites.get('crit')?.[0];
    if (crit) {
      const mount = this.critMount();
      crit.setPosition(gunX + mount.along, gunY - mount.rise);
    }
    if (this.critBeam) {
      const mount = this.critMount();
      const from = critBeamAt(gunX, gunY, mount.along, mount.rise);
      this.critBeam.setPosition(from.x, from.y);
      // На паузе серый танк луч гасит: зелёная линия иначе спорила бы с тинтом.
      this.critBeam.setVisible(!this.quiet);
    }
    const incendiary = this.lookSprites.get('incendiary');
    if (!incendiary) {
      return;
    }
    const shift = this.root.shake;
    const cans = incendiary.find((sprite) => sprite.texture.key === 'tank-incendiary-cans');
    if (cans) {
      const at = incendiaryCanAt();
      cans.setPosition(at.x + shift.x, at.y + shift.y);
    }
    const stripe = incendiary.find((sprite) => sprite.texture.key === 'tank-incendiary-stripe');
    if (stripe) {
      const at = incendiaryStripeAt();
      stripe.setPosition(at.x + shift.x, at.y + shift.y);
    }
  }

  private clearCritBeam(): void {
    this.critBeam?.destroy();
    this.critBeam = undefined;
    this.critReach = critBeamBakePx();
  }

  destroy(): void {
    this.syncLookSprites([]);
  }
}
