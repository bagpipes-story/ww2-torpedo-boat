// 空襲下の退避（jp_03）の Result の文の英語（v0.11.0 S4b）: 本文の頭の 4 行・時の 2 行・得点の項（ui/evac-result と同じ分かれ。句は i18n/en/evac）。
// 呼ぶ側（ui/result-body-en・ui/result-lines-en）が英語の時だけ使う。Phaser も DOM を読む config も使わない（tests から型検査ごと読める）。
import { DAWN_AIR_ENEMY, type DawnResult } from '../core/dawn-air';
import { EVR_ENTERING, EVR_HAULING, EVR_HIDDEN, EVR_NONE, EVR_OUTSIDE, evacScoredBoats, type EvacResult } from '../core/evac-result';
import type { MissionEndReason } from '../core/mission-flow';
import { EVAC_RESULT_EN, evacGroupNameEn, evacShelterNameEn } from '../i18n/en/evac';
import { mssJa } from './evac-text';

/** 時の行の追撃の転舵を出す数（ui/evac-result と同じ 8 発） */
const EVAC_DODGE_SHOWN = 8;

/** 本文の頭の 4 行（evacResultLines の英語） */
export function evacResultLinesEn(e: EvacResult, achieved: boolean): [string, string, string, string] {
  const tail = achieved ? EVAC_RESULT_EN.hid(e.quota) : e.survivors < e.quota ? EVAC_RESULT_EN.short(e.quota) : EVAC_RESULT_EN.unhidden;
  return [
    EVAC_RESULT_EN.head(e.survivors, e.total, e.historical, tail),
    EVAC_RESULT_EN.places(e.cave, e.cover, e.outside, e.total - e.survivors, e.byGroup.join(EVAC_RESULT_EN.byGroupJoin)),
    EVAC_RESULT_EN.flights(e.lost, e.aimed, e.again, e.downed + e.chaseDowned, e.chaseDowned),
    EVAC_RESULT_EN.record(e.came, e.bombs, e.boatHits, e.switches, e.promotions),
  ];
}

/** 決着の時に外だった隊の、その後 */
function afterEn(reason: MissionEndReason, returned: boolean): string {
  return returned ? EVAC_RESULT_EN.hidLater : reason === 'adrift' ? EVAC_RESULT_EN.adrift : EVAC_RESULT_EN.sunk;
}

/** 時の行（evacTimeLineJa の英語） */
export function evacTimeLineEn(e: EvacResult, d: DawnResult, reason: MissionEndReason, returned: boolean): string {
  if (e.settlePlace === EVR_NONE) return e.survivors === 0 ? EVAC_RESULT_EN.allSunk(e.total, Math.ceil(d.timeLeftAtEndS)) : EVAC_RESULT_EN.sinking;
  const sure = EVAC_RESULT_EN.sure(e.settleSurvivors);
  const g = evacGroupNameEn(e.settleGroupJa);
  const p = evacShelterNameEn(e.settleShelterJa);
  if (e.settleEarly) return EVAC_RESULT_EN.early(mssJa(d.timeLeftAtEndS), p, g, sure);
  if (e.settlePlace === EVR_HIDDEN) return EVAC_RESULT_EN.hidden(p, g, sure);
  if (e.settlePlace === EVR_HAULING) return EVAC_RESULT_EN.hauling(p, g, sure);
  if (e.settlePlace === EVR_ENTERING) return EVAC_RESULT_EN.entering(p, g, sure);
  return EVAC_RESULT_EN.outside(g, sure, afterEn(reason, returned), e.settleSurvivors - e.survivors, e.survivors);
}

/** 追撃の行（evacStrikeLineJa の英語。来ない夜は ''） */
export function evacStrikeLineEn(e: EvacResult, d: DawnResult): string {
  const k = d.air === DAWN_AIR_ENEMY ? d.strike : null;
  if (e.settlePlace !== EVR_OUTSIDE || !k) return '';
  const shown = k.dodgeS.slice(0, EVAC_DODGE_SHOWN);
  const dodge = shown.length > 0 ? EVAC_RESULT_EN.dodge(shown.map((x) => (Number.isNaN(x) ? '—' : x.toFixed(1))).join('/')) : '';
  return EVAC_RESULT_EN.strike(k.waves, k.bombs, k.hitsPlayer, dodge);
}

/** Result の時の 2 行（evacTimeLinesJa の英語） */
export function evacTimeLinesEn(e: EvacResult, d: DawnResult, reason: MissionEndReason, returned: boolean): [string, string] {
  return [evacTimeLineEn(e, d, reason, returned), evacStrikeLineEn(e, d)];
}

/** 得点の行の達成と残った艇の項（evacScorePartJa の英語） */
export function evacScorePartEn(e: EvacResult, objective: number, deliveries: number, perBoat: number): string {
  return EVAC_RESULT_EN.score(objective, deliveries, evacScoredBoats(e), perBoat);
}
