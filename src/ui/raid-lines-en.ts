// 殴り込みの戦闘の HUD の文と夜の終わりの板の英語（v0.11.0 S6。ui/raid-lines の日本語と同じ分かれ・同じ数の並び）。句は i18n/en/raid。
// 呼ぶ側（ui/raid-hud・ui/raid-end-panel・scenes/raid-menu-scene）が isEn() ? 英語 : 日本語。キャッシュの鍵は日本語の側と同じ（文を作るのは鍵が変わった時だけ）。
// 面の名は data の日本語の名から表で（core/raid-data の raidStageNameJa と同じ選び＝手作りの面・11 面からの step・尾の「大艦隊 +k」）。
import { RAID_DOCTRINE_AUTO, RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, RAID_ROLE_WAVE, type RaidRules } from '../core/raid-data';
import { raidEndlessTailK } from '../core/raid-endless';
import {
  RAID_EV_AIR_BOMB_HIT, RAID_EV_AIR_DOWN, RAID_EV_AIR_FLARE, RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_GROUNDED, RAID_EV_AIR_LAUNCH, RAID_EV_AIR_RUN_ME, RAID_EV_ALLY_SUNK, RAID_EV_ALLY_TORPEDOED, RAID_EV_AUTO, RAID_EV_CAT_ARRIVE, RAID_EV_CAT_RECALL, RAID_EV_TENDER_ATTACK, RAID_EV_BOARD, RAID_EV_BOAT_SUNK, RAID_EV_DAWN_RUSH, RAID_EV_DOCTRINE, RAID_EV_DOCTRINE_SET, RAID_EV_ENEMY_TORPEDO, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK,
  RAID_EV_FLAG_CALL, RAID_EV_FLAG_DUD, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK, RAID_EV_LAUNCH, RAID_EV_MANUAL, RAID_EV_SHOT_DOWN, RAID_EV_SONAR, RAID_EV_STAR,
} from '../core/raid-events';
import type { RaidEndNote } from '../core/raid-progress';
import type { RaidStoreNote } from '../core/raid-allies';
import { RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_PH_ATTACK, RAID_PH_GONE, RAID_PH_LOST, RAID_PH_WITHDRAW, type RaidWorld } from '../core/raid-types';
import { SEP } from '../i18n/en/format';
import { RAID_DOCTRINE_EN, RAID_END_EN, RAID_ESCORT_NOUN_EN, RAID_EVENT_EN, RAID_HUD_EN, RAID_PHASE_EN, RAID_ROLE_EN, raidStageNameEnOf } from '../i18n/en/raid';
import { storePartEn } from '../i18n/en/result';
import { raidClockJa, raidEndCountsOf, type RaidEndCounts } from './raid-lines';
import { formatPoints } from './store-texts';

/** 面の名（英語。core/raid-data の raidStageNameJa と同じ選び。表に無い名は ''） */
export function raidStageNameEn(rules: RaidRules, n: number): string {
  const H = rules.stages.length;
  if (n >= 1 && n <= H) return raidStageNameEnOf(rules.stages[n - 1]!.nameJa);
  const s = rules.endless.ships;
  const k = n - H;
  if (k >= 1 && k <= s.steps.length) return raidStageNameEnOf(s.steps[k - 1]!.nameJa);
  const tail = raidStageNameEnOf(s.tailNameJa);
  return tail === '' ? '' : `${tail} +${raidEndlessTailK(s, k)}`;
}

/** 面の呼び名: 「Stage 1 Vanguard fleet」（名が無ければ「Stage 7」） */
export function raidStageEn(stage: number, nameEn: string): string {
  return RAID_HUD_EN.stage(stage, nameEn);
}

/** 方針の名（自動は今選んでいる方針を括弧で） */
export function raidDoctrineLineEn(doctrine: number, autoPick: number): string {
  const name = RAID_DOCTRINE_EN[doctrine] ?? '';
  return doctrine === RAID_DOCTRINE_AUTO ? RAID_HUD_EN.autoDoctrine(name, RAID_DOCTRINE_EN[autoPick] ?? '') : name;
}

/** 2 行目: 「Stage 1 Vanguard fleet · Doctrine Auto (Decoy + Stealth) · Dawn in 6:12」 */
export function raidTopLineEn(stage: number, nameEn: string, doctrine: number, autoPick: number, leftS: number): string {
  return RAID_HUD_EN.top(raidStageEn(stage, nameEn), raidDoctrineLineEn(doctrine, autoPick), raidClockJa(leftS));
}

/** 隊が方針で動いている時の様子（役か段） */
export function raidSquadDoingEn(role: number, phase: number): string {
  if (phase === RAID_PH_LOST) return RAID_PHASE_EN.lost;
  if (phase === RAID_PH_GONE) return RAID_PHASE_EN.gone;
  if (phase === RAID_PH_WITHDRAW) return RAID_PHASE_EN.withdraw;
  if (phase === RAID_PH_ATTACK) return RAID_PHASE_EN.attack;
  if (role === RAID_ROLE_ASSAULT) return RAID_ROLE_EN.assault;
  if (role === RAID_ROLE_STEALTH) return RAID_ROLE_EN.stealth;
  if (role === RAID_ROLE_DECOY) return RAID_ROLE_EN.decoy;
  if (role === RAID_ROLE_FLANK) return RAID_ROLE_EN.flank;
  if (role === RAID_ROLE_WAVE) return RAID_ROLE_EN.wave;
  return '';
}

/** 4 行目: 「Squad 1 Auto (Stealth) · Boats 3/3 · 12 torpedoes」／人の操縦は「Squad 1 Manual · …」。squad が -1 は「No squad to board」 */
export function raidSquadLineEn(squad: number, manual: boolean, role: number, phase: number, active: number, perSquad: number, torpedoes: number): string {
  if (squad < 0) return RAID_HUD_EN.noSquad;
  return RAID_HUD_EN.squad(squad + 1, manual ? RAID_HUD_EN.manual : RAID_HUD_EN.auto(raidSquadDoingEn(role, phase)), active, perSquad, torpedoes);
}

/** 右下: 「24 kt · HDG 045°」 */
export function raidSpeedLineEn(kt: number, headingDeg: number): string {
  const h = ((Math.round(headingDeg) % 360) + 360) % 360;
  return RAID_HUD_EN.speed(Math.round(kt), String(h).padStart(3, '0'));
}

const escortNounEn = (code: number): string => RAID_ESCORT_NOUN_EN[code] ?? RAID_ESCORT_NOUN_EN[0]!;

/** 出来事の文（ui/raid-lines の raidEventJa と同じ種類と a・b） */
export function raidEventEn(kind: number, a: number, b: number): string {
  switch (kind) {
    case RAID_EV_FLAG_HIT: return RAID_EVENT_EN.flagHit(a, b);
    case RAID_EV_FLAG_DUD: return RAID_EVENT_EN.flagDud;
    case RAID_EV_ESCORT_HIT: return RAID_EVENT_EN.escortHit(escortNounEn(b));
    case RAID_EV_ESCORT_DUD: return RAID_EVENT_EN.escortDud(escortNounEn(b));
    case RAID_EV_ESCORT_SUNK: return RAID_EVENT_EN.escortSunk(a % 2 === 1, escortNounEn(a >> 1));
    case RAID_EV_FLAG_SUNK: return a === 1 ? RAID_EVENT_EN.flagSunkMagazine : RAID_EVENT_EN.flagSunk;
    case RAID_EV_BOAT_SUNK: return RAID_EVENT_EN.boatSunk(a + 1, b);
    case RAID_EV_ALLY_SUNK: return RAID_EVENT_EN.allySunk(a + 1, b);
    case RAID_EV_SHOT_DOWN: return RAID_EVENT_EN.shotDown;
    case RAID_EV_LAUNCH: return a < 0 ? (b === 0 ? RAID_EVENT_EN.allyLaunch : RAID_EVENT_EN.allyLaunchTier(b)) : RAID_EVENT_EN.launch(a + 1);
    case RAID_EV_BOARD: return RAID_EVENT_EN.board(a + 1);
    case RAID_EV_MANUAL: return RAID_EVENT_EN.manual(a + 1);
    case RAID_EV_AUTO: return RAID_EVENT_EN.auto(a + 1);
    case RAID_EV_DOCTRINE: return RAID_EVENT_EN.autoSwitch(RAID_DOCTRINE_EN[a] ?? '');
    case RAID_EV_ENEMY_TORPEDO: return b === 1 ? RAID_EVENT_EN.enemyTorpedoMixed : RAID_EVENT_EN.enemyTorpedo;
    case RAID_EV_ALLY_TORPEDOED: return RAID_EVENT_EN.allyTorpedoed(a + 1, (b & 1) === 1, b >> 1);
    case RAID_EV_CAT_ARRIVE: return RAID_EVENT_EN.catArrive;
    case RAID_EV_CAT_RECALL: return RAID_EVENT_EN.catRecall;
    case RAID_EV_TENDER_ATTACK: return RAID_EVENT_EN.tenderAttack;
    case RAID_EV_SONAR: return RAID_EVENT_EN.sonar(a + 1);
    case RAID_EV_STAR: return RAID_EVENT_EN.star;
    case RAID_EV_FLAG_CALL: return RAID_EVENT_EN.flagCall;
    case RAID_EV_DOCTRINE_SET: return RAID_EVENT_EN.doctrineSet(RAID_DOCTRINE_EN[a] ?? '');
    case RAID_EV_DAWN_RUSH: return RAID_EVENT_EN.dawnRush;
    case RAID_EV_AIR_LAUNCH: return RAID_EVENT_EN.airLaunch;
    case RAID_EV_AIR_FLARE: return a < 0 ? RAID_EVENT_EN.flare : RAID_EVENT_EN.flareSquad(a + 1);
    case RAID_EV_AIR_BOMB_HIT: return a < 0 ? RAID_EVENT_EN.bombHit : RAID_EVENT_EN.bombHitSquad(a + 1);
    case RAID_EV_AIR_GROUNDED: return RAID_EVENT_EN.grounded(a);
    case RAID_EV_AIR_DOWN: return RAID_EVENT_EN.airDown;
    case RAID_EV_AIR_FLARE_ME: return RAID_EVENT_EN.flare;
    case RAID_EV_AIR_RUN_ME: return RAID_EVENT_EN.bombRun;
    default: return '';
  }
}

/** 夜の終わりの板の題 */
export function raidEndTitleEn(end: number, magazine: boolean): string {
  if (end === RAID_END_WIN) return magazine ? RAID_END_EN.winMagazine : RAID_END_EN.win;
  if (end === RAID_END_DAWN) return RAID_END_EN.dawn;
  if (end === RAID_END_SPENT) return RAID_END_EN.spent;
  if (end === RAID_END_WIPED) return RAID_END_EN.wiped;
  return '';
}

/** 夜の終わりの板の行（ui/raid-lines の raidEndLinesJa と同じ並び。面の名は英語の名＝c.stageNameJa は使わない） */
export function raidEndLinesEn(c: RaidEndCounts, nameEn: string): string[] {
  const lines = [
    RAID_END_EN.flagHits(c.flagHits, c.flagHitsToSink, c.flagGun ?? 0, c.catRuns !== undefined && c.catRuns !== null, c.flagWarhead ?? 0),
    RAID_END_EN.torpedoes(c.fired, c.hits, c.shotDown),
    RAID_END_EN.escorts(c.escortsSunk, c.escorts),
    `${RAID_END_EN.boats(c.boatsSunk, c.boats)}${c.allies > 0 ? RAID_END_EN.allies(c.alliesSunk, c.allies, c.alliesMixed === true) : ''}${c.catRuns !== undefined && c.catRuns !== null ? RAID_END_EN.catRuns(c.catRuns, c.catBombHits ?? 0) : ''}`,
    RAID_END_EN.tail(raidStageEn(c.stage, nameEn), raidDoctrineLineEn(c.doctrine, c.autoPick), raidClockJa(c.endS)),
  ];
  const gear = RAID_END_EN.gear(c.sonarTurns ?? 0, c.starShells ?? 0, c.flagCalls ?? 0);
  if (gear !== '') lines.splice(4, 0, gear); // v0.13.9: 水上機の行の下
  if (c.air) lines.splice(4, 0, RAID_END_EN.air(c.air.flares, c.air.bombs, c.air.bombHits, c.air.downed, c.air.byShips ?? 0)); // 沈んだ艇の行の下
  return lines;
}

/** 結果の板の面の進みの行（raidProgressLineJa の英語） */
export function raidProgressLineEn(n: RaidEndNote): string {
  const head = n.won ? (n.opened ? RAID_END_EN.opened(n.stage + 1) : RAID_END_EN.won(n.reached)) : RAID_END_EN.lost(n.reached);
  return `${head}${n.memory ? RAID_END_EN.memory : ''}${n.saveFailed ? RAID_END_EN.saveFailed : ''}`;
}

/** 結果の板のストアの行（raidStoreLineJa の英語。任務の Result の「Store +M (total T pts)」と同じ語＝i18n/en/result の storePartEn の頭の区切りを落とす） */
export function raidStoreLineEn(n: RaidStoreNote, quietMemory = false): string {
  const part = storePartEn(formatPoints(n.credited), n.granted > 0 ? formatPoints(n.granted) : null, formatPoints(n.total), n.saved);
  return `${part.startsWith(SEP) ? part.slice(SEP.length) : part}${n.memory && !quietMemory ? RAID_END_EN.memory : ''}`;
}

/** 板の行（raidEndPanelLines の英語。面の進みの行・ストアの行が先） */
export function raidEndPanelLinesEn(w: RaidWorld, nameEn: string, note: RaidEndNote | null, store: RaidStoreNote | null = null): string[] {
  const lines = raidEndLinesEn(raidEndCountsOf(w, ''), nameEn);
  const head: string[] = [];
  if (note !== null) head.push(raidProgressLineEn(note));
  if (store !== null) head.push(raidStoreLineEn(store, note !== null && note.memory)); // 「Trial (not saved)」は 1 回
  return [...head, ...lines];
}
