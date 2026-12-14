// 米PT の 2 行目と Result の英語（v0.11.0 S4a）: ui/pt-lines の ptLine・ptResultLines・ptHeadJa と同じキー・同じ分かれ・同じ色で、句は i18n/en/pt。
// 13mm と追撃は ui/pt-gun-lines-en、輸送隊と隼艇は ui/convoy-lines-en。揚陸の任務（jp_04。t.landing.enabled）の枝は v0.11.0 S4b から ui/landing-lines-en。
// 呼ぶ側（ui/mission-line・ui/result-body-en・ui/result-lines-en）が isEn() ? 英語 : 日本語 で選ぶ。Phaser・DOM を読まない（tests から型検査ごと読める）。
import { HOME_COLOR_TEXT, HOME_MARKER_DISTANCE_STEP_M, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import { PT_DISTANCE_STEP_M } from '../config/pt-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { bearingJa } from '../core/briefing';
import { dirEn } from '../i18n/en/briefing';
import { STEP_LABEL_EN, dirShortEn, returnHomeEn } from '../i18n/en/hud';
import { LANDING_WAIT_EN, landingNameEn, landingWaitTailEn } from '../i18n/en/landing';
import { PT_LINE_EN, PT_RESULT_EN, gunLabelEn, gunboatNameEn, ptHudNameEn, ptSunkWordEn, runsTallyEn, tookHitsEn } from '../i18n/en/pt';
import { NO_ALLY_GUN_SHARE, type AllyGunShare } from './ally-result';
import {
  convoyBreakTailEn, convoyNormalLineEn, convoyPassLineEn, convoyPassResultLineEn, convoyRushLineEn, convoySlowLineEn, convoyWaitShoreEn, gunboatChaseLineEn, gunboatPassLineEn,
  gunboatResultLineEn, gunboatRushLineEn,
} from './convoy-lines-en';
import { K_TARGET_GUNBOAT } from './gunboat-lines';
import { DETECT_RANGE_STEP_M, type HudLine } from './hud-lines';
import { landingLeftS } from './landing-lines';
import { landingFastLineEn, landingNormalLineEn, landingSlowLineEn } from './landing-lines-en';
import { MISSION_PT_CONTACT, MISSION_PT_GUN, MISSION_PT_GUN_EVENT, MISSION_PT_PASS } from './mission-mode';
import { C_CHASE, K_BURST, K_BURST_RESULT } from './pt-chase-lines';
import { burstLineEn, burstResultLineEn, chaseLineEn, ptGunEventLineEn, ptGunLineEn } from './pt-gun-lines-en';
import {
  C_CLEAN, C_HIT, C_NOFIRE, C_RUSH_HEARD, C_RUSH_SEEN, K_FIRE_HINT, K_GONE, K_HOME, K_SILENCED, K_SILENCED_RESULT, K_TARGET, K_WAIT, N_FAST, N_SLOW, N_UNSEEN,
} from './pt-lines';
import type { GunboatResult, PtResult } from './result-types';

/** ui/mission-line の 2 行目の英語の口（輸送隊の出来事・機関・夜の哨戒機。mission-line の import を 1 行に保つ＝300 行の内） */
export { convoyEventLineGbEn } from './convoy-lines-en';
export { engineLineEn, engineTagEn, patrolLineEn } from './patrol-lines-en';

/** 2 行目の文と色（ptLine の英語。key は同じフレームの ptKey） */
export function ptLineEn(t: BoatTelemetry, mode: number, key: number): HudLine {
  const p = t.pt;
  const landing = t.landing.enabled;
  const nm = ptHudNameEn(t.ptNames?.nameJa);
  const gbName = gunboatNameEn(t.gunboat.labelJa);
  if (mode === MISSION_PT_GUN) return ptGunLineEn(t, key, nm);
  if (mode === MISSION_PT_GUN_EVENT) return ptGunEventLineEn(key, p.damagePerHit, gbName, nm, ptSunkWordEn(t.ptNames?.sunkJa), landingNameEn(t.ally.labelJa), landing ? LANDING_WAIT_EN : '');
  if (mode === MISSION_PT_PASS && (key & K_TARGET_GUNBOAT) !== 0) return gunboatPassLineEn(key, gbName);
  if (mode === MISSION_PT_PASS && (key & K_BURST) !== 0) return burstLineEn(key, nm);
  if (mode === MISSION_PT_PASS && (key & K_SILENCED) !== 0) return { text: PT_LINE_EN.silenced(nm), color: HOME_COLOR_TEXT };
  const barge = ((key >> K_TARGET) & 1) !== 0;
  if (mode === MISSION_PT_PASS && barge) return convoyPassLineEn((key & 1) !== 0);
  if (mode === MISSION_PT_PASS) return { text: PT_LINE_EN.pass(nm, (key & 1) !== 0, (key & 2) !== 0, dirShortEn(bearingJa(((key >> 2) & 7) * 45))), color: HUD_COLOR_WARN };
  const sub = key & 7;
  const dir = dirShortEn(bearingJa(((key >> 3) & 7) * 45));
  const d = ((key >> 6) & 63) * PT_DISTANCE_STEP_M;
  if (mode === MISSION_PT_CONTACT) {
    const gb = (key & K_TARGET_GUNBOAT) !== 0;
    if (sub === C_CHASE) return gb ? gunboatChaseLineEn(key, gbName) : chaseLineEn(key, (key & K_FIRE_HINT) !== 0, p.gunRangeM, nm);
    if (gb && (sub === C_RUSH_SEEN || sub === C_RUSH_HEARD)) return gunboatRushLineEn(key, dir, d, sub === C_RUSH_SEEN, gbName);
    if (gb) return gunboatResultLineEn(t, key, sub === C_NOFIRE ? -1 : sub === C_HIT ? p.lastPassHits : 0, (key & K_SILENCED_RESULT) !== 0);
    if ((key & K_BURST_RESULT) !== 0) return burstResultLineEn(p);
    const tally = runsTallyEn(p.passes, p.maxPasses);
    if (barge && sub <= C_HIT) return convoyPassResultLineEn(sub === C_HIT ? p.lastPassHits : 0, p.damagePerHit, tally);
    if (barge && sub === C_NOFIRE) return convoyPassResultLineEn(-1, p.damagePerHit, tally, (key & K_SILENCED_RESULT) !== 0);
    if (sub === C_CLEAN) return { text: PT_LINE_EN.clean(tally), color: HOME_COLOR_TEXT };
    if (sub === C_HIT) return { text: PT_LINE_EN.hit(p.lastPassHits, p.lastPassHits * p.damagePerHit, tally), color: HUD_COLOR_STRONG };
    if (sub === C_NOFIRE) return { text: PT_LINE_EN.noFire(tally), color: HOME_COLOR_TEXT };
    if (barge && (sub === C_RUSH_SEEN || sub === C_RUSH_HEARD)) return convoyRushLineEn(dir, d, sub === C_RUSH_SEEN);
    if (sub === C_RUSH_SEEN) return { text: PT_LINE_EN.rushSeen(nm, dir, d), color: HUD_COLOR_WARN };
    if (sub === C_RUSH_HEARD) return { text: PT_LINE_EN.rushHeard(nm, dir), color: HUD_COLOR_WARN };
    return { text: PT_LINE_EN.breakOff(nm, convoyBreakTailEn((key >> 6) & 63), (key & K_FIRE_HINT) !== 0), color: HUD_COLOR_STRONG };
  }
  const dirJa = bearingJa(((key >> 3) & 7) * 45);
  if (sub === N_SLOW) return landing ? landingSlowLineEn(d, dirJa, p.gunRangeM) : t.convoy.enabled ? convoySlowLineEn(d, dir) : { text: PT_LINE_EN.slow(nm, d, dir), color: HUD_COLOR_STRONG };
  if (sub === N_FAST) return landing ? landingFastLineEn(d, dirJa) : { text: PT_LINE_EN.fast(nm, d, ((key >> 12) & 63) * DETECT_RANGE_STEP_M, p.silentMaxKt), color: HUD_COLOR_WARN };
  if (sub === N_UNSEEN) return landing ? landingNormalLineEn(t) : t.convoy.enabled ? convoyNormalLineEn(t) : { text: PT_LINE_EN.unseen(nm, p.alive), color: HUD_COLOR_STRONG };
  const gone = (key >> K_GONE) & 7;
  const what = (gone & 4) !== 0 ? PT_LINE_EN.allSunk(nm) : PT_LINE_EN.leaving(nm, (gone & 2) !== 0, dirEn(p.leaveDirJa));
  const step = (key >> K_HOME) & 63;
  // 揚陸の待ち（日本語の landingGoneWaitJa）: 夜明けの後は卯月のいる夜だけ「In the home ring, wait for unloading」
  const tail = (key & K_WAIT) === 0 ? returnHomeEn(step * HOME_MARKER_DISTANCE_STEP_M) : !landing ? convoyWaitShoreEn(step) : landingWaitTailEn(landingLeftS(t.landing), (gone & 1) !== 0 && t.ally.enabled && t.ally.ringCall);
  return { text: PT_LINE_EN.goneLine((gone & 1) !== 0, what, tail), color: HUD_COLOR_STRONG };
}

/** Result の被弾の句（hitsJa の英語） */
function hitsEn(r: PtResult): string {
  return r.hits === 0 ? PT_RESULT_EN.noHits : tookHitsEn(r.hits, Math.min(r.hits * r.damagePerHit, r.hpMax));
}

/** Result の 4 行目（gunResultJa の英語） */
function gunResultEn(r: PtResult, gb: GunboatResult | null, al: AllyGunShare): string {
  if (!r.gunEnabled) return '';
  const gun = gunLabelEn(r.gunLabel);
  if (r.gunShots === 0) return PT_RESULT_EN.gunIdle(gun);
  const hits = r.gunHits - (gb ? gb.hits : 0) - al.hits;
  const pct = (100 * hits) / r.gunShots;
  const supp = r.suppressions - (gb ? gb.suppressions : 0) - al.suppressions;
  return PT_RESULT_EN.gun(gun, r.gunShots, hits, hits > 0 && pct < 1 ? PT_RESULT_EN.pctUnder1 : `${Math.round(pct)}%`, supp > 0 ? PT_RESULT_EN.suppressed(supp) : '', r.retired - (gb ? gb.retired : 0) - al.retired, r.sunk - (gb ? gb.ptSunk : 0) - al.sunk);
}

/** Result の本文の 4 行（ptResultLines の英語。同じ引数） */
export function ptResultLinesEn(r: PtResult, detections: number, returned: boolean, convoy = false, gb: GunboatResult | null = null, al: AllyGunShare = NO_ALLY_GUN_SHARE): [string, string, string, string] {
  const seen = detections > 0;
  const nm = ptHudNameEn(r.nameJa);
  const band = r.firstDetectKind === 1 ? PT_RESULT_EN.bandBarge : r.firstDetectKind === 2 && gb ? gunboatNameEn(gb.labelJa) : r.flashFirst ? PT_RESULT_EN.bandFlash : r.firstDetectBand === '' ? '—' : STEP_LABEL_EN[r.firstDetectBand];
  const onBarges = r.passesOnBarges > 0 ? PT_RESULT_EN.onBarges(r.passesOnBarges) : '';
  const bursts = r.bursts > 0 ? PT_RESULT_EN.bursts(r.bursts) : '';
  const dodged = r.firedPasses > 0 ? PT_RESULT_EN.dodged(r.cleanPasses, r.firedPasses) : '';
  return [
    seen ? PT_RESULT_EN.runs(nm, r.passes, onBarges, bursts, dodged, hitsEn(r)) : returned ? PT_RESULT_EN.slipped(nm) : PT_RESULT_EN.neverSeen(nm),
    seen ? PT_RESULT_EN.spotted(convoy ? nm : null, detections, Math.round(r.firstDetectM), band, r.lostContacts) : PT_RESULT_EN.notSpotted(nm, Number.isFinite(r.closestM) ? String(Math.round(r.closestM)) : '—'),
    PT_RESULT_EN.warn(Number.isFinite(r.minWarnS) ? r.minWarnS.toFixed(1) : '—', r.shots),
    gunResultEn(r, gb, al),
  ];
}

/** Result の状況の行の頭（ptHeadJa の英語） */
export function ptHeadEn(r: PtResult): string {
  const parts: string[] = [];
  if (r.sunk > 0) parts.push(PT_RESULT_EN.sunk(r.sunk));
  if (r.retired > 0) parts.push(PT_RESULT_EN.retired(r.retired));
  if (r.sunk < r.total) parts.push(r.leftAtDawn ? PT_RESULT_EN.leftAtDawn : r.alive === 0 ? PT_RESULT_EN.gone : PT_RESULT_EN.active(r.alive));
  return PT_RESULT_EN.head(ptHudNameEn(r.nameJa), parts);
}
