// Result の行の英語（v0.11.0 S3b）: ui/result-lines の見出し・スコア・得点の内訳・得点の後の節の行と、ui/result-heading・ui/hud-lines の seaplaneResultLine の英語。
// 日本語と同じ分かれ・同じ数・同じ順。句は i18n/en/result。isEn() ? 英語 : 日本語 で選ぶのは ui/result-view-data の buildResultDoc（v0.13.6。置き方・絵・色はその先で両方に同じ物）。
// 任務の固有の枝（救助 us_07 の頭・時の行、僚艇 us_01 の行、退避 jp_03 の得点と時の行、揚陸 jp_04 の頭）は S4b・S5 まで日本語の関数へ渡す（英語の画面にまだ日本語が出る所）。
// 米PT・輸送隊（jp_01・jp_05）の頭は v0.11.0 S4a から英語（ui/pt-lines-en・ui/convoy-lines-en）。Phaser・DOM を読まない（tests から型検査ごと読める）。
import { FF_IDLE, FF_OUT_GAVE_UP, FF_OUT_IDENTIFIED } from '../core/friendly';
import type { MissionEndReason } from '../core/mission-flow';
import type { ScoreBreakdown, ScoringParams } from '../core/scoring';
import { SP_OUT_BOMBED } from '../core/seaplane';
import { SEP } from '../i18n/en/format';
import {
  EVADE_AFTER_DAWN_EN, FRIENDLY_RESULT_EN, HEAD_EN, PLANE_RESULT_EN, POINTS_EN, RETURN_EN, RING_EN, SHIPS_EN, STORM_RESULT_EN, afterFactorEn, crewResultEn, scoreEn, shipsSunkOfEn, statusLineEn,
} from '../i18n/en/result';
import { convoyHeadEn } from './convoy-lines-en';
import { dawnResultLineEn } from './dawn-lines-en';
import { evacScorePartEn, evacTimeLinesEn } from './evac-result-en';
import { escortResultLineEn } from './hud-lines-en';
import { landingHeadEn } from './landing-result-en';
import type { MissionResult } from './mission-result';
import { ptHeadEn } from './pt-lines-en';
import { rescueHeadingEn } from './rescue-result';
import { rescueHeadEn, rescueTimeLineEn } from './rescue-lines-en';
import { resultDawnSuffixS, resultEvadeLostAtDawn, resultHeadingEn } from './result-heading';
import { resultRingStepM } from './result-lines';
import type { ResultRowKind, ResultTailRow } from './result-doc';
import { resultCustomTagEn, storeResultPartEn } from './store-texts';

/** 見出しの 1 行（resultHeadLineJa の英語。救助の任務は ui/rescue-result の rescueHeadingEn） */
export function resultHeadLineEn(r: MissionResult, achieved: boolean, hardV: boolean): string {
  return (r.rescue ? rescueHeadingEn(r, r.rescue, hardV) : resultHeadingEn(achieved, r.reason, resultDawnSuffixS(r.returned, r.dawn), hardV, r.sortie.historical, r.evac !== undefined, r.anchor !== undefined || r.recon !== undefined)) + resultCustomTagEn(r.sortie);
}

/** スコアの行（resultScoreLineJa の英語） */
export function resultScoreLineEn(r: MissionResult, score: ScoreBreakdown): string {
  return `${scoreEn(score.total)}${r.store ? storeResultPartEn(r.store) : ''}`;
}

/** 得点の内訳の行（resultPointsLineJa の英語。空襲下の退避 jp_03 の残った艇の項は S4 まで日本語） */
export function resultPointsLineEn(r: MissionResult, score: ScoreBreakdown, scoringParams: ScoringParams): string {
  const h = r.hunt;
  const evadePart = scoringParams.evadeByType[r.missionType] === undefined ? '' : `${SEP}${POINTS_EN.evasion} ${score.evade}${resultEvadeLostAtDawn(score.evade, r) ? EVADE_AFTER_DAWN_EN : ''}`;
  const transportPart = r.transportEnabled ? `${SEP}${POINTS_EN.transport} ${score.kills}` : '';
  const ptKillPart = r.pt && r.pt.gunEnabled ? `${SEP}${POINTS_EN.sunk} ${score.kills}` : '';
  const convoyPart = r.rescue ? `${SEP}${POINTS_EN.rescued} ${score.deliveries}` : r.convoy ? `${SEP}${POINTS_EN.landed} ${score.deliveries}` : r.landing ? `${SEP}${POINTS_EN.unloaded} ${score.deliveries}` : '';
  const objective = `${POINTS_EN.objective} ${score.objective}`;
  const objPart = r.evac
    ? evacScorePartEn(r.evac, score.objective, score.deliveries, scoringParams.evacBoatPoints)
    : h
      ? `${objective}${SEP}${POINTS_EN.kills} ${score.kills}`
      : r.pt
        ? `${objective}${convoyPart}${ptKillPart}${evadePart}`
        : r.patrol
          ? `${objective}${evadePart}`
          : `${r.escort ? POINTS_EN.objective : r.recon ? POINTS_EN.report : POINTS_EN.sunk} ${score.objective}${SEP}${POINTS_EN.hits} ${score.hits}${transportPart}${r.recon ? `${SEP}${POINTS_EN.sunk} ${score.kills}` : ''}${evadePart}`;
  const after = r.returned && r.dawn.caughtOutside ? afterFactorEn(r.evac ? 'raid' : r.rescue ? 'rescue' : 'dawn', scoringParams.afterDawnFactor) : '';
  return `${resultHomeEn(r)} ${score.survival}${after}${SEP}${objPart}${SEP}${POINTS_EN.fuel} ${score.fuel}${SEP}${POINTS_EN.crew} ${score.crew}`;
}

function resultHomeEn(r: MissionResult): string {
  return r.evac ? POINTS_EN.cover : POINTS_EN.return;
}

/** 「帰投: あり／なし／不要」の値（resultReturnJa の英語） */
export function resultReturnEn(reason: MissionEndReason, returned: boolean): string {
  return reason === 'cleared' ? RETURN_EN.notNeeded : returned ? RETURN_EN.yes : RETURN_EN.no;
}

/** 艦の頭（resultShipsJa の英語。1 隻は沈み始めた駆逐艦の数で、夜明けに退いた艦は withdrew） */
export function resultShipsEn(r: Pick<MissionResult, 'shipsTotal' | 'shipsSunk' | 'transportEnabled' | 'transportSunk' | 'dawn' | 'recon'>): string {
  const ds = r.shipsTotal > 1
    ? shipsSunkOfEn(r.recon !== undefined ? SHIPS_EN.fleet : SHIPS_EN.destroyers, r.shipsSunk, r.shipsTotal)
    : `${SHIPS_EN.destroyer}: ${r.shipsSunk > 0 ? SHIPS_EN.sunk : r.dawn.shipsWithdrawn > 0 ? SHIPS_EN.withdrew : SHIPS_EN.afloat}`;
  return ds + (r.transportEnabled ? `${SEP}${SHIPS_EN.transport}: ${r.transportSunk ? SHIPS_EN.sunk : r.dawn.transportWithdrawn ? SHIPS_EN.withdrew : SHIPS_EN.afloat}` : '');
}

/** 味方機の行（result-lines の味方機の枝の英語） */
export function resultFriendlyLineEn(r: Pick<MissionResult, 'friendlyPhase' | 'friendlyOutcome' | 'friendlyPasses' | 'friendlyReactS' | 'friendlyPeriodS'>): string {
  const n = r.friendlyPasses;
  const id = FRIENDLY_RESULT_EN.id(r.friendlyReactS.toFixed(1), r.friendlyPeriodS);
  if (r.friendlyPhase === FF_IDLE) return FRIENDLY_RESULT_EN.none;
  if (r.friendlyOutcome === FF_OUT_IDENTIFIED) return n > 0 ? FRIENDLY_RESULT_EN.strafedThenId(n, id) : FRIENDLY_RESULT_EN.idOnly(id);
  if (r.friendlyOutcome === FF_OUT_GAVE_UP) return FRIENDLY_RESULT_EN.gaveUp(n);
  return FRIENDLY_RESULT_EN.ended(n);
}

/** 敵の水上機の行（ui/hud-lines の seaplaneResultLine の英語。同じ分かれ） */
export function seaplaneResultLineEn(
  r: Pick<MissionResult, 'seaplaneOutcome' | 'seaplaneAttacked' | 'seaplaneSorties' | 'seaplaneLost' | 'seaplaneSlowReactS' | 'seaplaneFlareLitS' | 'seaplaneShellsUnderFlare' | 'seaplaneBombs' | 'seaplaneBombHits' | 'seaplaneDodgeS' | 'seaplaneDowned' | 'seaplaneAttacks'>,
): string {
  if (r.seaplaneSorties === 0) return PLANE_RESULT_EN.none;
  const lostPart = r.seaplaneLost > 0 ? PLANE_RESULT_EN.lost(r.seaplaneLost, Number.isNaN(r.seaplaneSlowReactS) ? null : r.seaplaneSlowReactS.toFixed(1)) : '';
  const head = PLANE_RESULT_EN.head(lostPart);
  if (r.seaplaneDowned) return `${head}${PLANE_RESULT_EN.downed(r.seaplaneBombs, r.seaplaneBombHits)}`;
  const nAttacks = r.seaplaneAttacks ?? 0;
  if (r.seaplaneOutcome === SP_OUT_BOMBED || nAttacks > 0) {
    const dodge = r.seaplaneDodgeS.slice(0, r.seaplaneBombs).map((s) => (Number.isNaN(s) ? '—' : s.toFixed(1))).join('/');
    const times = nAttacks > 0 ? PLANE_RESULT_EN.attacks(nAttacks, r.seaplaneAttacked) : '';
    return `${head}${times}${PLANE_RESULT_EN.bombed(r.seaplaneFlareLitS.toFixed(1), r.seaplaneShellsUnderFlare, r.seaplaneBombs, r.seaplaneBombHits, dodge)}`;
  }
  if (r.seaplaneAttacked) return `${head}${PLANE_RESULT_EN.ended(r.seaplaneBombs, r.seaplaneBombHits)}`;
  return PLANE_RESULT_EN.approaches(r.seaplaneSorties, lostPart || PLANE_RESULT_EN.notLost);
}

/** 得点の後の節の行（resultTailRowsJa の英語。同じ順・同じ条件・同じ種類） */
export function resultTailRowsEn(r: MissionResult, score: ScoreBreakdown, scoringParams: ScoringParams): ResultTailRow[] {
  const out: ResultTailRow[] = [];
  const line = (kind: ResultRowKind, text: string, quiet = false): void => void out.push(quiet ? { kind, text, quiet } : { kind, text });
  const h = r.hunt;
  const head = h
    ? r.objectiveDone ? HEAD_EN.bargesMet : HEAD_EN.bargesMissed
    : r.rescue
      ? rescueHeadEn(r.rescue)
      : r.escort
        ? r.objectiveDone ? HEAD_EN.vipDelivered : r.escort.sunk ? HEAD_EN.vipLost : HEAD_EN.vipShort
        : r.pt
          ? r.convoy ? convoyHeadEn(r.convoy, ptHeadEn(r.pt)) : r.landing ? landingHeadEn(r.landing, ptHeadEn(r.pt)) : ptHeadEn(r.pt)
          : r.patrol || r.evac ? '' : resultShipsEn(r);
  line('status', statusLineEn(head, r.evac ? POINTS_EN.coverStatus : POINTS_EN.return, resultReturnEn(r.reason, r.returned), Math.ceil(r.hpLeft), r.hpMax, r.crewAlive, r.crewTotal, r.fuelLeftPct, r.fuelAtFirstLaunchPct, Math.round(r.elapsedS)));
  const after: ResultRowKind = r.evac ? 'chase' : r.rescue ? 'clock' : 'dawn';
  for (const [i, l] of [r.raidLine, ...(r.evac ? evacTimeLinesEn(r.evac, r.dawn, r.reason, r.returned) : [r.rescue ? rescueTimeLineEn(r.dawn, r.returned) : dawnResultLineEn(r.dawn, r.returned, r.reason === 'cleared')])].entries()) if (l) line(i === 0 ? 'raid' : after, l);
  if (r.escort) line('escort', escortResultLineEn(r.escort, r.detections, r.destroyerSunk));
  if (r.friendlyEnabled) line('friendly', resultFriendlyLineEn(r), r.friendlyPhase === FF_IDLE);
  if (r.seaplaneEnabled) line('seaplane', seaplaneResultLineEn(r), r.seaplaneSorties === 0);
  if (r.crewAlive < r.crewTotal && r.hpLeft > 0) {
    const turnPct = Math.round((1 - r.crewTurnFactor) * 100);
    const accelPct = Math.round((1 - r.crewAccelFactor) * 100);
    line('crew', crewResultEn(r.crewTotal - r.crewAlive, turnPct, accelPct, r.extinguishHoldS.toFixed(1), score.crewHalf ? scoringParams.crewHalfFactor : null));
  }
  if (r.stormEnabled) {
    line('storm', r.stormInsideS <= 0 ? STORM_RESULT_EN.none : STORM_RESULT_EN.inside(r.stormInsideS.toFixed(1), r.stormSafeKt, r.stormOverS.toFixed(1), Math.round(r.stormMeanKt), r.stormSlams, Math.round(r.stormSlamDamage)), r.stormInsideS <= 0);
  }
  if (!r.returned && !r.evac) line('home', r.ringDistM > 0 ? RING_EN.short(resultRingStepM(r.ringDistM)) : RING_EN.sankInside);
  return out;
}
