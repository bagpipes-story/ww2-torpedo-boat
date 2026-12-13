// 夜の哨戒機（jp_02）と機関の不調（jp_05）の英語（v0.11.0 S4a）: ui/patrol-lines の patrolLine・patrolStatusLine、ui/patrol-result-lines の 2 行、
// ui/engine-lines の engineLine・engineTagJa・engineGaugeLabel・engineResultLine と同じキー・同じ分かれ・同じ色で、句は i18n/en/patrol・i18n/en/pt。
// 呼ぶ側（ui/mission-line・ui/boat-hud・ui/engine-hud・ui/result-body-en）が isEn() ? 英語 : 日本語 で選ぶ。Phaser・DOM を読まない（tests から型検査ごと読める）。
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN, PLANE_DISTANCE_STEP_M } from '../config/hud-text-config';
import { AS_T_FALLING, AS_T_ORBIT, AS_T_RUN } from '../core/air-strike';
import type { BoatTelemetry } from '../core/boat-motion';
import { ENGINE_LIMP } from '../core/engine-trouble';
import type { PatrolTelemetry } from '../core/patrol-air';
import { dirEn } from '../i18n/en/briefing';
import { dirShortEn, strikeFallEn, strikeOrbitEn, strikeRunEn } from '../i18n/en/hud';
import { NBSP } from '../i18n/en/format';
import { PATROL_EN } from '../i18n/en/patrol';
import { ENGINE_EN } from '../i18n/en/pt';
import { compass8Ja } from './dawn-lines';
import { K_LEFT, STAGE_MASK } from './engine-lines';
import { airRaidTagEn } from './hud-lines-en';
import type { HudLine } from './hud-lines';
import { MISSION_ENGINE_EVENT, MISSION_ENGINE_FINAL, MISSION_PATROL_ATTACK, MISSION_PATROL_PASS, MISSION_PATROL_RESULT } from './mission-mode';
import {
  PATROL_NORMAL_OFF, PATROL_NORMAL_RADAR, PATROL_NORMAL_WAKE, PATROL_PASS_HOLD, PATROL_PASS_NOW_HULL, PATROL_PASS_NOW_WAKE, PATROL_PASS_RADAR, PATROL_PASS_SWEEP, PATROL_PASS_WAKE,
  PATROL_STATUS_DAWN, PATROL_STATUS_RADAR, PATROL_STATUS_SORTIE, PATROL_STATUS_WAKE, PATROL_STATUS_HULL, distHm, patrolNormalSub, patrolPassSub, secs,
} from './patrol-lines';
import { PATROL_RESULT_DODGE_SHOWN } from './patrol-result-lines';
import type { EngineResult, PatrolResult } from './result-types';

// ---------- 夜の哨戒機（ui/patrol-lines） ----------

/** 「NE 1200 m」（where の英語。短い方角と 100 m 刻みの切り上げ） */
const whereEn = (p: PatrolTelemetry): string => `${dirShortEn(compass8Ja(p.bearingDeg))} ${distHm(p.distM) * PLANE_DISTANCE_STEP_M}${NBSP}m`;

/** 2 行目の文と色（patrolLine の英語。モード 31〜34 のときだけ） */
export function patrolLineEn(t: BoatTelemetry, mode: number): HudLine {
  const p = t.patrol;
  if (mode === MISSION_PATROL_ATTACK) {
    if (p.threat === AS_T_FALLING) return { text: strikeFallEn(p.fallingArc), color: HUD_COLOR_WARN };
    if (p.threat === AS_T_RUN) return { text: strikeRunEn(p.plane), color: HUD_COLOR_WARN };
    if (p.threat === AS_T_ORBIT) return { text: strikeOrbitEn(p.plane, p.bombsLeft), color: HUD_COLOR_STRONG };
    return { text: PATROL_EN.inbound(p.radar, p.planes, whereEn(p)), color: HUD_COLOR_WARN };
  }
  if (mode === MISSION_PATROL_PASS) {
    const sub = patrolPassSub(p, t.targetStep);
    const cd = secs(p.countdownS);
    if (sub === PATROL_PASS_RADAR) return { text: PATROL_EN.radar(p.planes, whereEn(p)), color: HUD_COLOR_WARN };
    if (sub === PATROL_PASS_WAKE) return { text: PATROL_EN.wake(whereEn(p), cd), color: HUD_COLOR_WARN };
    if (sub === PATROL_PASS_SWEEP) return { text: PATROL_EN.sweep(whereEn(p), cd), color: HUD_COLOR_STRONG };
    if (sub === PATROL_PASS_NOW_WAKE) return { text: PATROL_EN.nowWake(whereEn(p), p.lockM), color: HUD_COLOR_WARN };
    if (sub === PATROL_PASS_NOW_HULL) return { text: PATROL_EN.nowHull(whereEn(p), p.nearM), color: HUD_COLOR_WARN };
    if (sub === PATROL_PASS_HOLD) return { text: PATROL_EN.hold(whereEn(p)), color: HUD_COLOR_STRONG };
    return { text: PATROL_EN.orbit(secs(p.orbitLeftS)), color: HUD_COLOR_STRONG };
  }
  if (mode === MISSION_PATROL_RESULT) {
    if (p.resultKind !== 2) return { text: PATROL_EN.lost, color: HOME_COLOR_TEXT };
    return { text: PATROL_EN.bombed(p.sortieBombs, p.sortieHits, p.sortieHits > 0 ? PATROL_EN.hp(Math.ceil(p.sortieDamage)) : ''), color: HUD_COLOR_STRONG };
  }
  const sub = patrolNormalSub(p, t.targetStep);
  if (sub === PATROL_NORMAL_RADAR) return { text: PATROL_EN.normalRadar(p.planes, dirEn(compass8Ja(p.bearingDeg))), color: HUD_COLOR_WARN };
  if (sub === PATROL_NORMAL_WAKE) return { text: PATROL_EN.normalWake(secs(p.wakeLeftS), p.quietKt), color: HUD_COLOR_WARN };
  if (sub === PATROL_NORMAL_OFF) return { text: PATROL_EN.normalOff(airRaidTagEn(t)), color: HUD_COLOR_STRONG };
  return { text: PATROL_EN.hunt(secs(p.nextPassS), p.quietKt), color: HUD_COLOR_STRONG };
}

/** 3 行目の文と警告色か（patrolStatusLine の英語） */
export function patrolStatusLineEn(p: PatrolTelemetry, status: number): { text: string; warn: boolean } {
  if (status === PATROL_STATUS_SORTIE) return { text: PATROL_EN.statusSortie, warn: true };
  if (status === PATROL_STATUS_RADAR) return { text: PATROL_EN.statusRadar, warn: true };
  if (status === PATROL_STATUS_WAKE) return { text: PATROL_EN.statusWake(p.wakeDetectM), warn: true };
  if (status === PATROL_STATUS_HULL) return { text: PATROL_EN.statusHull(p.nearM), warn: false };
  if (status === PATROL_STATUS_DAWN) return { text: PATROL_EN.statusDawn, warn: true };
  return { text: PATROL_EN.statusHidden, warn: false };
}

/** Result の 1 行目（patrolSearchResultJa の英語） */
export function patrolSearchResultEn(r: PatrolResult): string {
  const found = r.findsVisual > 0 ? PATROL_EN.foundAfterRadar(r.findsVisual) : PATROL_EN.notFoundAfterRadar;
  const cut = r.passes - r.hides - r.finds;
  return PATROL_EN.search(r.passes, r.finds - r.findsVisual, r.passesWake, r.hides, found, cut > 0 ? PATROL_EN.cut(cut) : '');
}

/** Result の 2 行目（patrolBombResultJa の英語） */
export function patrolBombResultEn(r: PatrolResult): string {
  if (r.bombs === 0) return PATROL_EN.bombNone;
  const shown = r.dodgeS.slice(0, PATROL_RESULT_DODGE_SHOWN);
  const dodge = shown.length > 0 ? PATROL_EN.dodge(shown.map((x) => (Number.isNaN(x) ? '—' : x.toFixed(1))).join('/')) : '';
  return PATROL_EN.bombs(r.bombs, r.hits, r.hits > 0 ? PATROL_EN.hp(Math.ceil(r.damage)) : '', dodge);
}

// ---------- 機関の不調（ui/engine-lines） ----------

const EVENT_LINE_EN: Readonly<HudLine> = { text: ENGINE_EN.event, color: HUD_COLOR_WARN };
const FINAL_LINE_EN: Readonly<HudLine> = { text: ENGINE_EN.final, color: HUD_COLOR_WARN };
const COOLING_LINE_EN: Readonly<HudLine> = { text: ENGINE_EN.cooling, color: HUD_COLOR_STRONG };

/** 2 行目の文と色（engineLine の英語。key は同じフレームの engineKey） */
export function engineLineEn(t: BoatTelemetry, mode: number, key: number): Readonly<HudLine> {
  if (mode === MISSION_ENGINE_EVENT) return EVENT_LINE_EN;
  if (mode === MISSION_ENGINE_FINAL) return FINAL_LINE_EN;
  if ((key & STAGE_MASK) === ENGINE_LIMP) return { text: ENGINE_EN.limp(t.pt.silentMaxKt, key >> K_LEFT), color: HUD_COLOR_WARN };
  return COOLING_LINE_EN;
}

/** 米PT の行の末尾の札（engineTagJa の英語） */
export function engineTagEn(tagKey: number): string {
  return ENGINE_EN.tags[tagKey] ?? '';
}

/** 右下の字（engineGaugeLabel の英語。key は engineStageKey） */
export function engineGaugeLabelEn(key: number): string {
  const st = key & STAGE_MASK;
  return st === ENGINE_LIMP ? ENGINE_EN.gaugeLimp(key >> K_LEFT) : ENGINE_EN.gauge[st]!;
}

/** Result の 1 行（engineResultLine の英語） */
export function engineResultLineEn(r: EngineResult): string {
  if (r.limps > 0) return ENGINE_EN.resultLimp(r.limps, Math.round(r.limpS), r.finals);
  if (r.finals > 0) return ENGINE_EN.resultFinal(r.finals);
  if (r.warns > 0) return ENGINE_EN.resultWarn(r.warns);
  return ENGINE_EN.resultNone;
}
