// 救助の任務（us_07）の英語（v0.11.0 S5）: ui/rescue-texts の rescueLine・rescueStandingJa・rescueMissionLineJa・rescueCallHeadJa・rescueClockJa・rescueBannerLines と
// ui/rescue-result の本文・味方の艇の行・状況の頭・救助の時間の行と同じ分かれ・同じ色・同じ数。句は i18n/en/rescue。出来事の文は ui/rescue-lines の時計が出来事の時に今の言語で 1 回組む。
// Phaser・DOM を読まない。
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { DawnResult } from '../core/dawn-air';
import { CALL_DAWN, CALL_FUEL, CALL_SUNK } from '../core/mission-flow';
import type { RescueResult, RescueTelemetry } from '../core/rescue-telemetry';
import { RESCUE_BANNER_EN, RESCUE_CALL_EN, RESCUE_RESULT_EN, RESCUE_STANDING_EN, objectiveRescueEn } from '../i18n/en/rescue';
import type { HudLine } from './hud-lines';
import { withWarningsEn } from './hud-lines-en';
import type { PtResult } from './result-types';
import {
  RESCUE_EV_NONE, RESCUE_EV_OBJECTIVE, RESCUE_EV_RETREAT, S_FULL, S_NEAR, S_PICK, S_RING, S_TRANSFER, rescueCallOf, rescueEventUrgent, standingSub, type RescueLineView,
} from './rescue-texts';

/** 隊の名の日本語の値（記録の name_short_ja。表の鍵＝i18n/en/rescue の rescueBoatEn。無ければ ''） */
export const rescueBoatJaOf = (t: BoatTelemetry): string => (t.ptNames ? t.ptNames.nameJa : '');

/** 常の文の本文（rescueStandingBodyJa の英語） */
export function rescueStandingBodyEn(r: RescueTelemetry): string {
  const sub = standingSub(r);
  const k = r.pickupMaxKt;
  if (sub === S_TRANSFER) return RESCUE_STANDING_EN.transfer(r.fitchJa, k);
  if (sub === S_PICK) return RESCUE_STANDING_EN.pick(r.nearCount, k);
  if (sub === S_FULL) return RESCUE_STANDING_EN.full(r.fitchJa);
  if (sub === S_RING) return RESCUE_STANDING_EN.ring(r.fitchJa, k);
  if (sub === S_NEAR) return RESCUE_STANDING_EN.near(r.nearCount, k);
  if (r.objectiveReached) return RESCUE_STANDING_EN.done;
  return r.aboard > 0 ? RESCUE_STANDING_EN.aboard(r.fitchJa) : RESCUE_STANDING_EN.plain;
}

/** 常の文（rescueStandingJa の英語。後ろに今の沿岸砲の句） */
export function rescueStandingEn(t: BoatTelemetry): string {
  return withWarningsEn(rescueStandingBodyEn(t.rescue!), t, 0, false, true);
}

/** 4 行目の任務の行（rescueMissionLineJa の英語） */
export function rescueMissionLineEn(r: RescueTelemetry): string {
  return objectiveRescueEn(r.aboard, r.capacity, r.delivered, r.objective, r.onWater);
}

/** モード 46・47 の行（rescueLine の英語。出来事の文は時計が今の言語で組んだ物） */
export function rescueLineEn(t: BoatTelemetry, standing: boolean, c: RescueLineView | undefined): HudLine | null {
  if (!t.rescue) return null;
  if (standing) return { text: rescueStandingEn(t), color: HUD_COLOR_STRONG };
  if (!c || c.kind === RESCUE_EV_NONE) return null;
  const color = rescueEventUrgent(c.kind) ? HUD_COLOR_WARN : c.kind === RESCUE_EV_RETREAT || c.kind === RESCUE_EV_OBJECTIVE ? HOME_COLOR_TEXT : HUD_COLOR_STRONG;
  return { text: c.text, color };
}

/** 呼びかけの行の頭（rescueCallHeadJa の英語。後ろは returnHomeEn） */
export function rescueCallHeadEn(t: BoatTelemetry): string {
  const c = rescueCallOf(t);
  if (c === CALL_FUEL) return RESCUE_CALL_EN.fuel;
  if (c === CALL_DAWN) return RESCUE_CALL_EN.over;
  return c === CALL_SUNK ? RESCUE_CALL_EN.delivered(t.rescue!.objective) : '';
}

/** 救助の時間の終わりの帯（rescueBannerLines の英語） */
export function rescueBannerLinesEn(t: BoatTelemetry): readonly string[] {
  const r = t.rescue!;
  const p = t.pt;
  const sboat = p.enabled && p.alive > 0 ? RESCUE_BANNER_EN.sboatGone(rescueBoatJaOf(t), p.leaveDirJa) : '';
  const home = r.aboard > 0 ? RESCUE_BANNER_EN.aboard(r.aboard, r.fitchJa) : RESCUE_BANNER_EN.home;
  return [RESCUE_BANNER_EN.title, RESCUE_BANNER_EN.rest(r.friendlyCount > 0 ? r.friendlyJa : null, sboat), home];
}

/** Result の 1 行目（rescueSurvivorLineJa の英語） */
export function rescueSurvivorLineEn(r: RescueResult, returned = false): string {
  const parts = [RESCUE_RESULT_EN.toFitch(r.fitchJa, r.delivered - r.deliveredAtReturn)];
  if (r.deliveredAtReturn > 0) parts.push(RESCUE_RESULT_EN.atHome(r.deliveredAtReturn));
  if (r.lostShell > 0) parts.push(RESCUE_RESULT_EN.shelled(r.lostShell));
  if (r.lostSunk > 0) parts.push(RESCUE_RESULT_EN.sunk(r.lostSunk));
  if (r.aboard > 0) parts.push(RESCUE_RESULT_EN.aboard(r.aboard));
  if (r.byOthers > 0) parts.push(RESCUE_RESULT_EN.others(r.byOthers));
  if (r.onWater > 0) parts.push(returned ? RESCUE_RESULT_EN.leftTo(r.friendlyBoats > 0 ? r.friendlyJa : null, r.onWater) : RESCUE_RESULT_EN.inWater(r.onWater));
  return RESCUE_RESULT_EN.survivors(parts);
}

/** 味方の艇の行（rescueFriendlyLineJa の英語。0 なら null） */
export function rescueFriendlyLineEn(r: RescueResult): string | null {
  return r.friendlyPicked > 0 ? RESCUE_RESULT_EN.friendly(r.friendlyJa, r.friendlyBoats, r.friendlyPicked) : null;
}

/** 本文の 4 行（rescueResultLines の英語） */
export function rescueResultLinesEn(r: RescueResult, pt: PtResult | null, returned = false): [string, string, string, string] {
  const hazard = RESCUE_RESULT_EN.hazard(r.minesSeen, r.minesPlaced, r.minesBlown, r.batteryShots, r.batterySeaShots, r.batteryHits);
  const fight = pt ? RESCUE_RESULT_EN.fight(pt.passes, pt.hits) : '';
  const sboats = RESCUE_RESULT_EN.sboats(pt?.nameJa ?? '', r.sboats, r.sboatWave2, fight, r.fitchJa, r.sboatRetreated, pt ? pt.retired : 0, pt ? pt.sunk : 0);
  return [rescueSurvivorLineEn(r, returned), hazard, sboats, RESCUE_RESULT_EN.assumption];
}

/** 状況の行の頭（rescueHeadJa の英語） */
export const rescueHeadEn = (r: RescueResult): string => RESCUE_RESULT_EN.head(r.delivered, r.objective);

/** 救助の時間の行（rescueTimeLineJa の英語。無ければ null） */
export function rescueTimeLineEn(d: DawnResult, returned: boolean): string | null {
  if (!d.reached) return returned ? RESCUE_RESULT_EN.timeLeft(Math.ceil(d.timeLeftAtEndS)) : null;
  return RESCUE_RESULT_EN.timeOver(Math.round(d.daylightS), returned);
}
