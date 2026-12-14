// 大発掃討（us_03）の 2 行目と Result の英語（v0.11.0 S5）: ui/hud-lines の gunLine・bargeSightedLine・batteryLine・bargeRunLine・bargeEventLine・bargeResultLines と
// ui/result-body の大発の 1 行目と同じ分かれ・同じ色。句は i18n/en/barge。呼ぶ側（ui/mission-line・ui/result-body-en）が isEn() ? 英語 : 日本語 で選ぶ。Phaser・DOM を読まない。
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { GUN_BLOCKED, GUN_FIRING, GUN_OUT_OF_ARC, GUN_OUT_OF_RANGE } from '../core/gun-battery';
import { PT_GUN_RELOAD } from '../core/pt-gun';
import { BARGE_LINE_EN, BARGE_RESULT_EN, bargeKillsEn } from '../i18n/en/barge';
import { STEP_LABEL_EN } from '../i18n/en/hud';
import { DETECT_RANGE_STEP_M, GUN_DISTANCE_STEP_M, gunReloadStep, sightedFast, type HudLine } from './hud-lines';
import { withWarningsEn } from './hud-lines-en';
import type { BargeResult } from './result-types';

const kills = (t: BoatTelemetry): string => bargeKillsEn(t.bargesSunk, t.bargesQuota);

/** 射撃ボタンを押している間（gunLine の英語） */
export function gunLineEn(t: BoatTelemetry, distStep: number, escapeS: number, shallowStep: number): HudLine {
  let text: string;
  let warn = true;
  const d = distStep * GUN_DISTANCE_STEP_M;
  if (t.gunStatus === GUN_FIRING) {
    if (t.gunFast) text = BARGE_LINE_EN.fireFast(t.gunSteadyKt);
    else if (d > t.gunEffectiveM) text = BARGE_LINE_EN.fireFar(d, t.gunEffectiveM);
    else {
      text = BARGE_LINE_EN.fire(d, kills(t));
      warn = false;
    }
    if (escapeS > 0) text += BARGE_LINE_EN.lands(escapeS);
  } else if (t.gunStatus === PT_GUN_RELOAD) {
    text = BARGE_LINE_EN.reload(gunReloadStep(t), kills(t));
    if (escapeS > 0) text += BARGE_LINE_EN.lands(escapeS);
    warn = false;
  } else if (t.gunStatus === GUN_OUT_OF_ARC) text = BARGE_LINE_EN.arc;
  else if (t.gunStatus === GUN_OUT_OF_RANGE) text = BARGE_LINE_EN.range(t.gunRangeM);
  else if (t.gunStatus === GUN_BLOCKED) text = BARGE_LINE_EN.smoke;
  else text = BARGE_LINE_EN.unseen;
  return { text: withWarningsEn(text, t, shallowStep, false), color: warn ? HUD_COLOR_WARN : HUD_COLOR_STRONG };
}

/** 撃つ前の手引き（bargeSightedLine の英語） */
export function bargeSightedLineEn(t: BoatTelemetry, distM: number, shallowStep: number): HudLine {
  if (t.playerDetected) return { text: withWarningsEn(BARGE_LINE_EN.sightSeen(distM), t, shallowStep, false), color: HUD_COLOR_WARN };
  if (sightedFast(t)) {
    const det = Math.round(t.detectRangeM / DETECT_RANGE_STEP_M) * DETECT_RANGE_STEP_M;
    return { text: withWarningsEn(BARGE_LINE_EN.sightFast(distM, det, t.gunSteadyKt), t, shallowStep, false), color: HUD_COLOR_WARN };
  }
  return { text: withWarningsEn(BARGE_LINE_EN.sightQuiet(distM, t.gunEffectiveM), t, shallowStep, false), color: HUD_COLOR_STRONG };
}

/** 沿岸砲の射界の中（batteryLine の英語） */
export function batteryLineEn(t: BoatTelemetry, shallowStep: number): HudLine {
  return { text: withWarningsEn(t.batteryAlerted ? BARGE_LINE_EN.batteryFire : BARGE_LINE_EN.batteryArc, t, shallowStep, false, false), color: HUD_COLOR_WARN };
}

/** 大発が岸へ逃げている間（bargeRunLine の英語） */
export function bargeRunLineEn(t: BoatTelemetry, escapeS: number, shallowStep: number): HudLine {
  return { text: withWarningsEn(BARGE_LINE_EN.run(escapeS, kills(t)), t, shallowStep, false), color: HUD_COLOR_WARN };
}

/** 撃破・上陸の直後（bargeEventLine の英語。kind 1 撃破 / 2 上陸） */
export function bargeEventLineEn(t: BoatTelemetry, kind: number): HudLine {
  if (kind === 1) return { text: BARGE_LINE_EN.killed(t.bargesSunk, t.bargesQuota), color: HOME_COLOR_TEXT };
  return { text: BARGE_LINE_EN.landed(t.bargesBeached), color: HUD_COLOR_STRONG };
}

/** Result の大発の 2〜3 行（bargeResultLines の英語） */
export function bargeResultLinesEn(r: BargeResult): string[] {
  const band = (STEP_LABEL_EN as Record<string, string>)[r.firstShotBand] ?? '';
  const shot = r.shots === 0 ? BARGE_RESULT_EN.noShots : BARGE_RESULT_EN.shots(r.shots, r.hits, Math.round((100 * r.hits) / r.shots), Math.round(r.firstShotM), band);
  const kill = Number.isNaN(r.killMinM) ? BARGE_RESULT_EN.noKills : r.killMinM === r.killMaxM ? BARGE_RESULT_EN.killAt(Math.round(r.killMinM)) : BARGE_RESULT_EN.killRange(Math.round(r.killMinM), Math.round(r.killMaxM));
  const seen = !Number.isNaN(r.firstDetectM) ? BARGE_RESULT_EN.seenAt(Math.round(r.firstDetectM)) : r.flashFirst ? BARGE_RESULT_EN.unseenTillFire : BARGE_RESULT_EN.unseen;
  const lines = [shot, BARGE_RESULT_EN.line2(kill, seen, r.mgHits, r.mgDamage)];
  if (r.batteryEnabled) lines.push(r.batteryInArcS < 0.5 ? BARGE_RESULT_EN.noBattery : BARGE_RESULT_EN.battery(Math.round(r.batteryInArcS), r.batteryShots, r.batteryHits, r.batteryDamage));
  return lines;
}

/** Result の本文の大発の 1 行目（ui/result-body の大発の枝の頭） */
export function bargeResultHeadEn(r: BargeResult): string {
  return BARGE_RESULT_EN.head(r.sunk, r.total, r.quota, r.beached);
}
