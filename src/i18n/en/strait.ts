// 海峡の夜（us_04）のレーダーと列の英語（v0.11.0 S5）: ui/radar-lines の 2 行目の出来事・ui/strait-lines の衝突の危険・緑の端の印・Result のレーダーと列の通過の 1 行ずつ。
// 片道の列（us_05）のレーダーの出来事も同じ物。日本語は ui/radar-lines・ui/strait-lines・ui/radar-result・ui/strait-result・config/strait-hud-config のまま（使う所で isEn() ? 英語 : 日本語）。
// 名（揚陸の地・列の呼び名）は data の値ごとの表（無ければ一般の語）。値の import は src/i18n の中だけ（R8）。数は日本語と同じ順（tests/i18n-us-s5）。
import { NBSP, SEP, count } from './format';
import { dirShortEn, forceEn } from './hud';

const m = (n: number): string => `${n}${NBSP}m`;
const sec = (n: number): string => `${n}${NBSP}s`;

/** 東の縁の先の名（missions_seed の transit.vila_label_ja の値ごと） */
const EAST_EN: Readonly<Record<string, string>> = { ビラ: 'Vila', スリガオ海峡: 'Surigao Strait' };
export const eastEn = (ja: string): string => EAST_EN[ja] ?? 'the east';

/** レーダーの 2 行目の出来事（ui/radar-lines の radar*LineJa。dirJa は bearingJa の 8 方位） */
export const RADAR_LINE_EN = {
  first: (dirJa: string, d: number, n: number): string => `Radar contact! ${dirShortEn(dirJa)} ${m(d)}${SEP}${count(n, 'contact')}${SEP}Out of sight`,
  fresh: (dirJa: string, d: number, n: number): string => `Radar: new contact ${dirShortEn(dirJa)} ${m(d)}${SEP}${count(n, 'contact')}`,
  gone: (eastJa: string, oneWay: boolean): string => `Contact gone E (${eastEn(eastJa)})${oneWay ? '' : `${SEP}It comes back this way after unloading`}`,
  back: (d: number): string => `Radar: new contact E ${m(d)}${SEP}Column returning?${SEP}Get off its track`,
} as const;

/** 衝突の危険（ui/strait-lines の bowOnLineJa。picket は駆潜艇） */
export const bowOnEn = (d: number, picket: boolean): string => `Collision risk! ${picket ? 'Sub chaser' : 'Destroyer'} ${m(d)}${SEP}Bow on you`;

/** 緑の端の印のラベルの頭（config/strait-hud-config の RADAR_MARKER_LABEL_JA） */
export const RADAR_MARKER_EN = 'Radar';

/** Result のレーダーの 1 行（ui/radar-result） */
export const RADAR_RESULT_EN = {
  none: 'No contact',
  first: (dirJa: string, d: number, soon: boolean, s: number): string => `First contact ${dirShortEn(dirJa)} ${m(d)} (${soon ? 'at the start' : `${sec(s)} in`})`,
  line: (first: string, shots: number, hits: number): string => `Radar: ${first}${SEP}Torpedoes fired unseen: ${shots > 0 ? `${shots} (hits ${hits})` : '0'}`,
} as const;

/** 列の呼び名（Result の頭。dawn_withdraw.force_ja の値か、無い時の「列」） */
const COLUMN_EN: Readonly<Record<string, string>> = { 列: 'Column' };
const columnEn = (ja: string): string => COLUMN_EN[ja] ?? forceEn(ja).replace(/^The /, '');

/** Result の列の通過の 1 行（ui/strait-result の straitResultLineJa） */
export const straitResultEn = (forceJa: string, inCount: number, outCount: number, sunk: number, vilaJa: string, away: number, inbound: number): string =>
  `${columnEn(forceJa)}: in ${inCount} → out ${outCount} (sunk ${sunk}, stayed at ${eastEn(vilaJa)} ${away}${inbound > 0 ? `, still inbound ${inbound}` : ''})`;
/** 海峡の陸と切れ目の名（missions_seed の shores の labels[].label_ja・gap_label_ja の値ごと。systems/strait-terrain の世界の札） */
const SHORE_EN: Readonly<Record<string, string>> = {
  コロンバンガラ島: 'Kolombangara',
  ギゾ島: 'Gizo',
  アランデル島: 'Arundel',
  ファーガソン水道: 'Ferguson Passage',
  ボホール島: 'Bohol',
  カミギン島: 'Camiguin',
  ミンダナオ海: 'Mindanao Sea',
};
export const shoreLabelEn = (ja: string): string => SHORE_EN[ja] ?? 'Island';
/** tests だけが読む（表の鍵の一覧） */
export const STRAIT_EN_KEYS = { east: Object.keys(EAST_EN), shores: Object.keys(SHORE_EN) } as const;
