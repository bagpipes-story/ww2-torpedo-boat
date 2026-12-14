// 任務の共通の 2 行目の英語（v0.11.0 S3a）: ui/hud-lines の callLabel・withWarnings・friendlyLine・friendlyResultLine・seaplaneLine・stormLine・shallowsLine・
// WAITING_LINE・ADRIFT_LINE・normalLineJa と同じ分かれ・同じ色で、句は i18n/en/hud。呼ぶ側（ui/mission-line・ui/mission-line-air）が isEn() ? 英語 : 日本語 で選ぶ。
// 大発（us_03）の行は S5 から ui/barge-lines-en。僚艇（us_01）の 2 行目と Result の行は S4a の後（実機の指摘）に escort*LineEn。Phaser・DOM を読まない（文を組むだけ。呼ぶ側がキーでキャッシュする）。
import { HOME_COLOR_TEXT, HOME_MARKER_DISTANCE_STEP_M, HUD_COLOR_STRONG, HUD_COLOR_WARN, PLANE_DISTANCE_STEP_M, SHALLOW_WARN_STEP_M } from '../config/hud-text-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { DAWN_AIR_ENEMY } from '../core/dawn-air';
import { FF_OUT_IDENTIFIED, FF_STRAFE } from '../core/friendly';
import { CALL_DAWN, CALL_EXPENDED, CALL_FUEL, CALL_SUNK } from '../core/mission-flow';
import { SP_APPROACH, SP_LEAVING, SP_ORBIT, SP_OUT_LOST, SP_RUN } from '../core/seaplane';
import { SHALLOW_APPROACHING, SHALLOW_GROUNDED, SHALLOW_INSIDE } from '../core/shallows';
import { STORM_AHEAD, STORM_NEAR } from '../core/storm';
import {
  ADRIFT_EN, AGROUND_EN, AIR_RAID_TAG_EN, CALL_EN, FRIENDLY_EN, PLANE_EN, WAITING_EN, WARN_EN, bargesEn, friendlyAgainEn, friendlyGoneEn, friendlyNearEn, hitsEn, planeLeavingEn, planeNoWakeEn,
  planeSpottedEn, planeWakeEn, shipsSunkEn, shoalInEn, shoalNearEn, stormForecastEn, stormInEn, stormInFastEn, stormNearEn, stormNearFastEn, transportEn, warnShoalInEn, warnShoalNearEn, warnStormEn,
} from '../i18n/en/hud';
import { ESCORT_EN, ESCORT_RESULT_EN } from '../i18n/en/escort';
import { bargeHintEn } from '../i18n/en/barge';
import { ESCORT_DISTANCE_STEP_M, type HudLine } from './hud-lines';

/** 「帰投せよ」の理由（callLabel の英語）。convoyEn は輸送隊の決着の語（v0.11.0 S4a。ui/convoy-lines-en の convoyCallEn。無い任務は ''） */
export function callLabelEn(call: number, gunMission: boolean, convoyEn = ''): string {
  if (convoyEn !== '' && call === CALL_SUNK) return convoyEn;
  if (gunMission && call === CALL_SUNK) return CALL_EN.gunSunk;
  if (gunMission && call === CALL_EXPENDED) return CALL_EN.gunExpended;
  if (call === CALL_FUEL) return CALL_EN.fuel;
  if (call === CALL_DAWN) return CALL_EN.dawn;
  if (call === CALL_SUNK) return CALL_EN.sunk;
  return call === CALL_EXPENDED ? CALL_EN.expended : '';
}

/** 平常の行の頭（ui/dawn-lines の airRaidTagJa の英語。夜明けの後、敵の制空下の任務だけ） */
export function airRaidTagEn(t: BoatTelemetry): string {
  return t.dawn.reached && t.dawn.air === DAWN_AIR_ENEMY ? AIR_RAID_TAG_EN : '';
}

/** 攻撃中・識別中の行の後ろの警告（withWarnings の英語） */
export function withWarningsEn(text: string, t: BoatTelemetry, shallowStep: number, stormWarn: boolean, battery: boolean = true): string {
  if (battery && t.batteryInArc) text = `${text}${t.batteryAlerted ? WARN_EN.shoreGuns : WARN_EN.shoreArc}`;
  if (t.shallowState === SHALLOW_APPROACHING) return `${text}${warnShoalNearEn(shallowStep * SHALLOW_WARN_STEP_M)}`;
  if (t.shallowState === SHALLOW_INSIDE) return `${text}${warnShoalInEn(t.shallowSafeKt)}`;
  if (stormWarn) return `${text}${warnStormEn(t.stormSafeKt)}`;
  return text;
}

/** 味方機の 2 行目（friendlyLine の英語） */
export function friendlyLineEn(t: BoatTelemetry, ffLeft: number, shallowStep: number, stormWarn: boolean): HudLine {
  if (t.friendlyPhase === FF_STRAFE && t.friendlyPending) return { text: withWarningsEn(FRIENDLY_EN.identified, t, shallowStep, stormWarn), color: HOME_COLOR_TEXT };
  const text = t.friendlyPhase === FF_STRAFE ? FRIENDLY_EN.strafed : t.friendlyPasses > 0 ? friendlyAgainEn(ffLeft) : friendlyNearEn(ffLeft);
  return { text: withWarningsEn(text, t, shallowStep, stormWarn), color: HUD_COLOR_WARN };
}

/** 味方機の結果（friendlyResultLine の英語） */
export function friendlyResultLineEn(t: BoatTelemetry): HudLine {
  if (t.friendlyOutcome === FF_OUT_IDENTIFIED) return { text: FRIENDLY_EN.identified, color: HOME_COLOR_TEXT };
  return { text: friendlyGoneEn(t.friendlyPasses), color: HUD_COLOR_STRONG };
}

/** 夜の水上機の 2 行目（seaplaneLine の英語。distStep は PLANE_DISTANCE_STEP_M 刻みの切り上げ） */
export function seaplaneLineEn(t: BoatTelemetry, distStep: number, shallowStep: number, stormWarn: boolean): HudLine {
  const d = distStep * PLANE_DISTANCE_STEP_M;
  if (t.planePhase === SP_APPROACH && !t.planeLocked) {
    if (t.planeWake) return { text: planeWakeEn(d, t.planeWakeKt), color: HUD_COLOR_WARN };
    return { text: planeNoWakeEn(d), color: HUD_COLOR_STRONG };
  }
  if (t.planePhase === SP_LEAVING) {
    if (t.planeOutcome === SP_OUT_LOST) return { text: PLANE_EN.lost, color: HOME_COLOR_TEXT };
    return { text: planeLeavingEn(t.planeBombsDropped, t.planeBombsHit), color: HUD_COLOR_STRONG };
  }
  let text: string;
  if (t.planeBombAir) text = PLANE_EN.bombAway;
  else if (t.planePhase === SP_RUN) text = PLANE_EN.bombRun;
  else if (t.planePhase === SP_ORBIT && t.planeBombsDropped > 0) text = PLANE_EN.circling;
  else if (t.planeFlareOn) text = t.destroyerSunk ? PLANE_EN.flareSunk : PLANE_EN.flare;
  else text = t.planePhase === SP_APPROACH ? planeSpottedEn(d) : PLANE_EN.spotted;
  return { text: withWarningsEn(text, t, shallowStep, stormWarn), color: HUD_COLOR_WARN };
}

/** 暴風（stormLine の英語） */
export function stormLineEn(t: BoatTelemetry, warn: boolean, nearM: number): HudLine {
  const near = t.stormState === STORM_NEAR;
  if (warn) return { text: near ? stormNearFastEn(nearM, t.stormSafeKt) : stormInFastEn(t.stormSafeKt), color: HUD_COLOR_WARN };
  return { text: near ? stormNearEn(nearM, t.stormSafeKt) : stormInEn(t.stormSafeKt), color: HUD_COLOR_STRONG };
}

/** 浅瀬（shallowsLine の英語。どれでもなければ null） */
export function shallowsLineEn(t: BoatTelemetry, shallowStep: number): HudLine | null {
  if (t.shallowState === SHALLOW_APPROACHING) return { text: shoalNearEn(shallowStep * SHALLOW_WARN_STEP_M, t.shallowSafeKt), color: HUD_COLOR_WARN };
  if (t.shallowState === SHALLOW_INSIDE) return { text: shoalInEn(t.shallowSafeKt), color: HUD_COLOR_STRONG };
  if (t.shallowState === SHALLOW_GROUNDED) return { text: AGROUND_EN, color: HUD_COLOR_WARN };
  return null;
}

/** 魚雷の決着待ち・燃料切れの漂流（WAITING_LINE・ADRIFT_LINE の英語） */
export const WAITING_LINE_EN: Readonly<HudLine> = { text: WAITING_EN, color: HUD_COLOR_STRONG };
export const ADRIFT_LINE_EN: Readonly<HudLine> = { text: ADRIFT_EN, color: HUD_COLOR_WARN };

/** 平常の行（normalLineJa の英語）。大発の任務（us_03）は見えている大発が無く残りがあれば狩り場の手引き（v0.11.0 S5。i18n/en/barge） */
export function normalLineEn(t: BoatTelemetry, forecastM: number): string {
  const forecast = t.stormState === STORM_AHEAD ? stormForecastEn(t.stormNorth, forecastM) : '';
  const hint = t.gunMission && !t.enemySighted && t.bargesSunk + t.bargesBeached < t.bargesTotal;
  const ships = (t.shipsTotal > 1 ? shipsSunkEn(t.shipsSunk, t.shipsTotal) : '') + (t.transportEnabled ? transportEn(t.transportSunk) : '');
  const score = t.gunMission ? (hint ? bargeHintEn(t.bargeHint) : bargesEn(t.bargesSunk, t.bargesQuota)) : `${hitsEn(t.hits)}${ships}`;
  return `${airRaidTagEn(t)}${score}${forecast}`;
}

/** 僚艇が沈んだ後（escortLostLine の英語） */
export function escortLostLineEn(homeStep: number): HudLine {
  return { text: ESCORT_EN.lost(homeStep * HOME_MARKER_DISTANCE_STEP_M), color: HUD_COLOR_WARN };
}

/** 僚艇が離れすぎ（escortLagLine の英語） */
export function escortLagLineEn(t: BoatTelemetry, lagStep: number, shallowStep: number, stormWarn: boolean): HudLine {
  return { text: withWarningsEn(ESCORT_EN.lag(lagStep * ESCORT_DISTANCE_STEP_M), t, shallowStep, stormWarn), color: HUD_COLOR_WARN };
}

/** 僚艇が撃たれた直後（escortHitLine の英語。夜明けの後の空襲の下は転舵の勧め） */
export function escortHitLineEn(t: BoatTelemetry): HudLine {
  const air = t.dawn.reached && t.dawn.air === DAWN_AIR_ENEMY && t.dawn.strikeEnabled;
  return { text: ESCORT_EN.hit(Math.ceil(t.escortHp), t.escortHpMax, air), color: HUD_COLOR_WARN };
}

/** Result の僚艇の行（escortResultLine の英語） */
export function escortResultLineEn(r: { hpLeft: number; hpMax: number; hits: number; damage: number; maxDistM: number; sunk: boolean; sunkAtS: number }, detections: number, destroyerSunk: boolean): string {
  const seen = detections === 0 ? ESCORT_RESULT_EN.unseen : ESCORT_RESULT_EN.seen(detections, destroyerSunk);
  if (r.sunk) return ESCORT_RESULT_EN.sunk(Math.round(r.sunkAtS), r.hits, seen);
  const hit = r.hits > 0 ? ESCORT_RESULT_EN.hits(r.hits, Math.round(r.damage)) : ESCORT_RESULT_EN.noHits;
  return ESCORT_RESULT_EN.afloat(Math.ceil(r.hpLeft), r.hpMax, hit, Math.round(r.maxDistM), seen);
}
