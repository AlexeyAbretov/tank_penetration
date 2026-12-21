// Размеры поля и состояние иконок на ленте боя.
import type { AbilityId, AutoApplyId } from '@/abilities/abilityIds';

// Размер холста и линия баннера. Сцена передаёт их сама, HUD не читает gameConfig.
export type HudFrame = {
    width: number;
    height: number;
    bannerY: number;
};

// Иконка покупки над баннером: картинка, затемнение перезарядки, цифра секунд и цифра слота.
export type AbilityIcon = {
    id: AbilityId;
    root: Phaser.GameObjects.Container;
    glow: Phaser.GameObjects.Image;
    sweep: Phaser.GameObjects.Graphics;
    time: Phaser.GameObjects.Text;
    key: Phaser.GameObjects.Text;
    lit: boolean;
    owned: boolean;
    cooldownMs: number;
    iconRadius: number;
    request?: () => void;
};

// Знак питания на ободе иконки удара или мин. Покупка в прогрессе, включение — здесь.
export type AutoApplyBadge = {
    id: AutoApplyId;
    root: Phaser.GameObjects.Container;
    disc: Phaser.GameObjects.Graphics;
    shown: boolean;
    enabled: boolean;
    request?: () => void;
};
