# Как устроен код

[Оглавление](../../README.md)

В импортах `@/` означает каталог `src/`. Например, `@/gfx/coinMark` ведёт к `src/gfx/coinMark.ts`, а `@/locale` — к `src/locale/index.ts`. Внутри одного модуля путь отсчитывают от текущего файла.

Сущности и способности подключают по пути к конкретному файлу. Например, для расчёта улучшений артиллерии и ЭМИ магазины и сохранения берут `src/abilities/artillery/artilleryRules.ts` и `src/abilities/emp/empRules.ts`. Отладочный запас здоровья находится в `src/entities/tank/TankDebugBaseHp.ts`.

Законы проекта — в `docs/constitution.md`. Кто за что отвечает — в `docs/architecture.md`. Исходники ниже читают по порядку. В начале файла есть комментарий, зачем он нужен. Дальше комментарии идут по строкам: что делает вызов Phaser и какое правило игры за ним стоит.

1. `index.html` показывает полосу загрузки до первого кадра. `src/main.ts` запускает Phaser, `src/bootScreen.ts` пишет процент очереди `PreloadScene` и снимает полосу, когда предзагрузка создана. Цепочка сцен: `BootScene` → `PreloadScene` → `MainMenuScene` → `GameScene`. Размер холста, подгонка под окно и темп врагов лежат в `src/gameConfig.ts`. Шрифт подключает `src/ui/gameFont.ts` из `public/fonts`, до старта игры.
2. В `src/scenes/` фабрика `GameSceneFactory.ts` выбирает обычный или отладочный профиль. `GameScene.ts` отвечает за переходы и порядок кадра. Картинки и звуки грузит `PreloadScene`.
   - `createRun.ts` при каждом запуске собирает поле, системы, звук и интерфейс партии.
   - `RunCommands.ts` связывает клавиши и кнопки HUD с командами и передаёт иконкам состояние способностей. `DebugRunCommands.ts` добавляет проигрыш и перезапуск волны.
   - `RunWallet.ts` хранит очки и монеты партии. `RunSnapshot.ts` восстанавливает партию и объединяет изменения кадра в одну запись после `updateFrame()`.
3. `src/systems/` — правила боя. Сцена их вызывает, сама почти ничего не рисует.
   - `combat/CombatPort.ts` задаёт, что сцена может запросить у боя. Через `combat/CombatCallbacks.ts` бой сообщает о гибели врага и уроне базе.
   - `combat/CombatSystem.ts` — снаряды танка, пулемёт, лазер, огнемёт, РСЗО, взрывы, проволока, выбор целей и урон от способностей.
   - `CombatSystem.tickShells` проверяет весь путь снаряда танка за кадр. `combat/resolveShellHits.ts` без Phaser вычисляет порядок входа в круги врагов и ударных дронов. Прошивание, урон и взрыв применяет `CombatSystem`.
   - `combat/combatBonuses.ts` собирает постоянные бонусы из прогресса на старте партии. `RunWallet`, бой и магазин волны используют один снимок `CombatBonuses`.
   - `combat/BattleAbilities.ts` принимает команды клавиш и иконок, обновляет способности в порядке иконок и отдаёт `RunCommands` готовые значения для HUD. Ручная команда имеет приоритет перед автоприменением. Для ЭМИ `CombatSystem` выбирает цели в момент импульса.
   - `combat/BurnSystem.ts` хранит горящие цели одного боя и сообщает `CombatSystem`, когда наносить урон. Огонь и дым на цели рисует `BurnEffect` в `src/gfx/flame.ts`.
   - `combat/ProjectileSystem.ts` — пули и ракеты, которые летят в танк. Поглощение отводит патрон без урона. Стоящая стена гасит выстрел на своём крае.
   - `waves/WaveManager.ts` объявляет волну, выпускает врагов через `EnemyWaves` и сообщает о зачистке.
   - `waves/planWave.ts` рассчитывает порядок выхода врагов без Phaser. Для отладочного круга очередь собирает `waves/planDebugWave.ts`.
4. В `src/controllers/` находятся игрок, паузы и часы боя. В `src/shops/` для каждого магазина рядом лежат контроллер, предложения и сборка карточек.
   - `PlayerController` — танк и здоровье базы. `src/entities/tank/TankBaseHp.ts` рассчитывает запас обычной партии по уровню из прогресса, начиная со 100. Магазин очков поднимает запас шагами по 10 до 500. В дебаге `DebugPlayerController` показывает урон над башней.
   - `src/shops/wave/ShopController.ts` списывает монеты между волнами. Уровни, флаги способностей и ссылки на установленную технику лежат в `src/shops/wave/WavePurchases.ts`. Технику после покупки и загрузки ставит `src/shops/wave/installEquipment.ts`.
   - `src/shops/progress/ProgressShopController.ts` списывает очки после поражения. Для карточек и проверки пределов он копирует нужные уровни завершённой партии.
   - Цену, доступность и эффект для карточки и клика считают `src/shops/wave/waveOffers.ts` и `src/shops/progress/progressOffers.ts`. В тех же папках `waveShopView.ts` и `progressShopView.ts` собирают вкладки и карточки. За подписи значений отвечает `src/ui/shops/levelLabel.ts`.
   - `PauseStack` и `ScreenPause` — пауза по `Esc`, кнопке и уходу на другую вкладку. Уход ставит паузу, только если в настройках включён переключатель. Флаг держит `FocusPause`.
   - `BattleClock` управляет физикой, часами, твинами, анимациями, частицами и звуком. Режим выбирает `GameScene.syncMode()`. Правила для каждого окна собраны в [таблице режимов](../architecture.md#кадр).
5. `src/sounds/` — музыка и эффекты. `GameSceneFactory` создаёт общие для меню и боя `MusicVolume` и `EffectsVolume`. Каждый ползунок пишет свой ключ в `localStorage`. При каждом запуске боя сцена через `createAudio` получает новые `BattleMusic` и `BattleEffects`, а при `SHUTDOWN` уничтожает их. На паузе и после гибели базы клипы останавливаются. Взрыв базы доигрывает уже на экране очков.
   - `BattleMusic` выбирает луп обычной волны (`public/audio/TRACK_01.mp3`) или босса (`public/audio/boss.mp3`) по методу `isBossWave` из `EnemyWaves`. При скрытии вкладки или потере фокуса окна музыка останавливается даже при выключенной автопаузе. После возврата она продолжится, если игра не на паузе.
   - `TankShot`, `TankMgShot`, `LaserShot` — пушка, пулемёт башни и луч. Энергетическая стена в момент включения берёт тот же клип, что лазер.
   - `Descent` — низкий сход сверху (`public/audio/ion_appear.ogg`). Его берут пуск ионного столба и появление вспышки ЭМИ.
   - `EmpSpread` — расширение полусферы ЭМИ (`public/audio/forceField_000.ogg`). Играет, когда купол всходит у земли.
   - `IonCannonSounds` — удар подошвы ионного столба в землю и шипение, пока столб идёт. Шипение обрывается, когда ход кончается.
   - `GunnerShot` и `BulletHitTank` — хлопок вражеской пули и удар о броню. Стрелок, пикап, вертолёт, суперсолдат и БТР. Ракета эти звуки не берёт. Багги и ракетный залп вертолёта тоже: у них пуск ракеты. Тяжёлый танк берёт хлопок артиллерии.
   - `HeavyTankSounds` — гул мотора тяжёлого танка, пока корпус жив (`public/audio/heavy-tank-boss-engine.mp3`), и лязг гусениц, только пока он едет (`public/audio/heavy-tank-boss-tracks.mp3`). На рубеже и под ЭМИ гусеницы молчат.
   - `DroneCarrierSounds` — шум винтов дрономатки, пока корпус жив и винты крутятся (`public/audio/drone-carrier-boss.wav`). Две матки делят один клип. Под ЭМИ и после гибели его нет.
   - `BtrSounds` — гул мотора БТР, пока корпус жив (`public/audio/btr-engine.mp3`). На рубеже пулемёта и под ЭМИ он не смолкает. После гибели его нет.
   - `RocketSounds` — пуск ракеты и взрыв о броню. `RocketBurst` — разрыв ракеты, сбитой лазером.
   - `BoomSounds` — хлопок артиллерии и общий разрыв `public/audio/artillery_explosion.mp3`: артиллерия, мины, бомбардировщик, попадание снаряда тяжёлого танка и взрыв ударного дрона.
   - `NuclearExplosion`, `AssaultExplosion`, `VehicleExplosion`, `TankDeath` — атомный взрыв, штурмовик о броню, гибель пикапа, багги, вертолёта, тяжёлого танка, дрономатки и БТР, гибель базы.
   - `ImpactSounds` — удар снаряда и пули пулемёта по врагу, один из трёх файлов `impact0.mp3`, `impact1.mp3`, `impact2.mp3`. Меню создаёт свой экземпляр для проверки громкости и уничтожает его при выходе.
   - `InfantryDeath` — крик пехоты, убитой танком, один из двух файлов. Пикап, багги, вертолёт, тяжёлый танк, дрономатка, БТР и штурмовик, дошедший до базы, этот звук не берут.
   - Общий список и пауза — `BattleEffects`. Каждый звуковой эффект хранит отписку от `EffectsVolume.follow()` до `destroy()`. При `stop()` подписка остаётся.
6. `src/entities/` — то, что стоит на поле.
   - `tank/Tank.ts` — корпус, башня и ствол. В этой же папке лежат `TankBaseHp` и `TankDebugBaseHp`.
   - `enemies/EnemyUnit.ts` — общий предок врагов. Ведёт движение и здоровье. Флаг `outOfCombat` означает, что враг погиб или дошёл до базы. По `mechanical()` выбираются знак оглушения и звук гибели.
   - `AssaultInfantry`, `GunnerInfantry`, `RocketInfantry`, `PickupTruck`, `RocketBuggy`, `Helicopter`, `SuperSoldier`, `HeavyTank`, `DroneCarrier`, `Btr` — виды врагов в `enemies/`.
   - В `enemies/pickup/` класс `PickupTruck` ведёт машину и движение обломков. Функция из `pickupWreck.ts` делит остов на части и создаёт их текстуры. Её передаёт фабрика при создании и восстановлении машины.
   - `RangedEnemy` — общая стрельба для тех, кто доходит до рубежа и встаёт. Суперсолдат, вертолёт и дрономатка этот класс не наследуют: у каждого свой цикл. БТР наследует его и ведёт свой маршрут.
   - `enemies/EnemyFactory.ts` создаёт врага по коду вида из очереди или сохранения и задаёт здоровье. В дебаге `DebugEnemyFactory` подключает `src/debug/EnemyHealthOverlay.ts` для показа здоровья и урона над врагом.
   - `projectiles/EnemyShot.ts` — общий предок вражеских снарядов. В той же папке лежат снаряд тяжёлого танка `HeavyShell` и класс `AirShot`, который считает время полёта ракет и ударных дронов `StrikeDrone`. Ракетчик выпускает `Rocket`, багги и вертолёт — самонаводящуюся `GuidedRocket`.
   - `BarbedWire`, `MachineGun`, `LaserDefense`, `FlameTank`, `RocketSalvo` — покупки на поле.
7. В `src/abilities/` папки семи способностей названы по их идентификаторам. Список и клавиши задаёт `abilityIds.ts`. Команды и состояние способности описаны в `AbilityController.ts`. Общий откат и ожидание автоприменения ведёт `BattleAbility.ts`.
   - В `artillery/` класс `ArtilleryAbility` ведёт залпы, `calculateImpacts.ts` выбирает точки, `ArtilleryEffects` рисует метки и падающие снаряды. В `emp/` класс `EmpAbility` сообщает бою об импульсе, `EmpFlash` рисует луч и полусферу.
   - В `cooldown.ts` лежат общие формулы отката и пределов улучшений семи способностей. Шаги и пределы задаёт каждая способность. У атомного взрыва `NuclearStrike` рассчитывает, сколько улучшений за монеты осталось после покупок за очки.
   - В `mines/` класс `MinesAbility` хранит заряды, в `nuclear/` класс `NuclearAbility` следит за падением бомбы и временем облака. В `ion/` класс `IonAbility` ведёт луч и след, в `wall/` класс `WallAbility` выбирает момент для завесы, в `bomber/` класс `BomberAbility` управляет пролётом и разрывами бомб. Рядом лежат `Mines`, `NuclearStrike`, `IonCannon`, `EnergyWall` и `BomberStrike` с параметрами и эффектами этих способностей.
8. В `src/ui/hud/` класс `GameHud` рисует счёт, волну, монеты, полоску HP и ленту с версией из `package.json`. `abilityList.ts` собирает иконки в порядке `ABILITY_IDS`. Классы иконок лежат в `icons/`, а `src/debug/EnemyDamageDebugAbility.ts` создаёт переключатель урона врагов. Он использует тот же класс `DebugToggle`, что и переключатели хитбоксов, линейки и подписи пробития. Для HUD и витрин время перезарядки форматирует `src/ui/cooldownLabel.ts`. `AbilityRow` ведёт ряд способностей и выключателей, `KeyHelp` — справку по кнопке «?», `PauseScreen` — экран паузы. `GameHud.coversPointer()` проверяет все зоны HUD, включая кнопки и иконку урона из `DebugGameHud`. `src/ui/shops/ShopPanel.ts` и `ProgressShopPanel.ts` — витрины. В дебаге `DebugShopPanel.ts` и `DebugProgressShopPanel.ts` добавляют «+» слева от знака. Досыпку по `M` и «+» делают `DebugShopController` и `DebugProgressShopController`. `src/ui/settings/SettingsPanel.ts` — окно громкости, переключатель паузы при потере фокуса и язык. `src/ui/difficulty/DifficultyPanel.ts` — выбор сложности. Тексты экрана лежат в `src/locale`: у языка свой файл, `index.ts` собирает список.
9. `src/gfx/` — цвета, огонь, воронки, гриб, разрыв авиабомбы, искры и разрез спрайта. `ensureGameTextures.ts` запускает прогрев картинок перед боем. `bake.ts` сохраняет рисунок как текстуру Phaser. `smokePuff.ts` рисует общий клуб дыма для частиц и спрайтов.
10. `src/saves/CombatSave.ts` — запись партии. `src/saves/abilityCooldowns.ts` переносит остатки откатов между `AbilityController` и полями записи `v1`, включая `empCooldownMs`. `ProgressSave` — очки и постоянные уровни. `GameSceneFactory` передаёт меню и бою общую кампанию. В `src/saves/campaignResume.ts` она проверяет доступность «Продолжить» и сбрасывает обе записи после выбора сложности для новой игры. `src/difficulty.ts` — список сложностей и выбранная строка. `src/shops/shopPrice.ts` подменяет любую цену на 1 в сборке `build:html:gift`, иначе множит её этой строкой.

Числа баланса лежат рядом с тем, кто их использует. Состав волны — `planWave.ts` и поле `debutWave` у врага. Выстрел танка — класс `Tank`. Перезарядка и полёт пулемёта — класс `MachineGun`. Разовые цены за монеты — поле `shop` у покупки. Откат и залп артиллерии — `artilleryRules`. Откат и глушение ЭМИ — `empRules`. Цены уровней и авторежимов см. в [карте изменений](../architecture.md#куда-класть-изменение).

Однофайловая сборка хранит список игровых ресурсов `packedFiles` в `vite.singlefile.config.ts`. После сборки кода `vite.packedFiles.ts` сверяет пути по именам и вшивает файлы в HTML. Пометка `'debug'` оставляет ресурс только в отладочном HTML. Иконки оболочек из `public/icons/` исключены из проверки.

Стек: [Phaser 4](https://phaser.io/), TypeScript, Vite. APK для Android собирает Capacitor вокруг той же игры: `capacitor.config.ts`, папка `android`, команда `npm run build:apk`. Exe для Windows — две оболочки вокруг той же сборки без service worker: Electron (`electron/`, `npm run build:electron`) и системный WebView2 (`webview/`, `npm run build:webview`).
