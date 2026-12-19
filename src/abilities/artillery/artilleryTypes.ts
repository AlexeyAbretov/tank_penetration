// Отмена снаряда и снятие метки при очистке поля.

export type ArtilleryFlight = {
    cancel(): void;
};

export type ArtilleryMark = {
    clear(): void;
};