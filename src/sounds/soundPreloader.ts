export const preloadSounds = (scene: Phaser.Scene) => {
      // TRACK_01 — обычные волны. boss — каждая 10-я.
    // tank_shot — хлопок пушки. tank_mg_shot — пулемёт на башне. laserSmall_000 — луч лазера.
    // gunner_shot — пуля врага.
    // bullet_hit_tank — удар этой пули о броню.
    // tank_dead — гибель базы.
    // assault_explosion — штурмовик дошёл до брони.
    // infantry_dead0..1 — крик пехоты, убитой танком. impact0..2 — удар снаряда по врагу.
    // pickup_exposion — гибель пикапа, багги и вертолёта.
    // rocket_shot — пуск ракеты. rocket_hit_tank — её взрыв о броню.
    // rocket_burst — разрыв в воздухе, когда лазер её сбивает. Из середины записи, тишина срезана.
    // artillery_shot — хлопок батареи.
    // artillery_explosion — разрыв снаряда, мины, бомбы, попадания снаряда тяжёлого танка и ударного дрона.
    // nuclear_explosion — взрыв атомной бомбы. Тишина в начале и пустой хвост срезаны.
    // ion_appear — низкий сход сверху: пуск ионного столба и появление вспышки ЭМИ.
    // forceField_000 — раскрытие полусферы ЭМИ и запуск отталкивающей волны.
    // lowFrequency_explosion_000 — удар подошвы.
    // thrusterFire_000 — шипение, пока столб идёт.
    // heavy-tank-boss-engine — гул мотора гусеничной машины: тяжёлый танк, пока корпус жив, САУ, пока она на сцене.
    // heavy-tank-boss-tracks — лязг гусениц, только пока танк едет.
    // drone-carrier-boss — шум винтов дрономатки. Плотный луп, без тишины по краям.
    // btr-engine — гул мотора БТР, пока корпус жив.
    scene.load.audio('music-wave', 'audio/music/TRACK_01.mp3');
    scene.load.audio('music-boss', 'audio/music/boss.mp3');
    scene.load.audio('tank-shot', 'audio/tank/tank_shot.mp3');
    scene.load.audio('tank-mg-shot', 'audio/tank/tank_mg_shot.mp3');
    scene.load.audio('laser-shot', 'audio/defenses/laserSmall_000.ogg');
    scene.load.audio('gunner-shot', 'audio/enemies/gunner_shot.mp3');
    scene.load.audio('bullet-hit-tank', 'audio/tank/bullet_hit_tank.mp3');
    scene.load.audio('tank-dead', 'audio/tank/tank_dead.mp3');
    scene.load.audio('assault-explosion', 'audio/enemies/assault_explosion.mp3');
    scene.load.audio('vehicle-explosion', 'audio/enemies/pickup_exposion.mp3');
    scene.load.audio('infantry-dead-0', 'audio/enemies/infantry_dead0.mp3');
    scene.load.audio('infantry-dead-1', 'audio/enemies/infantry_dead1.mp3');
    scene.load.audio('impact-0', 'audio/tank/impact0.mp3');
    scene.load.audio('impact-1', 'audio/tank/impact1.mp3');
    scene.load.audio('impact-2', 'audio/tank/impact2.mp3');
    scene.load.audio('rocket-shot', 'audio/enemies/rocket_shot.mp3');
    scene.load.audio('rocket-hit-tank', 'audio/enemies/rocket_hit_tank.mp3');
    scene.load.audio('rocket-burst', 'audio/enemies/rocket_burst.mp3');
    scene.load.audio('artillery-shot', 'audio/abilities/artillery_shot.mp3');
    scene.load.audio('boom', 'audio/abilities/artillery_explosion.mp3');
    scene.load.audio('nuclear-explosion', 'audio/abilities/nuclear_explosion.mp3');
    scene.load.audio('descent', 'audio/abilities/ion_appear.ogg');
    scene.load.audio('force-field', 'audio/abilities/forceField_000.ogg');
    scene.load.audio('ion-impact', 'audio/abilities/lowFrequency_explosion_000.ogg');
    scene.load.audio('ion-sweep', 'audio/abilities/thrusterFire_000.ogg');
    scene.load.audio('tracked-engine', 'audio/bosses/heavy-tank-boss-engine.mp3');
    scene.load.audio('heavy-tank-tracks', 'audio/bosses/heavy-tank-boss-tracks.mp3');
    scene.load.audio('drone-carrier-rotor', 'audio/bosses/drone-carrier-boss.wav');
    scene.load.audio('btr-engine', 'audio/bosses/btr-engine.mp3');
};
