// 任務の行（上中央の 4 行目「［任務］…」。ui/objective-specs）の英語（v0.11.0 S4a から任務ごとに足す）: 頭の札・達成の尾・未達の尾と、任務ごとの文。
// 日本語は config/objective-hud-config と ui/objective-specs のまま（使う所で isEn() ? 英語 : 日本語）。値の import は ./format だけ（R8）。
// 長さ（tests/i18n-jp-hud）: 20 px で W 1280 の幅 556 px に縮んで 16 px 以上（英語で約 57 字まで）。
import { SEP } from './format';

/** 頭の札・達成の数に届いた尾（帰投しなければ未達のまま）・もう届かない尾 */
export const OBJECTIVE_TAG_EN = '[Mission] ';
export const OBJECTIVE_DONE_EN = 'Go home to win';
export const OBJECTIVE_FAIL_EN = 'Failed';

/** 大発の輸送隊（jp_01）: 「[Mission] Barges landed 1/3 (need 2) · Sailing 2」・届けば「… · Go home to win · Sailing 1」（2 行目と Result と同じ landed・Sailing） */
export const OBJECTIVE_CONVOY_EN = {
  head: (a: number, t: number): string => `${OBJECTIVE_TAG_EN}Barges landed ${a}/${t}`,
  done: (head: string, afloat: number): string => `${head}${SEP}${OBJECTIVE_DONE_EN}${afloat > 0 ? `${SEP}Sailing ${afloat}` : ''}`,
  going: (head: string, quota: number, afloat: number, fail: boolean): string => `${head} (need ${quota})${SEP}Sailing ${afloat}${fail ? `${SEP}${OBJECTIVE_FAIL_EN}` : ''}`,
} as const;
