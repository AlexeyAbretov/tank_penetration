---
name: game-ability
description: Добавление или изменение способности Tank Penetration, её отката, автоприменения, покупок, горячих клавиш и состояния на HUD.
---

# Способность от покупки до загрузки партии

Начни с [ввода](../../../docs/architecture.md#ввод) и [режимов кадра](../../../docs/architecture.md#кадр). Для изменения существующей способности проследи только затронутые связи.

## Эффект и команды

- В `src/abilities/<id>/` держи параметры и эффект. Базовые классы `BattleAbility` и `AutoAbility` находятся вместе в `src/abilities/BattleAbility.ts`. Для отката сверяйся с `cooldown.ts`. Цели, урон и награды проходят через `CombatSystem`.
- Для нового вида добавь идентификатор и цифру в `abilityIds.ts`, обработчик в набор для `BattleAbilities` в `CombatSystem`, иконку в `src/ui/hud/abilityList.ts` и тексты во всех локалях. Проверь привязку в `RunCommands` и подсказку `keys.ability`.
- В `BattleAbilities.tickOne` для каждой способности сначала идёт шаг эффекта и отката, затем ручной запрос, затем автоприменение. Клик и обе клавиши дают один запрос. Если две способности конкурируют, зафиксируй приоритет явно и проверь одновременную готовность. Перестановка `ABILITY_IDS` меняет и ряд иконок.

## Покупки и состояние

- За монеты проследи `WavePurchases`, `waveOffers`, `waveShopView`, `ShopController` и `ShopSave`. За очки проверь `progressOffers`, `progressShopView`, `ProgressShopController`, `ProgressSave` и применимые постоянные бонусы в `combatBonuses`.
- Для автоприменения сверь `AUTO_APPLY_IDS`, `autoApplyKeys`, `autoPrices`, покупку и отдельный флаг включения. Проверь выключатель в `AbilityRow`, передачу через `RunCommands.applyAuto` и начальные значения в `DebugProgressSave`. Сохрани выбор уже купленного режима при загрузке.
- Остаток отката проходит через `src/saves/abilityCooldowns.ts`, `CombatSave` и `RunSnapshot`. Восстанавливай его после покупок с ограничением по текущей длительности. Отдельно реши, что из эффекта переживает загрузку.

## Примеры для проверки

В `tests/abilities.test.mjs` проверь ручной и автоматический запросы в одном кадре, ожидание условия без расхода отката, магазин волны, паузу и отмену через `clear()`. В магазине отсчёт продолжается, новый запуск ждёт боя. Для витрин, покупки и старой записи смотри `tests/empShop.test.mjs`, `tests/shops.test.mjs`, `tests/hud.test.mjs` и `tests/campaign.test.mjs`. Выбери затронутые главы по [оглавлению](../../../README.md).
