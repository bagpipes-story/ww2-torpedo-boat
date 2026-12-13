// T-14 の 13mm 機銃（v0.6.3 実機 1 回目。spec r1 §E.1）の HUD の 2 行目: 射撃（状態・PT までの距離・命中・弾倉の交換）と出来事（撃退・撃沈・残りの隻数）の文とキャッシュのキー。
// ui/pt-lines の ptKey / ptLine がこの 2 つのモードのときに呼ぶ。Phaser も DOM を読む config も使わない（tests から型検査ごと読める）。
// v0.6.3 実機 2 回目: 出来事に制圧（追撃の PT が 13mm を 3 発受けて追撃をやめ離れる。core/pt-damage の PT_GUN_EV_SUPPRESS = 4）を足した。
// レビュー ux-3: 同じ PT の連射の結果を出来事の行に足す（ui/pt-line-clock が決めて mergeBurstBits を出来事のキーに足す）。
// 距離は gun-battery が撃つときに求めた targetM を 50 m 刻みで切り上げる（平方根を足さない）。キーは行に出る値だけを詰める（50 m・命中 1 発・交換の 1 秒ごとにしか組み直さない）。
// v0.6.4 レビュー ux-1: 輸送隊（jp_01）の決着の前に戦う PT が残らなければ「帰投せよ」ではなく「大発の上陸を待て」（キーの bit 14。jp_05 は立たない）。
// v0.6.6（隼艇。jp_01 のハード）: 隼艇の砲が起こした出来事は頭を「隼艇 撃退！ 米PT 1 隻が離脱」など（キーの bit 15＝ui/gunboat-lines の K_GUNBOAT_EVENT）。ほかは同じ。
// v0.6.9（jp_04）: 揚陸の決着の前に戦う PT が残らなければ「揚陸を待て」（同じ bit 14。連射の結果を足した行も同じ 5 字。t.landing.enabled の任務だけ）。
// v0.6.10 S6（卯月。jp_04）: 卯月の砲が起こした出来事は頭を「卯月 撃退！ 米PT 1 隻が離脱」など（キーの bit 16＝ui/ally-lines の K_ALLY_EVENT。隼艇と同じ頭の形・足した連射は「自艇」）。
import { GUN_BUTTON_LABEL } from '../config/hunt-config';
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import { PT_DISTANCE_STEP_M, PT_MARKER_LABEL, PT_NAME_DEFAULT_JA, PT_RESULT_SHOW_MS, PT_SUNK_DEFAULT_JA } from '../config/pt-config';
import type { BoatTelemetry } from '../core/boat-motion';
import type { PtTelemetry } from '../core/pt-boats';
import { GUN_FIRING, GUN_NO_TARGET, GUN_OUT_OF_ARC, GUN_OUT_OF_RANGE, GUN_SAFE } from '../core/gun-battery';
import { PT_GUN_EV_CREW, PT_GUN_EV_SUNK, PT_GUN_EV_SUPPRESS } from '../core/pt-damage';
import { PT_GUN_RELOAD } from '../core/pt-gun';
import { K_ALLY_EVENT } from './ally-lines';
import { CONVOY_WAIT_JA, CONVOY_WAIT_SHORT_JA, convoyWaiting } from './convoy-lines';
import { K_GUNBOAT_EVENT, gunboatEventHeadJa } from './gunboat-lines';
import type { HudLine } from './hud-lines';
import { LANDING_WAIT_JA, landingWaiting } from './landing-lines';
import { GUN_BUTTON_EN, gunReloadLabelEn } from '../i18n/en/hud';

/** キーの詰め方（射撃）: 状態 3 ビット | 速くて散る | 遠い | 距離の刻み 6 ビット | 命中 6 ビット | 交換の残り秒 3 ビット */
export const K_FAST = 1 << 3;
export const K_FAR = 1 << 4;
export const K_DIST = 5;
export const K_HITS = 11;
export const K_RELOAD = 17;

/**
 * 射撃の行のキー（モード MISSION_PT_GUN）。撃っている: 状態 | 速い | 遠い（表示の距離が有効射程の外。両方なら「遠くて速い」＝レビュー ux-6）| 距離の刻み | 命中（速い・遠いの文には出ないので 0）、
 * 弾倉交換: 状態 | 残り秒の切り上げ、ほか: 状態だけ（見えない・煙幕は同じ文なので同じキー）
 */
export function ptGunKey(t: BoatTelemetry): number {
  const p = t.pt;
  const st = p.gunStatus;
  if (st === PT_GUN_RELOAD) return st | (Math.min(7, Math.max(1, Math.ceil(p.reloadLeftS))) << K_RELOAD);
  if (st === GUN_SAFE || st === GUN_OUT_OF_ARC || st === GUN_OUT_OF_RANGE) return st;
  if (st !== GUN_FIRING) return GUN_NO_TARGET;
  const d = Math.min(63, Math.ceil(p.gunTargetM / PT_DISTANCE_STEP_M));
  const fast = p.gunFast;
  const far = d * PT_DISTANCE_STEP_M > p.gunEffectiveM;
  return st | (fast ? K_FAST : 0) | (far ? K_FAR : 0) | (d << K_DIST) | (fast || far ? 0 : Math.min(63, p.gunHits) << K_HITS);
}

/** 射撃の行の文と色（key は同じフレームの ptGunKey。距離・命中・交換の秒はキーから、射程・有効射程・静音の上限はテレメトリの出撃時の値から） */
export function ptGunLine(t: BoatTelemetry, key: number): HudLine {
  const p = t.pt;
  const st = key & 7;
  if (st === PT_GUN_RELOAD) return { text: `弾倉交換 ・ あと ${(key >> K_RELOAD) & 7} 秒`, color: HUD_COLOR_STRONG };
  if (st === GUN_OUT_OF_ARC) return { text: '射界外 ・ 舷側に向けよ（艇首・艇尾は撃てない）', color: HUD_COLOR_WARN };
  if (st === GUN_OUT_OF_RANGE) return { text: `射程外 ・ ${p.gunRangeM} m まで引きつけよ`, color: HUD_COLOR_WARN };
  const nm = t.ptNames ? t.ptNames.nameJa : PT_MARKER_LABEL; // 隊の名（v0.8.5 S4。us_07 は「Sボート」。米PT の任務は今の「PT」のまま）
  if (st !== GUN_FIRING) return { text: `撃てる ${nm} が見えない`, color: HUD_COLOR_STRONG };
  const head = `射撃中 ・ ${nm} ${((key >> K_DIST) & 63) * PT_DISTANCE_STEP_M} m`;
  // 速くて遠いは 1 つの文で両方を言う（レビュー ux-6: 速いだけを言うと、14 kt に落としても 550 m ではまだ当たらず、2 度目の直しが要った）
  if ((key & K_FAST) !== 0 && (key & K_FAR) !== 0) return { text: `${head} ・ 遠くて速い（${p.gunEffectiveM} m 以内・${p.silentMaxKt} kt 以下で）`, color: HUD_COLOR_WARN };
  if ((key & K_FAST) !== 0) return { text: `${head} ・ 速くて散る（${p.silentMaxKt} kt 以下で）`, color: HUD_COLOR_WARN };
  if ((key & K_FAR) !== 0) return { text: `${head} ・ 遠い（${p.gunEffectiveM} m 以内で）`, color: HUD_COLOR_WARN };
  // 命中はその夜の計（どの PT への命中も。レビュー ux-5: 輪の中の PT への命中に読めた）
  return { text: `${head} ・ 命中 計 ${(key >> K_HITS) & 63}`, color: HUD_COLOR_STRONG };
}

/**
 * 時刻で出す行（13mm の出来事・航過の結果）の表示の終わり ms（ui/pt-line-clock が毎フレーム。untilMs は通し番号が増えたときに now + PT_RESULT_SHOW_MS）。
 * 上の行に隠れている間（hidden）は終わりを先へ送り、隠れなくなってから PT_RESULT_SHOW_MS 出す。時間切れの後は変えない。R5 ヘッドレス: 航過中の PT が撃退されて
 * 黙ったまま抜ける間に 2.5 秒が赤い線の下で過ぎ、「撃退！ … 残り 1 隻」が出ない夜が 14 回のうち 6 回あった（出来事は赤い線の後、航過の結果は出来事の後に出す）。
 * 実機 2 回目のレビュー R2: 出来事は 1 度出たらもう送らない（pt-line-clock が hidden を偽にする。出た後は時計のまま終わる）。
 * showMs は隠れなくなってから出す ms（既定 PT_RESULT_SHOW_MS。輸送隊の出来事は CONVOY_EVENT_SHOW_MS＝v0.6.4 実機 1 回目のレビュー ux-2。jp_05 の行は既定のまま）
 */
export function holdShowUntil(untilMs: number, hidden: boolean, nowMs: number, showMs = PT_RESULT_SHOW_MS): number {
  return hidden && nowMs < untilMs ? nowMs + showMs : untilMs;
}

/** 出来事のキーの「戦う PT が残らず、輸送隊の決着を待つ」（bit 14。足した連射の結果の 6〜13 の上） */
export const K_WAIT = 1 << 14;

/**
 * 出来事の行のキー（モード MISSION_PT_GUN_EVENT）: 種類（PT_GUN_EV_*）| まだ戦う PT の数 << 3 | 戦う PT が残らず輸送隊の決着を待つ << 14 | 隼艇の砲が起こした << 15（v0.6.6）|
 * 卯月の砲が起こした << 16（v0.6.10 S6）。足した連射の結果は ptKey が mergeBurstBits を足す
 */
export function ptGunEventKey(t: BoatTelemetry): number {
  return (
    t.pt.gunEvent | (Math.min(7, t.pt.fighting) << 3) | (t.pt.fighting === 0 && (convoyWaiting(t.convoy) || landingWaiting(t.landing)) ? K_WAIT : 0) | (t.pt.gunEventByGunboat ? K_GUNBOAT_EVENT : 0) |
    (t.ally.gunEvent ? K_ALLY_EVENT : 0)
  );
}

/** 出来事のキーに足す連射の結果（レビュー ux-3）: 足した | 撃った << 7 | 被弾 << 8（63 まで） */
export const K_MERGED = 1 << 6;
export const K_MERGED_FIRED = 1 << 7;
export const K_MERGED_HITS = 8;

/** 最後に終えた連射の結果を出来事のキーに足すビット（ui/pt-line-clock が結果の通し番号が増えたときに 1 回だけ写す。後の攻撃で変わらない） */
export function mergeBurstBits(p: PtTelemetry): number {
  return K_MERGED | (p.lastPassFired ? K_MERGED_FIRED : 0) | (Math.min(63, p.lastPassHits) << K_MERGED_HITS);
}

/**
 * 出来事の行（味方の青）: 撃退（死傷・穴だらけ）・撃沈・制圧（追撃をやめて離れる。制圧された PT はまだ戦う数に入る）と、まだ戦う PT の数（0 なら「帰投せよ」、輸送隊の決着の前は「大発の上陸を待て」。
 * 連射の結果を足した行は「上陸を待て」）。
 * その PT の連射の結果を足した行は間に「連射 被弾 N 発（HP −x）」「連射 被弾なし」「連射を撃たせなかった」（damagePerHit は PT の 1 発の HP）。
 * 隼艇の砲が起こした出来事（v0.6.6）は頭が「隼艇 撃退！ 米PT 1 隻が離脱」など（gunboatJa は data の隼艇の名）で、足した連射の結果は「自艇 被弾 N 発（HP −x）」「自艇 被弾なし」。
 * landing は揚陸の任務（v0.6.9。待ちの語は「揚陸を待て」）。卯月の砲が起こした出来事（v0.6.10 S6。キーの K_ALLY_EVENT）は隼艇と同じ頭の形で allyJa（data の卯月の呼び名）
 */
export function ptGunEventLine(key: number, damagePerHit: number, gunboatJa = '', landing = false, allyJa = '', nm = PT_NAME_DEFAULT_JA, sunkJa = PT_SUNK_DEFAULT_JA): HudLine {
  const kind = key & 7;
  const n = (key >> 3) & 7;
  const head =
    (key & K_GUNBOAT_EVENT) !== 0
      ? gunboatEventHeadJa(kind, gunboatJa)
      : (key & K_ALLY_EVENT) !== 0
        ? gunboatEventHeadJa(kind, allyJa)
        : kind === PT_GUN_EV_SUPPRESS ? `${nm} 制圧！ 追撃をやめて離れる` : kind === PT_GUN_EV_SUNK ? `${nm} 撃沈！ ${sunkJa}` : kind === PT_GUN_EV_CREW ? `${nm} 撃退！ 死傷者が出て離脱` : `${nm} 撃退！ 穴だらけで離脱`;
  const h = (key >> K_MERGED_HITS) & 63;
  // 足すのは自艇への連射の結果。隼艇・卯月の出来事の行では「自艇 被弾 N 発」（頭の「隼艇」と「連射 被弾」で隼艇の被弾に読めた。同じ 2 字で幅は同じ。レビュー ux:ux-2）
  const who = (key & (K_GUNBOAT_EVENT | K_ALLY_EVENT)) !== 0 ? '自艇' : '連射';
  const burst = (key & K_MERGED) === 0 ? '' : ` ・ ${(key & K_MERGED_FIRED) === 0 ? '連射を撃たせなかった' : h === 0 ? `${who} 被弾なし` : `${who} 被弾 ${h} 発（HP −${h * damagePerHit}）`}`;
  const wait = landing ? LANDING_WAIT_JA : burst === '' ? CONVOY_WAIT_JA : CONVOY_WAIT_SHORT_JA;
  return { text: `${head}${burst} ・ ${n !== 0 ? `残り ${n} 隻` : (key & K_WAIT) !== 0 ? wait : '帰投せよ'}`, color: HOME_COLOR_TEXT };
}

/**
 * 機銃ボタン（v0.6.7 までは射撃ボタン）の弾倉交換の残り秒の整数（交換中でない・弾倉の無い任務は 0）。HudScene はこれが変わったときだけボタンの文字と濃さを替える（レビュー ux-2: 赤い線の下で弾が止まる訳が見えなかった）。
 * 米PT への 13mm・25mm（jp_01・jp_05）と大発への砲（us_03。v0.6.8 実機 1 回目）の大きい方（どちらも切り上げ）
 */
export function gunButtonReloadN(t: BoatTelemetry): number {
  const pt = t.pt.gunEnabled && t.pt.reloadLeftS > 0 ? Math.ceil(t.pt.reloadLeftS) : 0;
  return Math.max(pt, t.gunReloadLeftS > 0 ? Math.ceil(t.gunReloadLeftS) : 0);
}

/** 機銃ボタンの文字: 弾倉の交換中は「弾倉交換 N」（2 行目と同じ切り上げ）、ほかはいつもの「機銃 押し続け」 */
export function gunButtonLabel(reloadN: number): string {
  return reloadN > 0 ? `弾倉交換\n${reloadN}` : GUN_BUTTON_LABEL;
}

/** gunButtonLabel の英語（v0.11.0 S3a） */
export function gunButtonLabelEn(reloadN: number): string {
  return reloadN > 0 ? gunReloadLabelEn(reloadN) : GUN_BUTTON_EN;
}
