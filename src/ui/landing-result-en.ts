// 揚陸と米PT の雷撃（jp_04）・卯月の Result の文の英語（v0.11.0 S4b）: 本文の頭の 3 行・状況の行の頭・卯月の 1 行（ui/landing-result・ui/ally-result と同じ分かれ。
// 句は i18n/en/landing）。呼ぶ側（ui/result-body-en・ui/result-lines-en）が英語の時だけ使う。Phaser も DOM を読む config も使わない。
import { LANDING_DIST_STEP_M, LD_DONE, LD_SUNK } from '../core/landing';
import { OUT_CALM, OUT_DAWN, OUT_ENGAGED, OUT_GOAL_GONE, OUT_HURRIED, OUT_LEFT, OUT_LIT_HURRIED, OUT_RETIRED, OUT_SUNK } from '../core/pt-torpedo';
import { LANDING_RESULT_EN, landingNameEn } from '../i18n/en/landing';
import { gunLabelEn } from '../i18n/en/pt';
import { landingPct } from './landing-lines';
import { LR_END_SUNK } from './landing-result';
import type { AllyResult, LandingResult } from './result-types';

const hitsEn = (hits: number, duds: number): string => (hits === 0 && duds === 0 ? LANDING_RESULT_EN.noHits : LANDING_RESULT_EN.hits(hits, duds));

/** 1 行目（landingResultHeadLineJa の英語） */
export function landingResultHeadLineEn(l: LandingResult): string {
  if (l.phase === LD_DONE) return LANDING_RESULT_EN.headDone(l.sunkAfterDone ? LANDING_RESULT_EN.sunkAfter : hitsEn(l.hits, l.duds));
  if (l.phase === LD_SUNK) return LANDING_RESULT_EN.headSunk(landingPct(l.pctAtSink));
  return LANDING_RESULT_EN.headOpen(landingPct(l.pct), l.hits > 0 || l.duds > 0 ? hitsEn(l.hits, l.duds) : '', LANDING_RESULT_EN.ends[l.endKind] ?? LANDING_RESULT_EN.ends[LR_END_SUNK]!);
}

/** PT 1 隻の雷撃の語（landingRunWordJa の英語） */
export function landingRunWordEn(l: LandingResult, i: number, gunLabel: string): string {
  const o = l.outcome[i]!;
  if (o === OUT_CALM || o === OUT_HURRIED || o === OUT_ENGAGED || o === OUT_LIT_HURRIED) {
    const how = o === OUT_HURRIED ? LANDING_RESULT_EN.hurried : o === OUT_ENGAGED ? LANDING_RESULT_EN.engaged : o === OUT_LIT_HURRIED ? LANDING_RESULT_EN.lit : '';
    const h = l.salvoHits[i]!;
    const res = h > 0 ? LANDING_RESULT_EN.resHit(h) : l.salvoLeft[i]! > 0 ? LANDING_RESULT_EN.running : l.salvoDuds[i]! > 0 ? LANDING_RESULT_EN.dud : LANDING_RESULT_EN.miss;
    return LANDING_RESULT_EN.salvo(Math.ceil(l.launchM[i]! / LANDING_DIST_STEP_M) * LANDING_DIST_STEP_M, how, res);
  }
  const al = l.ally;
  if (al && al.byAlly[i] === true && (o === OUT_RETIRED || o === OUT_SUNK)) return o === OUT_SUNK ? LANDING_RESULT_EN.allySank(landingNameEn(al.labelJa)) : LANDING_RESULT_EN.allyRepelled(landingNameEn(al.labelJa));
  const gun = gunLabel ? gunLabelEn(gunLabel) : LANDING_RESULT_EN.gunDefault;
  if (o === OUT_RETIRED) return LANDING_RESULT_EN.gunRepelled(gun);
  if (o === OUT_SUNK) return LANDING_RESULT_EN.gunSank(gun);
  if (o === OUT_LEFT) return LANDING_RESULT_EN.drawn;
  if (o === OUT_DAWN) return LANDING_RESULT_EN.dawn;
  if (o === OUT_GOAL_GONE) return LANDING_RESULT_EN.goalGone;
  return LANDING_RESULT_EN.never;
}

/** 本文の頭の 3 行（landingResultLines の英語） */
export function landingResultLinesEn(l: LandingResult, gunLabel: string): [string, string, string] {
  const parts: string[] = [];
  for (let i = 0; i < l.outcome.length; i++) parts.push(LANDING_RESULT_EN.run(l.dirJa[i] ?? '', landingRunWordEn(l, i, gunLabel)));
  const totals = l.fired === 0 ? LANDING_RESULT_EN.noneFired : LANDING_RESULT_EN.totals(l.fired, l.hits, l.duds, l.hurriedFired, l.engagedFired);
  return [landingResultHeadLineEn(l), LANDING_RESULT_EN.runLog(parts), totals];
}

/** 状況の行の頭（landingHeadJa の英語。ptHead は ui/pt-lines-en の ptHeadEn） */
export function landingHeadEn(l: LandingResult, ptHead: string): string {
  const s = l.phase === LD_DONE ? (l.sunkAfterDone ? LANDING_RESULT_EN.statusDoneSunk : LANDING_RESULT_EN.statusDone) : l.phase === LD_SUNK ? LANDING_RESULT_EN.statusSunk : LANDING_RESULT_EN.statusOpen(landingPct(l.pct));
  return LANDING_RESULT_EN.status(s, ptHead);
}

/** 卯月の 1 行（allyResultLineJa の英語） */
export function allyResultLineEn(a: AllyResult): string {
  const aimed = Math.max(a.shells - a.chase, a.hits);
  const shots = aimed === 0 ? LANDING_RESULT_EN.allyChase(a.chase) : LANDING_RESULT_EN.allyHits(a.hits, aimed);
  const gun = a.shells === 0 ? LANDING_RESULT_EN.allyIdle : LANDING_RESULT_EN.allyGun(shots, a.retired, a.sunk, a.suppressions);
  return LANDING_RESULT_EN.ally(landingNameEn(a.labelJa), a.lit, a.litSalvo, gun);
}
