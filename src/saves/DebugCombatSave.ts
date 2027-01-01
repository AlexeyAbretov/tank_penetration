// Дебаг-партия. Тот же формат, что у обычной, но свой ключ в localStorage.
// Пустая запись уже с купленными постройками и способностями.
// Монеты за них не списываются: магазин просто поднимает флаги через restore.
// Этот пустой прогон не считается сохранением: «Продолжить» смотрит hasStoredRun().

import { ENEMY_HASTE } from '@/gameConfig';
import { TankDebugBaseHp } from '@/entities/tank/TankDebugBaseHp';
import { emptySpecializationSave } from '@/specializations/specializationBuild';
import { CombatSave, type SavedRun } from './CombatSave';

const DEBUG_KEY = 'tank-penetration-combat:debug';

export class DebugCombatSave extends CombatSave {
  protected override readonly maxHaste = ENEMY_HASTE.max;

  protected override parseRun(value: Record<string, unknown>): SavedRun | null {
    const saved = super.parseRun(value);
    if (saved && typeof value.waveLikeGame === 'boolean') {
      saved.waveLikeGame = value.waveLikeGame;
    }
    return saved;
  }

  // При продолжении старой дебаг-партии тестовые покупки доступны с первого кадра.
  override load(): SavedRun | null {
    const saved = super.load();
    if (saved) {
      saved.shop.mines = true;
      saved.shop.nuclear = true;
      saved.shop.laser = true;
      saved.shop.flame = true;
      saved.shop.salvo = true;
      saved.shop.ion = true;
      saved.shop.wall = true;
      saved.shop.bomber = true;
      saved.shop.push = true;
      saved.shop.napalm = true;
    }
    return saved;
  }

  protected storageKey(): string {
    return DEBUG_KEY + ':' + this.slot;
  }

  protected hpMax(): number {
    return TankDebugBaseHp.max;
  }

  protected emptyRun(): SavedRun {
    return {
      version: 1,
      score: 0,
      coins: 0,
      hp: TankDebugBaseHp.currentOf(),
      haste: 1,
      artilleryCooldownMs: 0,
      minesCooldownMs: 0,
      nuclearCooldownMs: 0,
      ionCooldownMs: 0,
      wallCooldownMs: 0,
      bomberCooldownMs: 0,
      empCooldownMs: 0,
      pushCooldownMs: 0,
      napalmCooldownMs: 0,
      flameCooldownMs: 0,
      flameWall: null,
      plantedMines: [],
      wave: 1,
      phase: 'combat',
      spawned: 0,
      enemies: [],
      shop: {
        blast: 0,
        damage: 0,
        fireRate: 0,
        flight: 0,
        knockback: 0,
        aimSpeed: 0,
        wire: true,
        machineGun: true,
        laser: true,
        flame: true,
        salvo: true,
        artillery: true,
        artilleryCooldown: 0,
        ion: true,
        ionCooldown: 0,
        ionSweep: 0,
        mines: true,
        minesCooldown: 0,
        nuclear: true,
        nuclearCooldown: 0,
        wall: true,
        wallDuration: 0,
        wallCooldown: 0,
        mgDamage: 0,
        mgFireRate: 0,
        mgFlight: 0,
        wireDamage: 0,
        flameDamage: 0,
        salvoDamage: 0,
        artilleryDamage: 0,
        ionDamage: 0,
        minesDamage: 0,
        bomber: true,
        bomberCooldown: 0,
        bomberDamage: 0,
        emp: true,
        empCooldown: 0,
        empStun: 0,
        push: true,
        napalm: true,
        pushCooldown: 0,
        napalmCooldown: 0,
        napalmDuration: 0,
        napalmDamage: 0,
      },
      ...emptySpecializationSave(),
    };
  }
}
