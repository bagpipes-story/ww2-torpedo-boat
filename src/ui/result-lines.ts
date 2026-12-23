// Result の行のうち見出し・得点・状況・時の行・味方機・乗員・暴風・帰投地点の文（v0.11.0 S3b で scenes/result-scene から移した。字・分かれ・順は 1 字も
// 変えていない。scene は 300 行の上限で英語の枝を足せないので文の組み立てをここへ出し、英語は隣の ui/result-lines-en が同じ分かれで作る）。
// 置き方・絵・色は ui/result-view-data から先（v0.13.6 の結果の画面）。Phaser も DOM を読む config も使わない（tests から型検査ごと読める。ui/result-body と同じ作法）。
import { HOME_MARKER_DISTANCE_STEP_M } from '../config/hud-text-config';
import { RESCUE_AFTER_JA } from '../config/rescue-hud-config';
import { FF_IDLE, FF_OUT_GAVE_UP, FF_OUT_IDENTIFIED } from '../core/friendly';
import type { ScoreBreakdown, ScoringParams } from '../core/scoring';
import { convoyHeadJa } from './convoy-lines';
import { dawnResultLine } from './dawn-lines';
import { evacScorePartJa, evacTimeLinesJa } from './evac-result';
import { escortResultLine, seaplaneResultLine } from './hud-lines';
import { landingHeadJa } from './landing-result';
import type { MissionResult } from './mission-result';
import { ptHeadJa } from './pt-lines';
import { rescueHeadJa, rescueHeadingJa, rescueTimeLineJa } from './rescue-result';
import { resultDawnSuffixS, resultEvadePartJa, resultHeadPrefixJa, resultHeadingJa, resultReturnJa, resultShipsJa } from './result-heading';
import type { ResultRowKind, ResultTailRow } from './result-doc';
import { resultCustomTagJa, storeResultPartJa } from './store-texts';

/** 得点の行の項の区切り（ui/result-view-data が項に切る） */
export const RESULT_POINTS_SEP_JA = ' ・ ';

/** 見出しの 1 行（救助の任務は ui/rescue-result の言い換え・カスタムの印は ui/store-texts。v0.9.0 S1。デフォルトは ''） */
export function resultHeadLineJa(r: MissionResult, achieved: boolean, hardV: boolean): string {
  return (r.rescue ? rescueHeadingJa(r, r.rescue, hardV) : resultHeadingJa(achieved, r.reason, resultDawnSuffixS(r.returned, r.dawn), hardV, r.sortie.historical, r.evac !== undefined, r.anchor !== undefined || r.recon !== undefined)) + resultCustomTagJa(r.sortie);
}

/** スコアの行（ストアの点は開いている端末だけ。v0.9.0 S1） */
export function resultScoreLineJa(r: MissionResult, score: ScoreBreakdown): string {
  return `スコア ${score.total}${r.store ? storeResultPartJa(r.store) : ''}`;
}

/**
 * 得点の内訳の行。回避（v0.4.4）は type に点がある任務（要人脱出・米PT の哨戒）だけ出す。夜明けに輪の外だった帰投（v0.6.1）は「帰投 630（夜明け後 ×0.9）」、
 * 夜明けだけが理由で回避が 0 なら「回避 0（夜明け後）」
 */
export function resultPointsLineJa(r: MissionResult, score: ScoreBreakdown, scoringParams: ScoringParams): string {
  const h = r.hunt;
  const evadePart = resultEvadePartJa(scoringParams.evadeByType[r.missionType], score.evade, r);
  const transportPart = r.transportEnabled ? ` ・ 輸送船 ${score.kills}` : '';
  const ptKillPart = r.pt && r.pt.gunEnabled ? ` ・ 撃沈 ${score.kills}` : ''; // 13mm で沈めた米PT の点（v0.6.3 実機 1 回目。砲のある米PT の任務だけ）
  const convoyPart = r.rescue ? ` ・ 救助 ${score.deliveries}` : r.convoy ? ` ・ 上陸 ${score.deliveries}` : r.landing ? ` ・ 揚陸 ${score.deliveries}` : ''; // 救助（v0.8.5 S2。us_07。渡した 1 名 8 点） // 上陸した大発の点（v0.6.4。輸送隊の任務だけ）・揚陸の点（v0.6.9。jp_04）。達成の次
  // 夜の哨戒機の任務（v0.6.7。jp_02）は撃沈・命中の項を出さない（撃つ相手がいない）: 「帰投 · 達成 · 回避 · 燃料 · 乗員」
  const objPart = r.evac ? evacScorePartJa(r.evac, score.objective, score.deliveries, scoringParams.evacBoatPoints) : h ? `達成 ${score.objective} ・ 撃破 ${score.kills}` : r.pt ? `達成 ${score.objective}${convoyPart}${ptKillPart}${evadePart}` : r.patrol ? `達成 ${score.objective}${evadePart}` : `${r.escort ? '達成' : r.recon ? '報告' : '撃沈'} ${score.objective} ・ 命中 ${score.hits}${transportPart}${r.recon ? ` ・ 撃沈 ${score.kills}` : ''}${evadePart}`;
  const homeJa = resultHomeJa(r);
  return `${homeJa} ${score.survival}${r.returned && r.dawn.caughtOutside ? `（${r.evac ? '空襲後' : r.rescue ? RESCUE_AFTER_JA : '夜明け後'} ×${scoringParams.afterDawnFactor}）` : ''} ・ ${objPart} ・ 燃料 ${score.fuel} ・ 乗員 ${score.crew}`;
}

/** jp_03 は「帰投」と言わない（v0.6.11 S8。Briefing・HUD は「壕か陰へ」「隠れた」）。点は同じ帰投の 700 */
function resultHomeJa(r: MissionResult): string {
  return r.evac ? '退避' : '帰投';
}

/**
 * 得点の後の節の行（20 px・既定の色。無い行は出さない）: 状況（頭・帰投・HP・乗員・燃料・秒）・「出撃前」と夜明け（v0.6.1。空襲下の退避 v0.6.11 S6 は時の行と追撃の行）・
 * 僚艇・味方機・敵の水上機・乗員の死傷・暴風・帰投地点まで。v0.13.6 から行の種類（kind。戦闘記録の絵と色）と「来なかった・入らなかった」の印（quiet）を付けて返す（文は 1 字も変えていない）
 */
export function resultTailRowsJa(r: MissionResult, score: ScoreBreakdown, scoringParams: ScoringParams): ResultTailRow[] {
  const out: ResultTailRow[] = [];
  const line = (kind: ResultRowKind, text: string, quiet = false): void => void out.push(quiet ? { kind, text, quiet } : { kind, text });
  const h = r.hunt;
  const homeJa = resultHomeJa(r);
  const firstLaunch = Number.isNaN(r.fuelAtFirstLaunchPct) ? '' : `（初発射時 ${r.fuelAtFirstLaunchPct}%）`;
  const ships = resultShipsJa(r); // 夜明けに退いた艦（v0.6.2）は「退いた」。1 隻の任務は駆逐艦の撃沈数で（輸送船が沈まなくても「撃沈」）
  // 輸送隊（v0.6.4）の頭は「大発 2/3 ・ 米PT: …」（届けた／届かずは本文 1 行目の「（ノルマ 2）」が言う）
  const head = h ? `大発: ${r.objectiveDone ? 'ノルマ達成' : 'ノルマ未達'}` : r.rescue ? rescueHeadJa(r.rescue) : r.escort ? `要人: ${r.objectiveDone ? '送り届けた' : r.escort.sunk ? '失った' : '届かず'}` : r.pt ? (r.convoy ? convoyHeadJa(r.convoy, ptHeadJa(r.pt)) : r.landing ? landingHeadJa(r.landing, ptHeadJa(r.pt)) : ptHeadJa(r.pt)) : r.patrol || r.evac ? '' : ships;
  line('status', `${resultHeadPrefixJa(head)}${homeJa}: ${resultReturnJa(r.reason, r.returned)}   艇 HP ${Math.ceil(r.hpLeft)} / ${r.hpMax}   乗員 ${r.crewAlive}/${r.crewTotal}   燃料 ${r.fuelLeftPct}%${firstLaunch}   ${Math.round(r.elapsedS)} 秒`);
  // 「出撃前」と夜明け（v0.6.1）の行。無ければ出さない。空襲下の退避（v0.6.11 S6）は夜明けの行の代わりに時の行「空襲が去る時: 西の壕の中（第1隊）」と外だった夜の追撃の行
  const after: ResultRowKind = r.evac ? 'chase' : r.rescue ? 'clock' : 'dawn';
  for (const [i, l] of [r.raidLine, ...(r.evac ? evacTimeLinesJa(r.evac, r.dawn, r.reason, r.returned) : [r.rescue ? rescueTimeLineJa(r.dawn, r.returned) : dawnResultLine(r.dawn, r.returned, r.reason === 'cleared')])].entries()) if (l) line(i === 0 ? 'raid' : after, l);
  if (r.escort) line('escort', escortResultLine(r.escort, r.detections, r.destroyerSunk));
  if (r.friendlyEnabled) {
    // 味方機: 来たか、識別までの秒（猶予の調整の根拠）、撃たれた回数
    const n = r.friendlyPasses;
    const react = `識別 ${r.friendlyReactS.toFixed(1)} 秒（猶予 ${r.friendlyPeriodS} 秒）`;
    let text: string;
    if (r.friendlyPhase === FF_IDLE) text = '味方機: 来ず';
    else if (r.friendlyOutcome === FF_OUT_IDENTIFIED) text = n > 0 ? `味方機: 誤射 ${n} 回 → ${react}` : `味方機: ${react}`;
    else if (r.friendlyOutcome === FF_OUT_GAVE_UP) text = `味方機: 誤射 ${n} 回（識別なし）`;
    else text = `味方機: 識別の途中で終了（誤射 ${n} 回）`;
    line('friendly', text, r.friendlyPhase === FF_IDLE);
  }
  if (r.seaplaneEnabled) line('seaplane', seaplaneResultLine(r), r.seaplaneSorties === 0);
  if (r.crewAlive < r.crewTotal && r.hpLeft > 0) {
    // 乗員が減ったときの影響（v0.3.5）: 旋回・加速の倍率、消火に要する長押し、帰投点（半数以下なら × crew_half_factor）。沈んだ艇には出さない（最後の HP 0 の人数は操作には効いていない）
    const turnPct = Math.round((1 - r.crewTurnFactor) * 100);
    const accelPct = Math.round((1 - r.crewAccelFactor) * 100);
    const perf = turnPct === accelPct ? `旋回・加速 −${turnPct}%` : `旋回 −${turnPct}% ・ 加速 −${accelPct}%`;
    const half = score.crewHalf ? ` ・ 帰投点 ×${scoringParams.crewHalfFactor}（半数以下）` : '';
    line('crew', `乗員 ${r.crewTotal - r.crewAlive} 名死傷: ${perf} ・ 消火 ${r.extinguishHoldS.toFixed(1)} 秒${half}`);
  }
  if (r.stormEnabled) {
    // 暴風: 帯の中にいた秒と安全速力を超えていた秒（叩きつけの重さを調整する根拠）
    if (r.stormInsideS <= 0) line('storm', '暴風: 帯に入らず', true);
    else {
      const dmg = r.stormSlams > 0 ? `（HP −${Math.round(r.stormSlamDamage)}）` : '';
      line('storm', `暴風: 帯の中 ${r.stormInsideS.toFixed(1)} 秒（${r.stormSafeKt} kt 超 ${r.stormOverS.toFixed(1)} 秒）・ 平均 ${Math.round(r.stormMeanKt)} kt ・ 叩きつけ ${r.stormSlams} 回${dmg}`);
    }
  }
  if (!r.returned && !r.evac) {
    // 空襲下の退避（v0.6.11 S6）は出さない（240 秒の後はどの隠れ場所でも帰投＝時の行が言う）。輪の縁までの距離を切り上げ（輪の外で「あと 0 m」と出さない）。輪の中で沈んだ（魚雷の決着待ちの間に体当たり・砲撃）ときだけ別の文
    if (r.ringDistM > 0) line('home', `帰投地点まで あと ${resultRingStepM(r.ringDistM)} m`);
    else line('home', '帰投地点の輪の中で沈没（魚雷の決着待ち）');
  }
  return out;
}

/** 帰投地点の輪の縁までの距離（HOME_MARKER_DISTANCE_STEP_M 刻みの切り上げ・最小 1 刻み。英語の行も同じ数） */
export function resultRingStepM(ringDistM: number): number {
  return Math.max(1, Math.ceil(ringDistM / HOME_MARKER_DISTANCE_STEP_M)) * HOME_MARKER_DISTANCE_STEP_M;
}
