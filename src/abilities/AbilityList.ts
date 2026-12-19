// Загрузка текстур и создание иконок используют один список в игровом порядке.
import { BomberStrike } from "@/entities/BomberStrike";
import { EnergyWall } from "@/entities/EnergyWall";
import { IonCannon } from "@/entities/IonCannon";
import { Mines } from "@/entities/Mines";
import { NuclearStrike } from "@/entities/NuclearStrike";
import { ArtilleryStrikeAbilityConfig, ArtilleryStrikeAbilityIcon } from "./ArtilleryStrikeAbility";
import { EmpFlashAbilityConfig, EmpFlashAbilityIcon } from "./EmpFlashAbility";
import { ABILITY_IDS, type Ability, type AbilityId } from "./Ability.definitions";

const icons = {
    artillery: {
        texture: ArtilleryStrikeAbilityIcon.iconKey,
        cooldownMs: ArtilleryStrikeAbilityConfig.cooldownMs,
        iconRadius: ArtilleryStrikeAbilityIcon.iconRadius,
        path: ArtilleryStrikeAbilityIcon.iconPath,
    },
    mines: {
        texture: Mines.iconKey,
        cooldownMs: Mines.shop.cooldownMs,
        iconRadius: Mines.iconRadius,
        path: Mines.iconPath,
    },
    nuclear: {
        texture: NuclearStrike.iconKey,
        cooldownMs: NuclearStrike.shop.cooldownMs,
        iconRadius: NuclearStrike.iconRadius,
        path: NuclearStrike.iconPath,
    },
    ion: {
        texture: IonCannon.iconKey,
        cooldownMs: IonCannon.shop.cooldownMs,
        iconRadius: IonCannon.iconRadius,
        path: IonCannon.iconPath,
    },
    wall: {
        texture: EnergyWall.iconKey,
        cooldownMs: EnergyWall.shop.cooldownMs,
        iconRadius: EnergyWall.iconRadius,
        path: EnergyWall.iconPath,
    },
    bomber: {
        texture: BomberStrike.iconKey,
        cooldownMs: BomberStrike.shop.cooldownMs,
        iconRadius: BomberStrike.iconRadius,
        path: BomberStrike.iconPath,
    },
    emp: {
        texture: EmpFlashAbilityIcon.iconKey,
        cooldownMs: EmpFlashAbilityConfig.cooldownMs,
        iconRadius: EmpFlashAbilityIcon.iconRadius,
        path: EmpFlashAbilityIcon.iconPath,
    },
} satisfies Record<AbilityId, Omit<Ability, 'id'>>;

export const AbilityList: readonly Ability[] = ABILITY_IDS.map((id) => ({ id, ...icons[id] }));
