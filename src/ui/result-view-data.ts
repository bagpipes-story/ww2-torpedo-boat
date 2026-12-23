// Result の画面の文書を組む（v0.13.6。純粋・Phaser なし）: 文はどれも今の関数（ui/result-lines・result-body・result-heading・result-trophy・store-texts）が作り、ui/result-doc で切るだけ。
// 数え直さない・言い換えない。表の面（ui/result-front・result-strip）と戦闘記録（ui/result-log）はこの 1 つだけを読む。
// 切った物をつなぐと元の行・升の和は得点の合計・どの行も表の面か戦闘記録に出る＝tests/result-doc（13 任務 × 帰投・喪失 × 日英 × ハード・史実・カスタム × 全部の理由）。
import type { ResultSceneOpts } from '../assets/result-art';
import { missionAchieveEn, missionAchieveJa } from '../config/briefing-data';
import { getMenuEntries, missionCampaignId } from '../config/campaign-data';
import { getScoringParams, type GameData } from '../config/game-data';
import { HUD_COLOR_STRONG } from '../config/hud-text-config';
import { hasHardVariant } from '../config/mission-data';
import { resultIdentJa, type IconKind } from '../config/result-layout-config';
import { HUD_COLOR_KPI } from '../config/result-text-config';
import { getStoreCatalogue, storeItemById } from '../config/store-data';
import { RESULT_CUSTOM_TAG_JA } from '../config/store-layout-config';
import { rewardResultJa } from '../config/trophy-config';
import { resultSceneKind, type ResultSceneKind } from '../core/result-scene-kind';
import { computeScore } from '../core/scoring';
import { sortieAchieved } from '../core/store';
import { SEP } from '../i18n/en/format';
import { HEAD_TAIL_EN, RESULT_SCREEN_EN } from '../i18n/en/result';
import { isEn } from '../i18n/lang';
import { missionScoreInput } from '../systems/mission-score';
import type { MissionResult } from './mission-result';
import { resultBodyLines } from './result-body';
import { resultBodyLinesEn } from './result-body-en';
import { splitBody, splitGauge, splitHead, splitPoints, splitScore, splitStatus, type ResultBand, type ResultHead, type ResultPoint, type ResultRow } from './result-doc';
import { RESULT_HARD_TAG_JA, RESULT_HISTORICAL_TAG_JA, resultConditionEn, resultConditionJa } from './result-heading';
import { RESULT_POINTS_SEP_JA, resultHeadLineJa, resultPointsLineJa, resultScoreLineJa, resultTailRowsJa } from './result-lines';
import { resultHeadLineEn, resultPointsLineEn, resultScoreLineEn, resultTailRowsEn } from './result-lines-en';
import { resultTrophyEn, resultTrophyJa } from './result-trophy';
import { rewardResultEn } from './store-texts';

/** 艇の様子（字は状況の行から切った物・棒と乗員の数は材料から） */
export interface ResultGauge {
  hpLabel: string; hpText: string; /** 0〜1 */ hp: number;
  crewLabel: string; crewText: string; crew: number; crewTotal: number;
  /** 全員無事で帰った */ safe: boolean;
  fuelLabel: string; fuelText: string; fuelPct: number;
  secs: string;
}

export interface ResultDoc {
  en: boolean;
  achieved: boolean;
  returned: boolean;
  scene: ResultSceneKind;
  sceneOpts: ResultSceneOpts;
  /** 「任務 2 / 7 ・ 任務名」 */
  ident: string;
  /** 見出しの 1 行のまま（戦闘記録の頭） */
  headLine: string;
  head: ResultHead;
  /** 未達だけ「達成の条件: …」・杯の形で達成した時だけ杯の文（無ければ ''） */
  cond: string;
  trophy: string;
  /** 本文の頭・艦の行と帰投・帰投地点まで（無ければ ''） */
  lead: string;
  leadIcon: IconKind;
  state: string;
  near: string;
  /** 戦闘記録: 左の行・距離帯・右の行・艇の行 */
  night: ResultRow[];
  bands: ResultBand[];
  record: ResultRow[];
  boat: ResultRow;
  points: ResultPoint[];
  total: number;
  scoreLabel: string;
  /** ストアの点（開いている端末だけ。無ければ ''） */
  store: string;
  /** ご褒美（渡した出撃だけ。無ければ ''） */
  reward: string;
  gauge: ResultGauge;
  seed: string;
}

/** 本文の頭の絵（任務の相手） */
function leadIconOf(r: MissionResult): IconKind {
  return r.hunt ? 'gun' : r.rescue ? 'raft' : r.convoy ? 'barge' : r.landing ? 'ship' : r.pt ? 'boat' : r.patrol ? 'floatplane' : r.evac ? 'shelter' : 'torpedo';
}

function identOf(base: GameData, id: string): string {
  const entries = getMenuEntries(base, missionCampaignId(base, id)).entries;
  const i = entries.findIndex((e) => e.id === id);
  if (i < 0) return '';
  const title = entries[i]!.title;
  return isEn() ? RESULT_SCREEN_EN.ident(i + 1, entries.length, title) : resultIdentJa(i + 1, entries.length, title);
}

export function buildResultDoc(r: MissionResult, base: GameData): ResultDoc {
  const id = r.sortie.missionId;
  const hasHard = hasHardVariant(base, id);
  // ハードの違いが無い任務（jp_05）は「（ハード）」を付けない（v0.6.3 レビュー）。ハードの輸送隊（jp_01）は 1 行目にノルマの達成／未達（v0.6.6 レビュー ux:ux-7）
  const hardV = r.sortie.hard && hasHard;
  const achieved = sortieAchieved(r); // 達成の規則は 1 つ（core/store）
  const scoringParams = getScoringParams(base);
  // 材料は systems/mission-score（ストアの点は Mission の endMission が同じ式で 1 回だけ足す＝ここでは計算して出すだけ）
  const score = computeScore(missionScoreInput(r), scoringParams);
  const headLine = isEn() ? resultHeadLineEn(r, achieved, hardV) : resultHeadLineJa(r, achieved, hardV);
  const head = splitHead(headLine, isEn() ? [HEAD_TAIL_EN.custom, HEAD_TAIL_EN.historical, HEAD_TAIL_EN.hard] : [RESULT_CUSTOM_TAG_JA, RESULT_HISTORICAL_TAG_JA, RESULT_HARD_TAG_JA]);
  const points = splitPoints(isEn() ? resultPointsLineEn(r, score, scoringParams) : resultPointsLineJa(r, score, scoringParams), isEn() ? SEP : RESULT_POINTS_SEP_JA);
  const total = splitScore(isEn() ? resultScoreLineEn(r, score) : resultScoreLineJa(r, score));
  const body = splitBody(isEn() ? resultBodyLinesEn(r, hardV) : resultBodyLines(r, hardV), r.bands, HUD_COLOR_KPI, HUD_COLOR_STRONG);
  const tail = isEn() ? resultTailRowsEn(r, score, scoringParams) : resultTailRowsJa(r, score, scoringParams);
  const st = splitStatus(tail[0]!.text);
  const night: ResultRow[] = [...body.night];
  if (st.state) night.push({ kind: 'status', text: st.state });
  night.push(...tail.slice(1));
  const [hpLabel, hpText] = splitGauge(st.hp);
  const [crewLabel, crewText] = splitGauge(st.crew);
  const [fuelLabel, fuelAll] = splitGauge(st.fuel);
  const rewards = r.store?.rewards ?? [];
  return {
    en: isEn() ? true : false, achieved, returned: r.returned,
    scene: resultSceneKind(achieved, r.returned, r.reason),
    sceneOpts: { afterDawn: r.dawn.reached, escort: achieved && r.escort !== null && !r.escort.sunk },
    ident: identOf(base, id), headLine, head,
    cond: achieved ? '' : isEn() ? resultConditionEn(missionAchieveEn(base, id, hardV)) : resultConditionJa(missionAchieveJa(base, id, hardV)),
    trophy: isEn() ? resultTrophyEn(achieved, r.sortie, hasHard) : resultTrophyJa(achieved, r.sortie, hasHard),
    lead: night[0]!.text, leadIcon: leadIconOf(r), state: st.state, near: tail.find((l) => l.kind === 'home')?.text ?? '',
    night, bands: body.bands, record: body.record, boat: { kind: 'boat', text: [st.hp, st.crew, st.fuel, st.secs].join('   ') },
    points, total: score.total, scoreLabel: total.label, store: total.store,
    reward: rewards.length === 0 ? '' : isEn() ? rewardResultEn(rewards) : rewardResultJa(rewards.map((x) => storeItemById(getStoreCatalogue(base), x)?.nameJa ?? x)),
    gauge: {
      hpLabel, hpText, hp: r.hpLeft / r.hpMax,
      crewLabel, crewText, crew: r.crewAlive, crewTotal: r.crewTotal, safe: r.returned && !r.evac && r.crewAlive === r.crewTotal,
      fuelLabel, fuelText: /^\d+%/.exec(fuelAll)?.[0] ?? fuelAll, fuelPct: r.fuelLeftPct,
      secs: st.secs,
    },
    seed: `seed ${r.seed}`,
  };
}
