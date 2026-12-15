// 米PT の 13mm の射撃と出来事・追撃と連射の英語（v0.11.0 S4a）: ui/pt-gun-lines の ptGunLine・ptGunEventLine と ui/pt-chase-lines の burstLine・chaseLine・burstResultLine と
// 同じキー・同じ分かれ・同じ色で、句は i18n/en/pt。呼ぶのは英語の ui/pt-lines-en だけ（日本語の関数は今のまま）。Phaser・DOM を読まない（tests から型検査ごと読める）。
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import { PT_DISTANCE_STEP_M } from '../config/pt-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { bearingJa } from '../core/briefing';
import { GUN_FIRING, GUN_OUT_OF_ARC, GUN_OUT_OF_RANGE } from '../core/gun-battery';
import { PT_GUN_EV_CREW, PT_GUN_EV_SUNK, PT_GUN_EV_SUPPRESS } from '../core/pt-damage';
import type { PtTelemetry } from '../core/pt-boats';
import { PT_GUN_RELOAD } from '../core/pt-gun';
import { dirShortEn } from '../i18n/en/hud';
import { CONVOY_EN, GUNBOAT_EVENT_EN, PT_CHASE_EN, PT_GUN_EN, totalTallyEn } from '../i18n/en/pt';
import { K_ALLY_EVENT } from './ally-lines';
import { K_GUNBOAT_EVENT } from './gunboat-lines';
import type { HudLine } from './hud-lines';
import { K_BURST_ARC, K_BURST_BOW, K_BURST_DIR, K_BURST_FIRED, K_BURST_RETIRED, K_BURST_SILENCED } from './pt-chase-lines';
import { K_DIST, K_FAR, K_FAST, K_HITS, K_MERGED, K_MERGED_FIRED, K_MERGED_HITS, K_RELOAD, K_WAIT as K_GUN_WAIT } from './pt-gun-lines';

/** 射撃の行（ptGunLine の英語）。nm は隊の名（'PT'・'S-boat'） */
export function ptGunLineEn(t: BoatTelemetry, key: number, nm: string): HudLine {
  const p = t.pt;
  const st = key & 7;
  if (st === PT_GUN_RELOAD) return { text: PT_GUN_EN.reload((key >> K_RELOAD) & 7), color: HUD_COLOR_STRONG };
  if (st === GUN_OUT_OF_ARC) return { text: PT_GUN_EN.arc, color: HUD_COLOR_WARN };
  if (st === GUN_OUT_OF_RANGE) return { text: PT_GUN_EN.range(p.gunRangeM), color: HUD_COLOR_WARN };
  if (st !== GUN_FIRING) return { text: PT_GUN_EN.none(nm), color: HUD_COLOR_STRONG };
  const head = PT_GUN_EN.head(nm, ((key >> K_DIST) & 63) * PT_DISTANCE_STEP_M);
  if ((key & K_FAST) !== 0 && (key & K_FAR) !== 0) return { text: `${head}${PT_GUN_EN.fastFar(p.gunEffectiveM, p.silentMaxKt)}`, color: HUD_COLOR_WARN };
  if ((key & K_FAST) !== 0) return { text: `${head}${PT_GUN_EN.fast(p.silentMaxKt)}`, color: HUD_COLOR_WARN };
  if ((key & K_FAR) !== 0) return { text: `${head}${PT_GUN_EN.far(p.gunEffectiveM)}`, color: HUD_COLOR_WARN };
  return { text: `${head}${PT_GUN_EN.hits((key >> K_HITS) & 63)}`, color: HUD_COLOR_STRONG };
}

/** 隼艇・卯月の砲が起こした出来事の頭（gunboatEventHeadJa の英語） */
export function gunboatEventHeadEn(kind: number, name: string): string {
  return kind === PT_GUN_EV_SUPPRESS ? GUNBOAT_EVENT_EN.suppress(name) : kind === PT_GUN_EV_SUNK ? GUNBOAT_EVENT_EN.sunk(name) : GUNBOAT_EVENT_EN.drove(name);
}

/**
 * 出来事の行（ptGunEventLine の英語。同じキー）。gunboatEn・allyEn は隼艇・卯月の英語の名、nm は隊の名、sunkEn は沈む時の言葉、
 * landingWaitEn は揚陸の任務の待ちの語（揚陸の任務は S4b まで日本語の行なので今は ''）
 */
export function ptGunEventLineEn(key: number, damagePerHit: number, gunboatEn: string, nm: string, sunkEn: string, allyEn = '', landingWaitEn = ''): HudLine {
  const kind = key & 7;
  const n = (key >> 3) & 7;
  const head =
    (key & K_GUNBOAT_EVENT) !== 0
      ? gunboatEventHeadEn(kind, gunboatEn)
      : (key & K_ALLY_EVENT) !== 0
        ? gunboatEventHeadEn(kind, allyEn)
        : kind === PT_GUN_EV_SUPPRESS ? PT_GUN_EN.suppress(nm) : kind === PT_GUN_EV_SUNK ? PT_GUN_EN.sunk(nm, sunkEn) : kind === PT_GUN_EV_CREW ? PT_GUN_EN.crew(nm) : PT_GUN_EN.riddled(nm);
  const h = (key >> K_MERGED_HITS) & 63;
  const who = (key & (K_GUNBOAT_EVENT | K_ALLY_EVENT)) !== 0 ? PT_GUN_EN.you : PT_GUN_EN.burst;
  const burst = (key & K_MERGED) === 0 ? '' : ` · ${(key & K_MERGED_FIRED) === 0 ? PT_GUN_EN.burstDenied : h === 0 ? PT_GUN_EN.burstClean(who) : PT_GUN_EN.burstHit(who, h, h * damagePerHit)}`;
  const wait = landingWaitEn !== '' ? landingWaitEn : burst === '' ? CONVOY_EN.wait : CONVOY_EN.waitShort;
  return { text: `${head}${burst} · ${n !== 0 ? PT_GUN_EN.left(n) : (key & K_GUN_WAIT) !== 0 ? wait : PT_GUN_EN.returnHome}`, color: HOME_COLOR_TEXT };
}

/** 連射の行（burstLine の英語） */
export function burstLineEn(key: number, nm: string): HudLine {
  if ((key & K_BURST_SILENCED) !== 0) return { text: (key & K_BURST_RETIRED) !== 0 ? PT_CHASE_EN.retired(nm) : PT_CHASE_EN.suppressed(nm), color: HOME_COLOR_TEXT };
  const tail = (key & K_BURST_ARC) === 0 ? PT_CHASE_EN.holdFire : PT_CHASE_EN.holdArc((key & K_BURST_BOW) !== 0);
  return { text: PT_CHASE_EN.burst(nm, (key & K_BURST_FIRED) !== 0, dirShortEn(bearingJa(((key >> K_BURST_DIR) & 7) * 45)), tail), color: HUD_COLOR_WARN };
}

/** 追ってくる PT の行（chaseLine の英語） */
export function chaseLineEn(key: number, hint: boolean, rangeM: number, nm: string): HudLine {
  const d = ((key >> 6) & 63) * PT_DISTANCE_STEP_M;
  const tail = d > rangeM ? PT_CHASE_EN.closeTo(rangeM) : hint ? PT_CHASE_EN.fireHint : PT_CHASE_EN.fireBack;
  return { text: PT_CHASE_EN.chase(nm, dirShortEn(bearingJa(((key >> 3) & 7) * 45)), d, tail), color: HUD_COLOR_WARN };
}

/** 連射の結果の行（burstResultLine の英語） */
export function burstResultLineEn(p: PtTelemetry): HudLine {
  const tally = totalTallyEn(p.bursts);
  if (!p.lastPassFired) return { text: PT_CHASE_EN.resultDenied(tally), color: HOME_COLOR_TEXT };
  if (p.lastPassHits === 0) return { text: PT_CHASE_EN.resultClean(tally), color: HOME_COLOR_TEXT };
  return { text: PT_CHASE_EN.resultHit(p.lastPassHits, p.lastPassHits * p.damagePerHit, tally), color: HUD_COLOR_STRONG };
}
