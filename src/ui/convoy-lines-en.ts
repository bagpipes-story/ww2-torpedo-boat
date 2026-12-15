// 味方の大発の輸送隊（jp_01）と隼艇（jp_01 のハード）の英語（v0.11.0 S4a）: ui/convoy-lines と ui/gunboat-lines の文と同じキー・同じ分かれ・同じ色で、句は i18n/en/pt。
// 呼ぶのは英語の ui/pt-lines-en・ui/mission-line・ui/dawn-lines-en・ui/result-*-en（日本語の関数は今のまま）。Phaser・DOM を読まない（tests から型検査ごと読める）。
import { CONVOY_LEFT_STEP_M, CONVOY_MARKER_STEP_M } from '../config/convoy-config';
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import { PT_DISTANCE_STEP_M } from '../config/pt-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { bearingJa } from '../core/briefing';
import type { ConvoyTelemetry } from '../core/convoy';
import { dirEn } from '../i18n/en/briefing';
import { dirShortEn } from '../i18n/en/hud';
import { CONVOY_EN, GUNBOAT_EN, gunboatNameEn, runsTallyEn, totalTallyEn } from '../i18n/en/pt';
import { CONVOY_EV_ARRIVED, CONVOY_EV_GB_BEACH, CONVOY_EV_GB_SUNK, CONVOY_EV_KIND, convoyLeftStep } from './convoy-lines';
import { K_GB_DIR, K_GB_HP } from './gunboat-lines';
import type { HudLine } from './hud-lines';
import { K_BURST, K_BURST_FIRED, K_BURST_RESULT } from './pt-chase-lines';
import type { ConvoyResult, GunboatResult } from './result-types';

// ---------- 輸送隊（ui/convoy-lines） ----------

/** 「大発の上陸を待て  浜まで N m」（convoyWaitShoreJa の英語） */
export function convoyWaitShoreEn(leftStep: number): string {
  return CONVOY_EN.waitShore(leftStep * CONVOY_LEFT_STEP_M);
}

/** 平常の行（convoyNormalLine の英語） */
export function convoyNormalLineEn(t: BoatTelemetry): HudLine {
  const c = t.convoy;
  return { text: CONVOY_EN.normal(convoyLeftStep(c) * CONVOY_LEFT_STEP_M, t.pt.alive, c.fromDirJa === '' ? '' : dirEn(c.fromDirJa)), color: HUD_COLOR_STRONG };
}

/** 見えている PT に気づかれていない間（convoySlowLine の英語。dir は短い方角） */
export function convoySlowLineEn(distM: number, dir: string): HudLine {
  return { text: CONVOY_EN.slow(distM, dir), color: HUD_COLOR_STRONG };
}

/** 赤い線（標的が大発。convoyPassLine の英語） */
export function convoyPassLineEn(fired: boolean): HudLine {
  return { text: CONVOY_EN.pass(fired), color: HUD_COLOR_WARN };
}

/** 突撃（標的が大発。convoyRushLine の英語） */
export function convoyRushLineEn(dir: string, distM: number, seen: boolean): HudLine {
  return { text: seen ? CONVOY_EN.rushSeen(dir, distM) : CONVOY_EN.rushHeard(dir), color: HUD_COLOR_WARN };
}

/** 航過の結果（標的が大発。convoyPassResultLine の英語。hits < 0 が撃たず） */
export function convoyPassResultLineEn(hits: number, damagePerHit: number, tally: string, silenced = false): HudLine {
  if (hits < 0 && silenced) return { text: CONVOY_EN.saved(tally), color: HOME_COLOR_TEXT };
  if (hits < 0) return { text: CONVOY_EN.noFire(tally), color: HUD_COLOR_STRONG };
  if (hits === 0) return { text: CONVOY_EN.clean(tally), color: HOME_COLOR_TEXT };
  return { text: CONVOY_EN.hit(hits, hits * damagePerHit, tally), color: HUD_COLOR_STRONG };
}

/** 離脱の行に挟む「大発のそばへ戻れ（N m） ・ 」（convoyBreakTailJa の英語） */
export function convoyBreakTailEn(nearStep: number): string {
  return nearStep > 0 ? CONVOY_EN.breakTail(nearStep * CONVOY_MARKER_STEP_M) : '';
}

/** 出来事の行（convoyEventLine の英語） */
export function convoyEventLineEn(c: ConvoyTelemetry, event: number): HudLine {
  if (event === CONVOY_EV_ARRIVED) return { text: c.afloat > 0 ? CONVOY_EN.landedLeft(c.arrived, c.total, c.afloat) : CONVOY_EN.landedHome(c.arrived, c.total), color: HOME_COLOR_TEXT };
  if (c.afloat > 0) return { text: CONVOY_EN.sunkLeft(c.afloat), color: HUD_COLOR_WARN };
  return { text: c.arrived === 0 ? CONVOY_EN.wiped : CONVOY_EN.sunkHome(c.arrived, c.total), color: HUD_COLOR_WARN };
}

/** 呼びかけの頭（convoyCallJa の英語） */
export function convoyCallEn(c: ConvoyTelemetry): string {
  return c.arrived === 0 ? CONVOY_EN.callWiped : CONVOY_EN.callLanded(c.arrived, c.total);
}

/** Result の本文 1 行目（convoyResultLine の英語。verdict はハードの違いのある任務のハードだけ） */
export function convoyResultLineEn(c: ConvoyResult, verdict?: boolean): string {
  const sailing = c.total - c.arrived - c.sunk;
  const v = verdict === undefined ? null : verdict ? CONVOY_EN.verdictMet : c.arrived >= c.quota ? CONVOY_EN.verdictNoReturn : CONVOY_EN.verdictMissed;
  return CONVOY_EN.result(c.arrived, c.total, c.sunk, c.quota, v, c.hitsTaken, sailing);
}

/** Result の状況の行の頭（convoyHeadJa の英語。ptHead は ui/pt-lines-en の ptHeadEn） */
export function convoyHeadEn(c: ConvoyResult, ptHead: string): string {
  return CONVOY_EN.head(c.arrived, c.total, ptHead);
}

// ---------- 隼艇（ui/gunboat-lines） ----------

/** 「南西の隼艇を狙う」の英語（key の隼艇の方角） */
function aimEn(key: number, name: string): string {
  return GUNBOAT_EN.aim(name, dirShortEn(bearingJa(((key >> K_GB_DIR) & 7) * 45)));
}

/** 赤い線（標的が隼艇。gunboatPassLine の英語。name は英語の名） */
export function gunboatPassLineEn(key: number, name: string): HudLine {
  const what = (key & K_BURST) !== 0 ? ((key & K_BURST_FIRED) !== 0 ? GUNBOAT_EN.whatBurst : GUNBOAT_EN.whatPursuit) : (key & 1) !== 0 ? GUNBOAT_EN.whatStrafe : GUNBOAT_EN.whatRun;
  return { text: GUNBOAT_EN.pass(what, aimEn(key, name)), color: HUD_COLOR_WARN };
}

/** 突撃（今の標的が隼艇。gunboatRushLine の英語。dir は PT の短い方角） */
export function gunboatRushLineEn(key: number, dir: string, distM: number, seen: boolean, name: string): HudLine {
  return { text: seen ? GUNBOAT_EN.rushSeen(dir, distM, aimEn(key, name)) : GUNBOAT_EN.rushHeard(dir, aimEn(key, name)), color: HUD_COLOR_WARN };
}

/** 追ってくる PT（今の標的が隼艇。gunboatChaseLine の英語） */
export function gunboatChaseLineEn(key: number, name: string): HudLine {
  const d = ((key >> 6) & 63) * PT_DISTANCE_STEP_M;
  return { text: GUNBOAT_EN.chase(dirShortEn(bearingJa(((key >> 3) & 7) * 45)), d, aimEn(key, name)), color: HUD_COLOR_WARN };
}

/** 攻撃の結果（最後の攻撃の標的が隼艇。gunboatResultLine の英語） */
export function gunboatResultLineEn(t: BoatTelemetry, key: number, hits: number, silenced: boolean): HudLine {
  const p = t.pt;
  const name = gunboatNameEn(t.gunboat.labelJa);
  const burst = (key & K_BURST_RESULT) !== 0;
  const tally = burst ? totalTallyEn(p.bursts) : runsTallyEn(p.passes, p.maxPasses);
  if (hits < 0 && silenced && !burst) return { text: GUNBOAT_EN.saved(name, tally), color: HOME_COLOR_TEXT };
  if (hits < 0) return { text: GUNBOAT_EN.noFire(name, burst, tally), color: HUD_COLOR_STRONG };
  const who = burst ? GUNBOAT_EN.whoBurst(name) : name;
  if (hits === 0) return { text: GUNBOAT_EN.clean(who, tally), color: HOME_COLOR_TEXT };
  return { text: GUNBOAT_EN.hit(who, hits, (key >> K_GB_HP) & 63, t.gunboat.maxHp, tally), color: HUD_COLOR_STRONG };
}

/** 輸送隊の出来事の行（convoyEventLineGb の英語） */
export function convoyEventLineGbEn(t: BoatTelemetry, event: number): HudLine {
  const name = gunboatNameEn(t.gunboat.labelJa);
  if ((event & CONVOY_EV_KIND) === CONVOY_EV_GB_SUNK) return { text: GUNBOAT_EN.sunkEvent(name), color: HUD_COLOR_WARN };
  const l = convoyEventLineEn(t.convoy, event & CONVOY_EV_KIND);
  return (event & CONVOY_EV_GB_BEACH) !== 0 ? { text: `${l.text}${GUNBOAT_EN.beachTail(name)}`, color: l.color } : l;
}

/** Result の隼艇の 1 行（gunboatResultLineJa の英語。HUD の結果の行 gunboatResultLineEn と名を分けた） */
export function gunboatResultRowEn(g: GunboatResult): string {
  const name = gunboatNameEn(g.labelJa);
  const head = g.sunk ? GUNBOAT_EN.resultSunk(name, Math.round(g.sunkS)) : GUNBOAT_EN.resultAlive(name, Math.ceil(g.hp), g.maxHp);
  const gun = g.shots === 0 ? GUNBOAT_EN.resultIdle : GUNBOAT_EN.resultGun(g.hits, g.shots, g.retired, g.ptSunk, g.suppressions);
  return GUNBOAT_EN.result(head, gun, g.attacked);
}
