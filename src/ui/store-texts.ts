// ストア（v0.9.0 S1）の文: 点の書き方・札の状態・効く任務・Briefing の「装備: カスタム」の 2 行目・Result の得点の行の後ろ「 ・ ストア +M（計 T 点）」・見出しの印。
// Phaser も DOM を読む config も使わない（文を組むだけ。tests/store-texts が node で読める）。数は data/store.json と艇・魚雷の data から（直書きしない）。
import type { GameData } from '../config/game-data';
import { effectiveStoreItems } from '../config/custom-loadout';
import { getStoreCatalogue } from '../config/store-data';
import { RESULT_CUSTOM_TAG_JA, STORE_EQUIPPED_JA, STORE_UNEQUIPPED_JA } from '../config/store-layout-config';
import type { StoreItem, StoreState } from '../core/store';
import { LOADOUT_EN, STORE_NAME_EN } from '../i18n/en/store';
import { SEP } from '../i18n/en/format';
import { HEAD_TAIL_EN, rewardEn, storePartEn } from '../i18n/en/result';

/** 12345 → 「12,345」（3 桁ごとのコンマ。端末の言語設定に依らない） */
export function formatPoints(n: number): string {
  const s = String(Math.max(0, Math.round(n)));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 倍率の短い字（小数 2 桁まで・末の 0 を落とす: 1.5・2.25・3.375 → 3.38。v0.13.0 IP1 の応急修理の段） */
export function formatFactor(f: number): string {
  return String(Math.round(f * 100) / 100);
}

/** 財布「所持 12,345 点」 */
export function walletJa(points: number): string {
  return `所持 ${formatPoints(points)} 点`;
}

/** 状態の色の種類（殴り込みのタブだけ poor＝足りない値段・max＝みな持っている鎖〔金〕。足りない値段はどちらのタブも灰と財布の割合の帯で見せる＝赤は保存できなかった時だけ。v0.13.7） */
export type StoreCardTone = 'price' | 'short' | 'on' | 'off' | 'poor' | 'max';

/**
 * 格子の 1 枚の右の状態: 持っていなければ値段（足りなければ short）、持っていれば「装着中」／「外している」。
 * ご褒美（v0.9.0 IP3）はまだ持っていなければ値段の代わりに進み「n/13」（progress。ハード × 史実 × デフォルト＝IP4 で達成した任務の数）
 */
export function storeCardState(s: StoreState, item: StoreItem, progress: { readonly done: number; readonly total: number } = { done: 0, total: 0 }): { text: string; tone: StoreCardTone } {
  if (s.owned.includes(item.id)) return s.off.includes(item.id) ? { text: STORE_UNEQUIPPED_JA, tone: 'off' } : { text: STORE_EQUIPPED_JA, tone: 'on' };
  if (item.reward) return { text: `${progress.done}/${progress.total}`, tone: 'short' };
  return { text: `${formatPoints(item.price)} 点`, tone: s.points >= item.price ? 'price' : 'short' };
}

/** 品が何かを変える任務（ストアを開く条件の任務の順。Briefing の切り替えが出る任務と同じ判定） */
export function storeItemMissionIds(data: GameData, item: StoreItem): string[] {
  return getStoreCatalogue(data).openMissionIds.filter((id) => effectiveStoreItems(data, id, [item.id]).length > 0);
}

/** 文の幅の見積もり px（半角 0.602 em・全角 1 em。等幅の Menlo の比＝tests の textWidthPx と同じ） */
export function estimateTextPx(str: string, px: number): number {
  let w = 0;
  for (const ch of str) w += (ch.charCodeAt(0) < 0x2000 ? 0.602 : 1) * px;
  return w;
}

/** Briefing の「装備: カスタム」の 2 行目: 効く品の短い名を「・」で（見積もりの幅が maxPx を超えたら入るだけ並べて「ほか n」） */
export function loadoutSubJa(shortNames: readonly string[], maxPx: number, px: number): string {
  const all = shortNames.join('・');
  if (estimateTextPx(all, px) <= maxPx) return all;
  for (let k = shortNames.length - 1; k >= 1; k--) {
    const s = `${shortNames.slice(0, k).join('・')} ほか ${shortNames.length - k}`;
    if (estimateTextPx(s, px) <= maxPx) return s;
  }
  return `${shortNames[0] ?? ''} ほか ${shortNames.length - 1}`;
}

/** loadoutSubJa の英語（v0.11.0 S2。区切りは ' · '、入らなければ「+n more」） */
export function loadoutSubEn(shortNames: readonly string[], maxPx: number, px: number): string {
  const all = shortNames.join(SEP);
  if (estimateTextPx(all, px) <= maxPx) return all;
  for (let k = shortNames.length - 1; k >= 1; k--) {
    const s = `${shortNames.slice(0, k).join(SEP)} ${LOADOUT_EN.more(shortNames.length - k)}`;
    if (estimateTextPx(s, px) <= maxPx) return s;
  }
  return `${shortNames[0] ?? ''} ${LOADOUT_EN.more(shortNames.length - 1)}`;
}

/** Result の得点の行の後ろ（ストアが開いている端末だけ。Mission の endMission が 1 回だけ記録した物）: 「 ・ ストア +M（計 T 点）」。支度金を配った出撃は「 ・ 開店 +G」、書けなければ「（保存できず）」 */
export function storeResultPartJa(rec: { readonly credited: number; readonly granted: number; readonly total: number; readonly saved: boolean }): string {
  const grant = rec.granted > 0 ? ` ・ 開店 +${formatPoints(rec.granted)}` : '';
  return ` ・ ストア +${formatPoints(rec.credited)}${grant}（計 ${formatPoints(rec.total)} 点${rec.saved ? '' : '・保存できず'}）`;
}

/** Result の見出しの印（カスタムの出撃だけ。デフォルトの出撃は ''＝見出しは今と同じ） */
export function resultCustomTagJa(sortie: { readonly custom?: unknown }): string {
  return sortie.custom ? RESULT_CUSTOM_TAG_JA : '';
}

/** storeResultPartJa の英語（v0.11.0 S3b。同じ数・同じ分かれ） */
export function storeResultPartEn(rec: { readonly credited: number; readonly granted: number; readonly total: number; readonly saved: boolean }): string {
  return storePartEn(formatPoints(rec.credited), rec.granted > 0 ? formatPoints(rec.granted) : null, formatPoints(rec.total), rec.saved);
}

/** Result のご褒美の行（config/trophy-config の rewardResultJa の英語。v0.11.0 S3b。ids は store.json の id＝表に無ければ id のまま） */
export function rewardResultEn(ids: readonly string[]): string {
  return rewardEn(ids.map((id) => STORE_NAME_EN[id] ?? id));
}

/** resultCustomTagJa の英語（v0.11.0 S3b） */
export function resultCustomTagEn(sortie: { readonly custom?: unknown }): string {
  return sortie.custom ? HEAD_TAIL_EN.custom : '';
}
