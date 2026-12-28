// Отдельная сборка одного HTML. Обычный vite.config.ts и команды dev, build, preview её не читают.
// Готовый файл лежит в release/tank-penetration.html и открывается двойным кликом:
// браузер не ходит за скриптом, картинками, звуками и шрифтом, потому что они уже внутри страницы.
// npm run build:html:gift — тот же файл, но Vite ставит mode gift, и покупки в обоих магазинах стоят 1.
// Он называется tank-penetration-gift.html.
// npm run build:html:debug — дебаг-партия без адреса ?debug, файл tank-penetration-debug.html.
// Релиз на GitHub прикрепляет все три файла.

import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { packGameFiles } from './vite.packedFiles';
import { resolve } from './vite.shared';

// Пути от public/. Третье поле отмечает ресурсы, которые остаются только в дебаге.
const packedFiles = [
  ['assets/tank/tank-hull.png', 'image/png'],
  ['assets/tank/tank-turret.png', 'image/png'],
  ['assets/tank/tank-gun.png', 'image/png'],
  ['assets/tank/tank-crit-barrel.png', 'image/png'],
  ['assets/tank/tank-crit-designator.png', 'image/png'],
  ['assets/tank/tank-double-shot-barrel.png', 'image/png'],
  ['assets/tank/tank-cassette-barrel.png', 'image/png'],
  ['assets/tank/tank-he-barrel.png', 'image/png'],
  ['assets/tank/tank-ap-barrel.png', 'image/png'],
  ['assets/tank/tank-incendiary-barrel.png', 'image/png'],
  ['assets/tank/tank-incendiary-cans.png', 'image/png'],
  ['assets/tank/tank-incendiary-stripe.png', 'image/png'],
  ['assets/tank/tank-he-mark.png', 'image/png'],
  ['assets/tank/tank-ap-mark.png', 'image/png'],
  ['assets/tank/tank-shell.png', 'image/png'],
  ['assets/tank/tank-shell-crit.png', 'image/png'],
  ['assets/tank/tank-shell-fire.png', 'image/png'],
  ['assets/tank/tank-shell-he.png', 'image/png'],
  ['assets/tank/tank-shell-ap.png', 'image/png'],
  ['assets/tank/tank-shell-cassette.png', 'image/png'],
  ['assets/tank/tank-mg.png', 'image/png'],
  ['assets/tank/tank-wreck.png', 'image/png'],
  ['assets/tank/tank-boom.png', 'image/png'],
  ['assets/defenses/laser/laser-hull.png', 'image/png'],
  ['assets/defenses/laser/laser-turret.png', 'image/png'],
  ['assets/defenses/laser/laser-hull-wreck.png', 'image/png'],
  ['assets/defenses/laser/laser-turret-wreck.png', 'image/png'],
  ['assets/defenses/rocket-salvo/rocket-salvo.png', 'image/png'],
  ['assets/defenses/rocket-salvo/rocket-salvo-wreck.png', 'image/png'],
  ['assets/defenses/flame/flame-hull.png', 'image/png'],
  ['assets/defenses/flame/flame-turret.png', 'image/png'],
  ['assets/defenses/flame/flame-hull-wreck.png', 'image/png'],
  ['assets/defenses/flame/flame-turret-wreck.png', 'image/png'],
  ['assets/defenses/barbed-wire.png', 'image/png'],
  ['assets/fx/flame-patch.png', 'image/png'],
  ['assets/fx/flame-stream.png', 'image/png'],
  ['assets/fx/flame-scorch.png', 'image/png'],
  ['assets/fx/nuke-boom.png', 'image/png'],
  ['assets/fx/artillery-boom.png', 'image/png'],
  ['assets/fx/bomb-boom.png', 'image/png'],
  ['assets/fx/rocket-burst.png', 'image/png'],
  ['assets/fx/heavy-shell-burst.png', 'image/png'],
  ['assets/fx/artillery-crater-0.png', 'image/png'],
  ['assets/fx/artillery-crater-1.png', 'image/png'],
  ['assets/fx/artillery-crater-2.png', 'image/png'],
  ['assets/fx/artillery-crater-3.png', 'image/png'],
  ['assets/abilities/nuclear-bomb.png', 'image/png'],
  ['assets/abilities/mine-body.png', 'image/png'],
  ['assets/abilities/bomber.png', 'image/png'],
  ['assets/abilities/air-bomb.png', 'image/png'],
  ['assets/abilities/ion-beam.png', 'image/png'],
  ['assets/abilities/emp-flash.png', 'image/png'],
  ['assets/abilities/mine-icon.png', 'image/png'],
  ['assets/abilities/artillery-icon.png', 'image/png'],
  ['assets/abilities/bomber-icon.png', 'image/png'],
  ['assets/abilities/ion-icon.png', 'image/png'],
  ['assets/abilities/energy-wall-icon.png', 'image/png'],
  ['assets/abilities/emp-flash-icon.png', 'image/png'],
  ['assets/abilities/push-icon.png', 'image/png'],
  ['assets/abilities/napalm-icon.png', 'image/png'],
  ['assets/abilities/auto-aim-icon.png', 'image/png'],
  ['assets/abilities/auto-fire-icon.png', 'image/png'],
  ['assets/abilities/auto-shop-icon.png', 'image/png'],
  ['assets/abilities/enemy-damage-icon.png', 'image/png', 'debug'],
  ['assets/abilities/nuclear-icon.png', 'image/png'],
  ['assets/field/battlefield.png', 'image/png'],
  ['assets/field/meadow.png', 'image/png'],
  ['assets/field/field-studies.png', 'image/png'],
  ['assets/field/menu-backdrop.png', 'image/png'],
  ['assets/field/banner.png', 'image/png'],
  ['assets/ui/coin-mark.png', 'image/png'],
  ['assets/ui/score-mark.png', 'image/png'],
  ['assets/ui/record-mark.png', 'image/png'],
  ['assets/ui/spec-he.png', 'image/png'],
  ['assets/ui/spec-armor-piercing.png', 'image/png'],
  ['assets/ui/spec-incendiary.png', 'image/png'],
  ['assets/ui/spec-double-shot.png', 'image/png'],
  ['assets/ui/spec-crit.png', 'image/png'],
  ['assets/ui/spec-cassette.png', 'image/png'],
  ['assets/enemies/infantry/infantry-0.png', 'image/png'],
  ['assets/enemies/infantry/infantry-1.png', 'image/png'],
  ['assets/enemies/infantry/infantry-2.png', 'image/png'],
  ['assets/enemies/infantry/infantry-3.png', 'image/png'],
  ['assets/enemies/infantry/infantry-4.png', 'image/png'],
  ['assets/enemies/infantry/infantry-5.png', 'image/png'],
  ['assets/enemies/infantry/infantry-corpse.png', 'image/png'],
  ['assets/enemies/gunner/gunner-0.png', 'image/png'],
  ['assets/enemies/gunner/gunner-1.png', 'image/png'],
  ['assets/enemies/gunner/gunner-2.png', 'image/png'],
  ['assets/enemies/gunner/gunner-3.png', 'image/png'],
  ['assets/enemies/gunner/gunner-4.png', 'image/png'],
  ['assets/enemies/gunner/gunner-5.png', 'image/png'],
  ['assets/enemies/gunner/gunner-aim.png', 'image/png'],
  ['assets/enemies/gunner/gunner-rifle.png', 'image/png'],
  ['assets/enemies/gunner/gunner-corpse.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-0.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-1.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-2.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-3.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-4.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-5.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-aim.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-launcher.png', 'image/png'],
  ['assets/enemies/rocketman/rocketman-corpse.png', 'image/png'],
  ['assets/enemies/super/super-0.png', 'image/png'],
  ['assets/enemies/super/super-1.png', 'image/png'],
  ['assets/enemies/super/super-2.png', 'image/png'],
  ['assets/enemies/super/super-3.png', 'image/png'],
  ['assets/enemies/super/super-4.png', 'image/png'],
  ['assets/enemies/super/super-5.png', 'image/png'],
  ['assets/enemies/super/super-aim.png', 'image/png'],
  ['assets/enemies/super/super-gun.png', 'image/png'],
  ['assets/enemies/super/super-corpse.png', 'image/png'],
  ['assets/enemies/heavy-tank/heavy-tank.png', 'image/png'],
  ['assets/enemies/heavy-tank/heavy-tank-wreck.png', 'image/png'],
  ['assets/enemies/heavy-tank/heavy-tank-gun.png', 'image/png'],
  ['assets/enemies/heavy-tank/heavy-tank-shot.png', 'image/png'],
  ['assets/enemies/heavy-tank/heavy-tank-shell.png', 'image/png'],
  ['assets/enemies/pickup/pickup-0.png', 'image/png'],
  ['assets/enemies/pickup/pickup-1.png', 'image/png'],
  ['assets/enemies/pickup/pickup-2.png', 'image/png'],
  ['assets/enemies/pickup/pickup-3.png', 'image/png'],
  ['assets/enemies/pickup/pickup-4.png', 'image/png'],
  ['assets/enemies/pickup/pickup-5.png', 'image/png'],
  ['assets/enemies/pickup/pickup-aim.png', 'image/png'],
  ['assets/enemies/pickup/pickup-gun.png', 'image/png'],
  ['assets/enemies/pickup/pickup-wreck.png', 'image/png'],
  ['assets/enemies/buggy/buggy-0.png', 'image/png'],
  ['assets/enemies/buggy/buggy-wreck.png', 'image/png'],
  ['assets/enemies/helicopter/helicopter-spin.png', 'image/png'],
  ['assets/enemies/helicopter/helicopter-gun.png', 'image/png'],
  ['assets/enemies/helicopter/helicopter-wreck.png', 'image/png'],
  ['assets/enemies/drone-carrier/drone-carrier.png', 'image/png'],
  ['assets/enemies/drone-carrier/drone-carrier-wreck.png', 'image/png'],
  ['assets/enemies/btr/btr.png', 'image/png'],
  ['assets/enemies/btr/btr-gun.png', 'image/png'],
  ['assets/enemies/btr/btr-wreck.png', 'image/png'],
  ['assets/enemies/howitzer/howitzer.png', 'image/png'],
  ['assets/enemies/howitzer/howitzer-wreck.png', 'image/png'],
  ['assets/enemies/howitzer/howitzer-shell.png', 'image/png'],
  ['assets/enemies/howitzer/howitzer-shot.png', 'image/png'],
  ['assets/enemies/strike-drone/strike-drone.png', 'image/png'],
  ['audio/music/TRACK_01.mp3', 'audio/mpeg'],
  ['audio/music/boss.mp3', 'audio/mpeg'],
  ['audio/tank/tank_shot.mp3', 'audio/mpeg'],
  ['audio/tank/tank_mg_shot.mp3', 'audio/mpeg'],
  ['audio/tank/bullet_hit_tank.mp3', 'audio/mpeg'],
  ['audio/tank/tank_dead.mp3', 'audio/mpeg'],
  ['audio/tank/impact0.mp3', 'audio/mpeg'],
  ['audio/tank/impact1.mp3', 'audio/mpeg'],
  ['audio/tank/impact2.mp3', 'audio/mpeg'],
  ['audio/defenses/laserSmall_000.ogg', 'audio/ogg'],
  ['audio/enemies/gunner_shot.mp3', 'audio/mpeg'],
  ['audio/enemies/assault_explosion.mp3', 'audio/mpeg'],
  ['audio/enemies/pickup_exposion.mp3', 'audio/mpeg'],
  ['audio/enemies/infantry_dead0.mp3', 'audio/mpeg'],
  ['audio/enemies/infantry_dead1.mp3', 'audio/mpeg'],
  ['audio/enemies/rocket_shot.mp3', 'audio/mpeg'],
  ['audio/enemies/rocket_hit_tank.mp3', 'audio/mpeg'],
  ['audio/enemies/rocket_burst.mp3', 'audio/mpeg'],
  ['audio/abilities/ion_appear.ogg', 'audio/ogg'],
  ['audio/abilities/forceField_000.ogg', 'audio/ogg'],
  ['audio/abilities/lowFrequency_explosion_000.ogg', 'audio/ogg'],
  ['audio/abilities/thrusterFire_000.ogg', 'audio/ogg'],
  ['audio/abilities/artillery_shot.mp3', 'audio/mpeg'],
  ['audio/abilities/artillery_explosion.mp3', 'audio/mpeg'],
  ['audio/abilities/nuclear_explosion.mp3', 'audio/mpeg'],
  ['audio/bosses/heavy-tank-boss-engine.mp3', 'audio/mpeg'],
  ['audio/bosses/heavy-tank-boss-tracks.mp3', 'audio/mpeg'],
  ['audio/bosses/drone-carrier-boss.wav', 'audio/wav'],
  ['audio/bosses/btr-engine.mp3', 'audio/mpeg'],
  ['fonts/russo-one-cyrillic.woff2', 'font/woff2'],
  ['fonts/russo-one-latin-ext.woff2', 'font/woff2'],
  ['fonts/russo-one-latin.woff2', 'font/woff2'],
] as const;

// После viteSingleFile в странице уже есть код игры, а лишняя ветка фабрики выпала.
function inlinePackedFiles(debug: boolean): Plugin {
  return {
    name: 'inline-packed-files',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset' || typeof page.source !== 'string') {
        throw new Error('Не найден однофайловый index.html');
      }
      page.source = packGameFiles(page.source, packedFiles, debug);
    },
  };
}

// Live Server ищет в файле первое `</body>` и вставляет перед ним свой <script>.
// В бандле Phaser эта последовательность стоит внутри строки, не в разметке страницы.
// Вставка попадает в середину скрипта, и браузер сообщает Invalid or unexpected token.
// \u003c — тот же символ «<», но букв </body> в тексте скрипта уже нет,
// поэтому сервер доходит до настоящего закрывающего тега.
function keepLiveServerOutOfScript(html: string): string {
  const scriptOpen = '<script>';
  const openAt = html.indexOf(scriptOpen);
  const closeAt = html.lastIndexOf('</script>');
  if (openAt === -1 || closeAt < openAt) {
    return html;
  }

  const jsAt = openAt + scriptOpen.length;
  const js = html.slice(jsAt, closeAt).replace(/<\/body>/gi, (match) => `\\u003c${match.slice(1)}`);
  return html.slice(0, jsAt) + js + html.slice(closeAt);
}

// Vite называет страницу index.html по имени входного файла.
// На релизе нужно другое имя, чтобы скачанный файл было видно среди ассетов.
function nameReleaseHtml(fileName: string, debug: boolean): Plugin {
  return {
    name: 'name-release-html',
    apply: 'build',
    closeBundle() {
      const directory = path.resolve('release');
      const from = path.join(directory, 'index.html');
      if (!fs.existsSync(from)) {
        return;
      }

      const to = path.join(directory, fileName);
      // Повторная сборка не чистит release/, и старый файл на Windows не даёт переименовать.
      if (fs.existsSync(to)) {
        fs.unlinkSync(to);
      }
      fs.renameSync(from, to);

      const html = fs.readFileSync(to, 'utf8');
      // Firefox не выполняет <script type="module"> у файла, открытого двойным кликом:
      // даже вшитый модуль он пытается загрузить по адресу file: и блокирует страницу.
      // Сборка уже один кусок без import, поэтому тег можно сделать обычным скриптом.
      const moduleTag = '<script type="module">';
      const moduleAt = html.indexOf(moduleTag);
      const classic =
        moduleAt === -1
          ? html
          : html.slice(0, moduleAt) + '<script>' + html.slice(moduleAt + moduleTag.length);
      const page = keepLiveServerOutOfScript(classic);
      const scriptOpen = '<script>';
      const scriptAt = page.indexOf(scriptOpen);
      const scriptCloseAt = page.lastIndexOf('</script>');
      const script =
        scriptAt === -1 || scriptCloseAt < scriptAt
          ? ''
          : page.slice(scriptAt + scriptOpen.length, scriptCloseAt);
      const externalScript = /<script\b[^>]*\bsrc=/i.test(page);
      const stillModule = page.includes(moduleTag);
      const googleFont = page.includes('fonts.googleapis.com') || page.includes('fonts.gstatic.com');
      const bodyInsideScript = /<\/body>/i.test(script);

      if (moduleAt === -1 || externalScript || stillModule || googleFont) {
        throw new Error(
          `release/${fileName} содержит модульный или внешний скрипт либо внешний шрифт`,
        );
      }

      if (bodyInsideScript) {
        throw new Error(
          `release/${fileName} содержит </body> внутри скрипта: Live Server вставит туда свой код и сломает страницу`,
        );
      }

      // Чтение настройки при импорте может оставить её в бандле даже без дебаг-партии.
      if (debug && !page.includes('tank-penetration-combat:debug')) {
        throw new Error(`release/${fileName} собран без дебаг-партии`);
      }
      const debugKey = page.match(/tank-penetration-[\w-]+:debug/)?.[0];
      if (!debug && debugKey) {
        throw new Error(`release/${fileName} содержит ключ отладки ${debugKey}`);
      }

      fs.writeFileSync(to, page);
    },
  };
}

export default defineConfig(({ mode }) => {
  const gift = mode === 'gift';
  const debug = mode === 'debug';
  const fileName = debug
    ? 'tank-penetration-debug.html'
    : gift
      ? 'tank-penetration-gift.html'
      : 'tank-penetration.html';

  return {
    // Картинки и музыку читает плагин выше. Копировать public/ рядом с HTML не нужно:
    // иначе релиз был бы папкой, а не одним файлом.
    publicDir: false,
    base: './',
    resolve,
    build: {
      outDir: 'release',
      // Обычная сборка чистит release/. Подарочная и дебаг оставляют соседние файлы на месте.
      emptyOutDir: !gift && !debug,
      target: 'es2022',
    },
    plugins: [
      // Скрипт страницы вшивается в сам HTML. Загрузчик модулей Vite после этого не нужен:
      // ему нечего догружать, а с диска лишний запрос всё равно бы не прошёл.
      viteSingleFile({ removeViteModuleLoader: true }),
      inlinePackedFiles(debug),
      nameReleaseHtml(fileName, debug),
    ],
  };
});
