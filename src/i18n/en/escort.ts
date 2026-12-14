// 僚艇（us_01 要人脱出。v0.4.4）の英語（v0.11.0 S4a の後。実機の指摘 2026-12-14「僚艇と他二行？日本語でした」で S5 から前へ）:
// 海の上の札・2 行目（沈没・遅れ・被弾）・4 行目の任務の行・Result の行。日本語は config/ui-config の ESCORT_LABEL・ui/hud-lines の escort*Line・
// ui/objective-specs の ESCORT_OBJECTIVE のまま（使う所で isEn() ? 英語 : 日本語 か pick）。値の import は ./format と ./objective だけ（R8）。
// 語は「VIP boat」（Briefing の「the companion boat carrying a VIP」と夜明けの空襲の行と Result の内訳も同じ語）。
import { NBSP, SEP, count } from './format';
import { OBJECTIVE_FAIL_EN, OBJECTIVE_TAG_EN } from './objective';

const m = (n: number): string => `${n}${NBSP}m`;

/** 僚艇の呼び名（札・行の頭・空襲の行・Result の内訳） */
export const VIP_BOAT_EN = 'VIP boat';
/** 海の上の札（日本語の ESCORT_LABEL「僚艇」） */
export const ESCORT_LABEL_EN = VIP_BOAT_EN;

export const ESCORT_EN = {
  /** 沈んだ後: 「僚艇 沈没 — 要人を失った ・ 帰投せよ N m」 */
  lost: (homeM: number): string => `${VIP_BOAT_EN} sunk — VIP lost${SEP}Go home ${m(homeM)}`,
  /** 離れすぎ: 「僚艇が遅れている N m ・ 減速して待て」 */
  lag: (lagM: number): string => `${VIP_BOAT_EN} ${m(lagM)} behind${SEP}Slow down, let it catch up`,
  /** 撃たれた直後: 「僚艇 被弾！ HP a / b ・ 転舵して連れて逃げよ／煙幕か光の外へ」 */
  hit: (hp: number, max: number, air: boolean): string => `${VIP_BOAT_EN} hit! HP ${hp} / ${max}${SEP}${air ? 'Turn, lead it clear' : 'Smoke, or get out of the light'}`,
} as const;

/** 4 行目の任務の行: 「[Mission] VIP boat HP 85/100 · Bring it home to win」（日本語の「連れて帰投で達成」）・沈めば「[Mission] VIP boat sunk · Failed」 */
export const OBJECTIVE_ESCORT_EN = {
  afloat: (hp: number, max: number): string => `${OBJECTIVE_TAG_EN}${VIP_BOAT_EN} HP ${hp}/${max}${SEP}Bring it home to win`,
  sunk: `${OBJECTIVE_TAG_EN}${VIP_BOAT_EN} sunk${SEP}${OBJECTIVE_FAIL_EN}`,
} as const;

/** Result の行: 無事（HP・被弾・最大の遅れ）か沈没（秒・被弾）と、駆逐艦に見つかった回数（0 なら見つからず） */
export const ESCORT_RESULT_EN = {
  unseen: 'Unseen by destroyers',
  seen: (n: number, sunk: boolean): string => `Spotted by destroyers ${n}×${sunk ? ' (destroyer sunk)' : ''}`,
  sunk: (s: number, hits: number, seen: string): string => `${VIP_BOAT_EN}: sunk (${s}${NBSP}s${SEP}${count(hits, 'hit')})${SEP}${seen}`,
  afloat: (hp: number, max: number, hit: string, lagM: number, seen: string): string => `${VIP_BOAT_EN}: HP ${hp} / ${max}${SEP}${hit}${SEP}Max lag ${m(lagM)}${SEP}${seen}`,
  hits: (hits: number, damage: number): string => `${count(hits, 'hit')} (HP −${damage})`,
  noHits: 'No hits',
} as const;
