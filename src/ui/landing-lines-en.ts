// 揚陸と米PT の雷撃（jp_04）・卯月の HUD の文の英語（v0.11.0 S4b）: ui/landing-lines・ui/ally-lines と同じ分かれ・同じ色・同じキー（キーは日本語の landingKey・
// landingEventKey・landingClockKey のまま）で、句は i18n/en/landing。呼ぶ側（ui/special-line・ui/landing-clock・ui/pt-lines-en・ui/pt-gun-lines-en・ui/dawn-lines-en）が
// isEn() ? 英語 : 日本語。Phaser も DOM を読む config も使わない。
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import type { AllyTelemetry } from '../core/ally-telemetry';
import type { BoatTelemetry } from '../core/boat-motion';
import { bearingJa } from '../core/briefing';
import { LANDING_DIST_STEP_M, LANDING_REPORT_NEAR, LD_DONE, LD_SUNK, LE_CALM, LE_DONE, LE_DUD, LE_ENGAGED, LE_HIT, LE_HURRIED, LE_LIT_SALVO, LE_MISS, LE_SUNK, LE_SUNK_DONE, type LandingTelemetry } from '../core/landing';
import { LANDING_HITS_MAX } from '../core/landing-data';
import { CALL_FUEL } from '../core/mission-flow';
import { LANDING_CLOCK_EN, LANDING_LINE_EN, landingNameEn, landingWaitTailEn } from '../i18n/en/landing';
import type { HudLine } from './hud-lines';
import { landingLeftS, landingPct, type LandingEventView } from './landing-lines';
import { MISSION_LANDING_EVENT, MISSION_LANDING_FIRE_LINE, MISSION_LANDING_THREAT, MISSION_PT_PASS, MISSION_WAITING, landingFireLineShown, landingRingWaiting } from './mission-mode';

/** 呼びかけの語（landingCallJa の英語） */
export function landingCallEn(l: LandingTelemetry): string {
  return l.phase === LD_SUNK ? LANDING_LINE_EN.callSunk : LANDING_LINE_EN.callDone;
}

/** 決着の前の呼びかけの後ろ（landingWaitCallJa の英語。夜明けは卯月のいる夜だけ「帰投の輪で」＝allyRingWaitJa と同じ条件） */
export function landingWaitCallEn(call: number, leftS: number, a: AllyTelemetry | null = null): string {
  return call === CALL_FUEL ? LANDING_LINE_EN.waitFuel(leftS) : LANDING_LINE_EN.waitDawn(landingWaitTailEn(leftS, a !== null && a.enabled && a.ringCall));
}

/** 決着の前の帰投の輪の中（landingRingLine の英語） */
export function landingRingLineEn(l: LandingTelemetry): HudLine {
  return { text: LANDING_LINE_EN.ring(landingLeftS(l)), color: HUD_COLOR_STRONG };
}

/** 輸送船が狙われる（landingFireLineLine の英語） */
export function landingFireLineLineEn(l: LandingTelemetry): HudLine {
  return { text: LANDING_LINE_EN.fireLine(bearingJa(l.fireLineDirIdx * 45), Math.min(63, l.fireLineStep) * LANDING_DIST_STEP_M), color: HUD_COLOR_WARN };
}

/** 赤い線の行に足す末尾（landingPassTailJa の英語） */
export function landingPassTailEn(t: BoatTelemetry, mode: number): string {
  return mode === MISSION_PT_PASS && landingFireLineShown(t) ? LANDING_LINE_EN.passTail : '';
}

/** 平常の行（landingNormalLine の英語。卯月のいるノーマルの夜は撃てる PT がいる間「Run and Uzuki lights them」） */
export function landingNormalLineEn(t: BoatTelemetry): HudLine {
  const l = t.landing;
  const armed = Math.min(3, l.armed);
  const who = armed === 0 ? LANDING_LINE_EN.noTorpedoes : armed >= l.total ? LANDING_LINE_EN.allArmed(armed, l.fromDirsJa) : LANDING_LINE_EN.someArmed(armed);
  const a = t.ally;
  const tail = a.enabled && a.runHint && armed > 0 ? LANDING_LINE_EN.allyRun(landingNameEn(a.labelJa)) : '';
  return { text: `${who}${tail}`, color: HUD_COLOR_STRONG };
}

/** 見えている PT に気づかれていない間（landingSlowLine の英語） */
export function landingSlowLineEn(distM: number, dirJa: string, gunRangeM: number): HudLine {
  return { text: LANDING_LINE_EN.slow(distM, dirJa, gunRangeM), color: HUD_COLOR_STRONG };
}

/** 見えている PT に速すぎる間（landingFastLine の英語） */
export function landingFastLineEn(distM: number, dirJa: string): HudLine {
  return { text: LANDING_LINE_EN.fast(distM, dirJa), color: HUD_COLOR_WARN };
}

/** モード 36（landingThreatLine の英語） */
export function landingThreatLineEn(t: BoatTelemetry): HudLine {
  const l = t.landing;
  if (l.reportSub === 0) return { text: LANDING_LINE_EN.wakes(Math.min(127, l.wakes), Number.isNaN(l.wakeCpaS) ? 0 : Math.min(63, Math.max(1, Math.ceil(l.wakeCpaS)))), color: HUD_COLOR_WARN };
  const where = LANDING_LINE_EN.where(bearingJa(l.reportDirIdx * 45), Math.min(63, l.reportStep) * LANDING_DIST_STEP_M);
  return { text: l.reportSub === LANDING_REPORT_NEAR ? LANDING_LINE_EN.near(where) : LANDING_LINE_EN.far(where), color: HUD_COLOR_WARN };
}

const eventStepOf = (l: LandingEventView): number => (Number.isNaN(l.eventM) ? 0 : Math.min(63, Math.ceil(l.eventM / LANDING_DIST_STEP_M)));
const hitsLeftOf = (l: LandingEventView): number => Math.max(0, Math.min(LANDING_HITS_MAX, l.hitsToSink - l.eventHits));
const boatsOf = (l: LandingEventView): number => (l.eventBoats >= 2 ? Math.min(3, l.eventBoats) : 0);

/** モード 35 の行（landingEventLine と allyEventLine の英語） */
export function landingEventLineEn(l: LandingEventView): HudLine {
  const dirJa = bearingJa(l.eventDirIdx * 45);
  const n = Math.min(15, l.eventCount);
  const boats = boatsOf(l);
  const who = LANDING_LINE_EN.who(boats);
  const where = boats >= 2 ? LANDING_LINE_EN.atTransport : LANDING_LINE_EN.from(eventStepOf(l) * LANDING_DIST_STEP_M, dirJa);
  switch (l.eventKind) {
    case LE_CALM: return { text: LANDING_LINE_EN.calm(boats, dirJa, n), color: HUD_COLOR_WARN };
    case LE_HURRIED: return { text: LANDING_LINE_EN.hurried(who, where, n), color: HUD_COLOR_STRONG };
    case LE_ENGAGED: return { text: LANDING_LINE_EN.engaged(who, where, n, !(l.eventArmed > 0)), color: HUD_COLOR_WARN };
    case LE_LIT_SALVO: return { text: LANDING_LINE_EN.lit(who, where, n), color: HUD_COLOR_STRONG };
    case LE_HIT: return { text: LANDING_LINE_EN.hit(hitsLeftOf(l)), color: HUD_COLOR_WARN };
    case LE_DUD: {
      const hits = l.hitsToSink - hitsLeftOf(l);
      return hits > 0 ? { text: LANDING_LINE_EN.dudStill(hits), color: HUD_COLOR_STRONG } : { text: LANDING_LINE_EN.dudSafe, color: HOME_COLOR_TEXT };
    }
    case LE_MISS: {
      const hits = l.hitsToSink - hitsLeftOf(l);
      if (hits > 0) return { text: LANDING_LINE_EN.missStill(hits), color: HUD_COLOR_STRONG };
      return { text: l.eventPct >= 1 ? LANDING_LINE_EN.missSafe : LANDING_LINE_EN.missGoOn, color: HOME_COLOR_TEXT };
    }
    case LE_SUNK: return { text: LANDING_LINE_EN.sunk(landingPct(l.eventPct)), color: HUD_COLOR_WARN };
    case LE_DONE: return { text: LANDING_LINE_EN.done, color: HOME_COLOR_TEXT };
    case LE_SUNK_DONE: return { text: LANDING_LINE_EN.sunkDone, color: HUD_COLOR_STRONG };
    default: return { text: '', color: HUD_COLOR_STRONG };
  }
}

/** 揚陸の任務の 2 行目の文（landingLine の英語。揚陸の無い任務・ほかのモードは null） */
export function landingLineEn(t: BoatTelemetry, mode: number, ev: LandingEventView = t.landing): HudLine | null {
  if (!t.landing.enabled) return null;
  if (mode === MISSION_LANDING_EVENT) return landingEventLineEn(ev);
  if (mode === MISSION_LANDING_THREAT) return landingThreatLineEn(t);
  if (mode === MISSION_LANDING_FIRE_LINE) return landingFireLineLineEn(t.landing);
  if (mode === MISSION_WAITING && landingRingWaiting(t)) return landingRingLineEn(t.landing);
  return null;
}

/** 右上の揚陸の時計（landingClockLine の英語。キーは日本語の landingClockKey のまま） */
export function landingClockLineEn(l: LandingTelemetry): HudLine {
  if (l.phase === LD_DONE) return { text: l.sunkAfterDone ? LANDING_CLOCK_EN.doneSunk : LANDING_CLOCK_EN.done, color: HOME_COLOR_TEXT };
  if (l.phase === LD_SUNK) return { text: LANDING_CLOCK_EN.sunk, color: HUD_COLOR_WARN };
  return { text: LANDING_CLOCK_EN.left(landingLeftS(l)), color: HUD_COLOR_STRONG };
}
