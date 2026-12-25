// Собирает готовые строки отчёта. Окно эти формулы не считает.

import { ABILITY_IDS, type AbilityId } from '@/abilities/abilityIds';
import { shownAmount } from '@/gfx/damageFloat';
import { t } from '@/locale';
import {
  BASE_HIT_KINDS,
  DAMAGE_SOURCES,
  type DefeatReport,
} from '@/saves/runStatsSave';
import { ENEMY_KINDS } from '@/types/EnemySave';
import type { SaveSlotId } from '@/difficulty';

export type DefeatReportView = {
  title: string;
  header: string[];
  record: {
    wave: string;
    waveMedal: boolean;
    score: string;
    scoreMedal: boolean;
  };
  left: string[];
  middle: string[];
  right: string[];
  footer: string[];
  action: string;
};

const DAMAGE_ABILITIES: readonly AbilityId[] = ['artillery', 'mines', 'nuclear', 'ion', 'bomber', 'napalm'];

export function defeatReportView(report: DefeatReport, live = false): DefeatReportView {
  const copy = t().defeat;
  const text = copy.report;
  const difficulty = t().difficulty.options[report.difficulty as SaveSlotId] ?? report.difficulty;
  const time = fightClock(report.fightMs);
  const header = [
    text.difficulty(difficulty),
    `${text.wave(report.wave)} · ${text.time(time)} · ${text.score(shownAmount(report.score))}`,
  ];
  if (report.lastHit && !report.victory && !report.forfeit) {
    header.push(text.lastHit(text.baseKinds[report.lastHit.source], shownAmount(report.lastHit.amount)));
  }

  const left = [
    text.summary,
    text.wave(report.wave),
    text.cleared(report.clearedWaves),
    text.time(time),
    text.kills(report.kills),
    text.score(shownAmount(report.score)),
    text.coins(shownAmount(report.coins)),
    text.hp(shownAmount(report.hp)),
  ];
  if (report.build.length > 0) {
    left.push('', text.build);
    for (const slot of report.build) {
      left.push(`${t().specialization.names[slot.id]} · ${t().specialization.rank(slot.rank)}`);
    }
  }
  const kinds = ENEMY_KINDS.filter((kind) => report.killsByKind[kind] > 0);
  if (kinds.length > 0) {
    left.push('', text.killsByKind);
    for (const kind of kinds) {
      left.push(`${text.kinds[kind]}: ${report.killsByKind[kind]}`);
    }
  }

  const damageTotal = DAMAGE_SOURCES.reduce((sum, source) => sum + report.damageBySource[source], 0);
  const middle = [text.damage, text.damageTotal(shownAmount(damageTotal))];
  for (const source of DAMAGE_SOURCES) {
    const value = report.damageBySource[source];
    if (!(value > 0)) {
      continue;
    }
    if (source === 'incendiary' && !report.hadIncendiary) {
      continue;
    }
    const share = damageTotal > 0 ? Math.round((value / damageTotal) * 100) : 0;
    middle.push(text.damageRow(text.sources[source], shownAmount(value), text.share(share)));
  }
  middle.push('', text.tankShots, text.shots(report.tank.shots), text.hits(report.tank.hits), text.misses(report.tank.misses));
  if (report.hadCrit) {
    middle.push(text.crits(report.tank.crits));
  }
  if (report.hadPierce) {
    middle.push(text.pierces(report.tank.pierces));
  }
  if (report.hadDouble) {
    middle.push(text.seconds(report.tank.seconds));
  }
  if (report.hadCassette) {
    middle.push(text.splits(report.tank.splits));
  }
  if (report.mgOwned) {
    middle.push('', text.machineGun, text.mgShots(report.mgShots), text.mgHits(report.mgHits));
  }

  const baseTotal = BASE_HIT_KINDS.reduce((sum, kind) => sum + report.baseHits[kind].damage, 0);
  const right = [text.base, text.baseTotal(shownAmount(baseTotal))];
  for (const kind of BASE_HIT_KINDS) {
    const row = report.baseHits[kind];
    if (row.hits <= 0 && !(row.damage > 0)) {
      continue;
    }
    right.push(text.baseRow(text.baseKinds[kind], shownAmount(row.damage), row.hits));
  }
  if (report.absorbed > 0) {
    right.push(text.absorbed(shownAmount(report.absorbed)));
  }
  if (report.ricocheted > 0) {
    right.push(text.ricocheted(report.ricocheted));
  }
  if (report.wallBlocked > 0) {
    right.push(text.wallBlocked(report.wallBlocked));
  }
  if (report.airRockets > 0 || report.airDrones > 0) {
    right.push('', text.air);
    if (report.airRockets > 0) {
      right.push(text.airRockets(report.airRockets));
    }
    if (report.airDrones > 0) {
      right.push(text.airDrones(report.airDrones));
    }
  }
  const abilityLines = abilityBlock(report);
  if (abilityLines.length > 0) {
    right.push('', text.abilities, ...abilityLines);
  }

  const footer: string[] = [];
  if (report.previous) {
    footer.push(
      `${text.previous}: ${text.compare(
        report.previous.wave,
        fightClock(report.previous.fightMs),
        report.previous.kills,
        shownAmount(report.previous.score),
      )}`,
      `${text.current}: ${text.compare(report.wave, time, report.kills, shownAmount(report.score))}`,
    );
  }

  return {
    title: live ? copy.statsTitle : report.victory ? copy.victory : copy.title,
    header,
    record: {
      wave: text.recordWave(report.recordWave),
      waveMedal: report.beatWaveRecord,
      score: text.bestScore(shownAmount(report.bestScore)),
      scoreMedal: report.beatScoreRecord,
    },
    left,
    middle,
    right,
    footer,
    action: live ? copy.close : copy.toShop,
  };
}

function abilityBlock(report: DefeatReport): string[] {
  const text = t().defeat.report;
  const lines: string[] = [];
  for (const id of ABILITY_IDS) {
    if (!report.ownedAbilities.includes(id)) {
      continue;
    }
    const row = report.abilities[id];
    lines.push(text.abilityLaunch(text.abilityNames[id], row.launches));
    if (DAMAGE_ABILITIES.includes(id)) {
      lines.push(text.abilityDamage(shownAmount(row.damage), row.kills));
    } else if (id === 'emp') {
      lines.push(text.empExtra(row.stunned, row.rockets, row.drones));
    } else if (id === 'push') {
      lines.push(text.pushExtra(row.pushed));
    } else if (id === 'wall') {
      lines.push(text.wallExtra(row.blocked));
    }
  }
  if (report.laserOwned) {
    lines.push(text.laser(report.laserBursts, report.laserRockets, report.laserDrones));
  }
  return lines;
}

export function fightClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number): string => String(value).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}
