// 夜明けの HUD の英語（v0.11.0 S3a）: ui/dawn-lines の clockJa・dawnCallLabel・callLineText・strikeLine・dawnBannerLines・shipsGoneStatusJa と同じ分かれ・同じ色で、
// 句は i18n/en/hud。呼ぶ側（ui/dawn-clock・ui/mission-line・ui/mission-line-air・ui/dawn-banner・ui/boat-hud）が isEn() ? 英語 : 日本語 で選ぶ。キーは日本語と同じ（clockKey・strikeKey）。
// 任務の固有の枝（救助 us_07・輸送隊 jp_01・揚陸 jp_04・報告 us_05・昼の退避 jp_03 の帯・止まった艦 us_06 の帯）は S4・S5 まで日本語の関数へ渡す（英語の画面にまだ日本語が出る所）。
// Result の夜明けの行は S3b。Phaser・DOM を読まない。
import { HOME_MARKER_DISTANCE_STEP_M, HUD_COLOR_STRONG, HUD_COLOR_WARN, PLANE_DISTANCE_STEP_M } from '../config/hud-text-config';
import { AS_T_FALLING, AS_T_INBOUND, AS_T_ORBIT, AS_T_RUN } from '../core/air-strike';
import type { BoatTelemetry } from '../core/boat-motion';
import { DAWN_AIR_ENEMY, DAWN_AIR_NONE, DAWN_AIR_OWN, type DawnTelemetry } from '../core/dawn-air';
import { CALL_DAWN } from '../core/mission-flow';
import {
  CALL_EN, DAWN_BANNER_EN, STRIKE_ESCORT_FALL_EN, bargesLandedEn, bargesToShoreEn, dawnClockAfterEn, dawnClockBeforeEn, dawnNoPlanesEn, dawnRaidSubEn, dawnRetireEn, raidClockAfterEn,
  raidClockLeftEn, returnHomeEn, shipsGoneEn, strikeEscortRunEn, strikeEscortTagEn, strikeFallEn, strikeInboundEn, strikeOrbitEn, strikeRestEn, strikeRunEn,
} from '../i18n/en/hud';
import { callLineText, clockJa, dawnBannerLines } from './dawn-lines';
import { mssJa } from './evac-text';
import type { HudLine } from './hud-lines';
import { callLabelEn, withWarningsEn } from './hud-lines-en';

/** 左上の時計（clockJa の英語）。救助の任務（us_07）の時計は S5 まで日本語 */
export function clockEn(t: BoatTelemetry): string {
  if (t.rescue) return clockJa(t);
  if (t.dawn.dayStart) return t.dawn.reached ? raidClockAfterEn(mssJa(Math.floor(t.dawn.daylightS))) : raidClockLeftEn(mssJa(Math.max(0, Math.ceil(t.timeLeftS))));
  return t.dawn.reached ? dawnClockAfterEn(Math.floor(t.dawn.daylightS)) : dawnClockBeforeEn(Math.max(0, Math.ceil(t.timeLeftS)));
}

/** 「帰投せよ」の理由（dawnCallLabel の英語。air は夜明けの後なら t.dawn.air、前なら DAWN_AIR_NONE） */
export function dawnCallLabelEn(call: number, gunMission: boolean, air: number): string {
  if (call === CALL_DAWN && air === DAWN_AIR_ENEMY) return CALL_EN.raid;
  if (call === CALL_DAWN && air === DAWN_AIR_OWN) return CALL_EN.dawnOwn;
  return callLabelEn(call, gunMission);
}

/** 呼びかけの行（callLineText の英語）。救助・輸送隊・揚陸・報告の任務は S4・S5 まで日本語 */
export function callLineTextEn(t: BoatTelemetry, call: number, homeStep: number): string {
  if (t.rescue || t.convoy.enabled || t.landing.enabled || t.recon) return callLineText(t, call, homeStep);
  return `${dawnCallLabelEn(call, t.gunMission, t.dawn.reached ? t.dawn.air : DAWN_AIR_NONE)}${returnHomeEn(homeStep * HOME_MARKER_DISTANCE_STEP_M)}`;
}

/** 夜明けに岸へ隠れる大発の後ろ書き（bargeHideTagJa の英語。キーは日本語の bargeHideTagKey） */
function bargeHideTagEn(d: DawnTelemetry, landedShow: boolean): string {
  if (d.bargesRunning > 0) return bargesToShoreEn(d.bargesRunning);
  return landedShow && d.bargesHidden > 0 ? bargesLandedEn(d.bargesHidden) : '';
}

/** 夜明けの空襲の 2 行目（strikeLine の英語。同じ分かれ・同じ色） */
export function strikeLineEn(t: BoatTelemetry, shallowStep: number, stormWarn: boolean, escortHit: boolean, landedShow: boolean = false): HudLine {
  const d = t.dawn;
  let text: string;
  let warn = true;
  if (d.threat === AS_T_FALLING) text = d.toEscort ? STRIKE_ESCORT_FALL_EN : strikeFallEn(d.fallingArc);
  else if (d.threat === AS_T_RUN) text = d.toEscort ? strikeEscortRunEn(d.plane) : strikeRunEn(d.plane);
  else if (d.threat === AS_T_INBOUND) text = strikeInboundEn(d.count, d.fromJa, Math.ceil(d.inboundDistM / PLANE_DISTANCE_STEP_M) * PLANE_DISTANCE_STEP_M, d.dayStart);
  else if (d.threat === AS_T_ORBIT) {
    text = strikeOrbitEn(d.plane, d.bombsLeft);
    warn = false;
  } else {
    text = strikeRestEn(Math.ceil(Number.isNaN(d.restS) ? 0 : d.restS));
    warn = false;
  }
  if (t.escortEnabled && !t.escortSunk) text += strikeEscortTagEn(escortHit, Math.ceil(t.escortHp));
  const tag = bargeHideTagEn(d, landedShow);
  text += tag;
  return { text: withWarningsEn(text, t, shallowStep, stormWarn, tag === ''), color: warn || escortHit ? HUD_COLOR_WARN : HUD_COLOR_STRONG };
}

/** 夜明けに敵が退く任務の帯の行（withdrawBannerJa の英語。退く相手が残っていなければ ''） */
function withdrawBannerEn(t: BoatTelemetry): string {
  const d = t.dawn;
  if (d.ships === 'retire' && d.forceJa && d.retireJa && !t.destroyerSunk) return dawnRetireEn(d.forceJa, d.retireJa, t.torpedoesLeft > 0);
  return d.ships === 'hide' && t.bargesSunk + t.bargesBeached < t.bargesTotal ? DAWN_BANNER_EN.hideBarges : '';
}

/** 夜明けの帯（dawnBannerLines の英語）。救助（us_07）・昼の退避（jp_03）・止まった艦（us_06）の帯は S4・S5 まで日本語 */
export function dawnBannerLinesEn(t: BoatTelemetry): readonly string[] {
  const d = t.dawn;
  if (t.rescue || (d.dayStart && t.evac.enabled) || t.anchor) return dawnBannerLines(t);
  const withdraw = withdrawBannerEn(t);
  if (d.air === DAWN_AIR_ENEMY && d.strikeEnabled) {
    const sub = dawnRaidSubEn(d.nameJa, d.count, d.fromJa);
    if (d.vip && t.escortEnabled && !t.escortSunk) return [DAWN_BANNER_EN.raid, sub, DAWN_BANNER_EN.escort];
    return withdraw ? [DAWN_BANNER_EN.raid, sub, withdraw] : [DAWN_BANNER_EN.raid, sub];
  }
  return withdraw ? [DAWN_BANNER_EN.plain, dawnNoPlanesEn(d.labelJa, false), withdraw] : [DAWN_BANNER_EN.plain, dawnNoPlanesEn(d.labelJa, true)];
}

/** 夜明けに退いて狙う艦がいなくなった後の 3 行目（shipsGoneStatusJa の英語） */
export function shipsGoneStatusEn(d: DawnTelemetry): string {
  return shipsGoneEn(d.forceJa, d.retireJa);
}
