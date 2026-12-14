// 夜明けの HUD の英語（v0.11.0 S3a）: ui/dawn-lines の clockJa・dawnCallLabel・callLineText・strikeLine・dawnBannerLines・shipsGoneStatusJa と同じ分かれ・同じ色で、
// 句は i18n/en/hud。呼ぶ側（ui/dawn-clock・ui/mission-line・ui/mission-line-air・ui/dawn-banner・ui/boat-hud）が isEn() ? 英語 : 日本語 で選ぶ。キーは日本語と同じ（clockKey・strikeKey）。
// 任務の固有の枝（輸送隊 jp_01・揚陸 jp_04・昼の退避 jp_03 の帯は S4、救助 us_07・報告 us_05・止まった艦 us_06 の帯は S5）も英語（日本語の関数へは渡さない）。
// Result の夜明けの行（dawnResultLine の英語）は v0.11.0 S3b。Phaser・DOM を読まない。
import { HOME_MARKER_DISTANCE_STEP_M, HUD_COLOR_STRONG, HUD_COLOR_WARN, PLANE_DISTANCE_STEP_M } from '../config/hud-text-config';
import { AS_T_FALLING, AS_T_INBOUND, AS_T_ORBIT, AS_T_RUN } from '../core/air-strike';
import type { BoatTelemetry } from '../core/boat-motion';
import { DAWN_AIR_ENEMY, DAWN_AIR_NONE, DAWN_AIR_OWN, type DawnResult, type DawnTelemetry } from '../core/dawn-air';
import { CALL_DAWN } from '../core/mission-flow';
import {
  CALL_EN, DAWN_BANNER_EN, STRIKE_ESCORT_FALL_EN, bargesLandedEn, bargesToShoreEn, dawnClockAfterEn, dawnClockBeforeEn, dawnNoPlanesEn, dawnRaidSubEn, dawnRetireEn, raidClockAfterEn,
  raidClockLeftEn, returnHomeEn, shipsGoneEn, strikeEscortRunEn, strikeEscortTagEn, strikeFallEn, strikeInboundEn, strikeOrbitEn, strikeRestEn, strikeRunEn,
  dawnLabelEn,
} from '../i18n/en/hud';
import { dirEn } from '../i18n/en/briefing';
import { SEP } from '../i18n/en/format';
import { DAWN_RESULT_EN } from '../i18n/en/result';
import { RESULT_DODGE_SHOWN } from './dawn-lines';
import { anchorWithdrawEn } from './anchor-lines-en';
import { reconCallEn } from './recon-lines-en';
import { rescueBannerLinesEn, rescueCallHeadEn } from './rescue-lines-en';
import { rescueClockEn } from '../i18n/en/rescue';
import { convoyLeftStep, convoyWaiting } from './convoy-lines';
import { convoyCallEn, convoyWaitShoreEn } from './convoy-lines-en';
import { evacSettleBannerLinesEn } from './evac-lines-en';
import { landingCallWaits, landingLeftS } from './landing-lines';
import { landingCallEn, landingWaitCallEn } from './landing-lines-en';
import { mssJa } from './evac-text';
import type { HudLine } from './hud-lines';
import { callLabelEn, withWarningsEn } from './hud-lines-en';

/** 左上の時計（clockJa の英語）。救助の任務（us_07）は v0.11.0 S5 から英語（i18n/en/rescue） */
export function clockEn(t: BoatTelemetry): string {
  if (t.rescue) return rescueClockEn(t.dawn.reached, t.dawn.reached ? mssJa(Math.floor(t.dawn.daylightS)) : mssJa(Math.max(0, Math.ceil(t.timeLeftS))));
  if (t.dawn.dayStart) return t.dawn.reached ? raidClockAfterEn(mssJa(Math.floor(t.dawn.daylightS))) : raidClockLeftEn(mssJa(Math.max(0, Math.ceil(t.timeLeftS))));
  return t.dawn.reached ? dawnClockAfterEn(Math.floor(t.dawn.daylightS)) : dawnClockBeforeEn(Math.max(0, Math.ceil(t.timeLeftS)));
}

/** 「帰投せよ」の理由（dawnCallLabel の英語。air は夜明けの後なら t.dawn.air、前なら DAWN_AIR_NONE。convoyEn は輸送隊の決着の語） */
export function dawnCallLabelEn(call: number, gunMission: boolean, air: number, convoyEn = ''): string {
  if (call === CALL_DAWN && air === DAWN_AIR_ENEMY) return CALL_EN.raid;
  if (call === CALL_DAWN && air === DAWN_AIR_OWN) return CALL_EN.dawnOwn;
  return callLabelEn(call, gunMission, convoyEn);
}

/** 呼びかけの行（callLineText の英語）。輸送隊（jp_01）の決着の語と決着の前の夜明け近しの待ちも英語（v0.11.0 S4a）。揚陸（jp_04）は S4b から英語。救助・報告の任務は S5 から英語 */
export function callLineTextEn(t: BoatTelemetry, call: number, homeStep: number): string {
  if (t.rescue) return `${rescueCallHeadEn(t)}${returnHomeEn(homeStep * HOME_MARKER_DISTANCE_STEP_M)}`; // 救助の任務（v0.11.0 S5。ui/rescue-lines-en）
  const head = dawnCallLabelEn(call, t.gunMission, t.dawn.reached ? t.dawn.air : DAWN_AIR_NONE, t.convoy.enabled ? convoyCallEn(t.convoy) : t.landing.enabled ? landingCallEn(t.landing) : reconCallEn(t));
  if (call === CALL_DAWN && convoyWaiting(t.convoy)) return `${head}${convoyWaitShoreEn(convoyLeftStep(t.convoy))}`;
  if (landingCallWaits(t.landing, call)) return `${head}${landingWaitCallEn(call, landingLeftS(t.landing), t.ally)}`;
  return `${head}${returnHomeEn(homeStep * HOME_MARKER_DISTANCE_STEP_M)}`;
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

/** 夜明けの帯（dawnBannerLines の英語）。救助（us_07）・止まった艦（us_06）の帯は S5 まで日本語。昼の退避（jp_03）の決着の帯は S4b から ui/evac-lines-en */
export function dawnBannerLinesEn(t: BoatTelemetry): readonly string[] {
  const d = t.dawn;
  if (d.dayStart && t.evac.enabled && !t.rescue) return evacSettleBannerLinesEn(t.evac, d.air === DAWN_AIR_ENEMY && d.strikeEnabled ? dawnRaidSubEn(d.nameJa, d.count, d.fromJa) : '');
  if (t.rescue) return rescueBannerLinesEn(t); // 救助の任務（v0.11.0 S5。ui/rescue-lines-en）
  const withdraw = anchorWithdrawEn(t, withdrawBannerEn(t)); // 止まった艦の任務（v0.11.0 S5。ui/anchor-lines-en。ほかの任務は同じ文）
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

/** 夜明けに退いた敵の尾（withdrawResultJa の英語。方角は i18n/en/briefing の dirEn） */
function withdrawResultEn(d: DawnResult): string {
  let s = '';
  if (d.shipsWithdrawn > 0) s += `${SEP}${DAWN_RESULT_EN.shipsWithdrew(dirEn(d.retireJa), d.shipsWithdrawn, d.transportWithdrawn)}`;
  else if (d.transportWithdrawn) s += `${SEP}${DAWN_RESULT_EN.transportWithdrew(dirEn(d.retireJa))}`;
  if (d.bargesHidden > 0) s += `${SEP}${DAWN_RESULT_EN.bargesHid(d.bargesHidden)}`;
  return s;
}

/** Result の夜明けの行（dawnResultLine の英語。同じ分かれ・同じ数。無ければ null） */
export function dawnResultLineEn(d: DawnResult, returned: boolean, cleared = false): string | null {
  const w = withdrawResultEn(d);
  if (!d.reached || !d.caughtOutside) return returned ? `${DAWN_RESULT_EN.before(cleared, Math.ceil(d.timeLeftAtEndS))}${w}` : null;
  const s = Math.round(d.daylightS);
  const k = d.strike;
  if (d.air !== DAWN_AIR_ENEMY || !k) return `${DAWN_RESULT_EN.after(s)}${SEP}${DAWN_RESULT_EN.noPlanes(dawnLabelEn(d.labelJa))}${w}`;
  const shown = k.dodgeS.slice(0, RESULT_DODGE_SHOWN);
  const dodge = shown.length > 0 ? `${SEP}${DAWN_RESULT_EN.dodge(shown.map((x) => (Number.isNaN(x) ? '—' : x.toFixed(1))).join('/'))}` : '';
  const head = `${DAWN_RESULT_EN.after(s)}${SEP}${DAWN_RESULT_EN.raid(k.waves)}${SEP}`;
  if (k.vip) return `${head}${DAWN_RESULT_EN.bombsVip(k.bombs, k.bombs - k.bombsAtEscort, k.bombsAtEscort)}${SEP}${DAWN_RESULT_EN.hitsVip(k.hitsPlayer, k.hitsEscort)}${dodge}${w}`;
  return `${head}${DAWN_RESULT_EN.bombs(k.bombs)}${SEP}${DAWN_RESULT_EN.hits(k.hitsPlayer)}${dodge}${w}`;
}
