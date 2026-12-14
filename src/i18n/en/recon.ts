// 報告の任務（us_05「スリガオ海峡・最初の接触」）の英語（v0.11.0 S5）: ui/recon-texts の 2 行目の出来事と常の文・呼びかけの頭・4 行目の任務の行・中継の端の印・Result の 2 行。
// 日本語は ui/recon-texts・ui/recon-result・ui/objective-specs・config/recon-hud-config のまま（使う所で isEn() ? 英語 : 日本語）。艦種の名詞は config/strait-hud-config の
// BOW_ON_NOUN_BY_CLASS_JA の値ごと、中継の輪の名と列の向きと速さは data と setup の値から。値の import は src/i18n の中だけ（R8）。数は日本語と同じ順（tests/i18n-us-s5）。
import { NBSP, SEP, count } from './format';
import { dirShortEn, dirsShortInOrderEn } from './hud';
import { OBJECTIVE_DONE_EN, OBJECTIVE_TAG_EN } from './objective';

const kt = (n: number): string => `${n}${NBSP}kt`;
const sec = (n: number): string => `${n}${NBSP}s`;

/** 艦種の名詞（BOW_ON_NOUN_BY_CLASS_JA の値ごと。小文字＝文の中） */
const CLASS_NOUN_EN: Readonly<Record<string, string>> = { 駆逐艦: 'destroyer', 重巡: 'heavy cruiser', 戦艦: 'battleship', 軽巡: 'light cruiser', 水上機母艦: 'seaplane tender', 駆潜艇: 'sub chaser' };
export const classNounEn = (ja: string): string => CLASS_NOUN_EN[ja] ?? 'warship';
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** 中継の輪の名（missions_seed の recon.relay.label_ja の値ごと） */
const RELAY_EN: Readonly<Record<string, string>> = { 隣の分隊: 'next section' };
export const relayEn = (ja: string): string => RELAY_EN[ja] ?? 'relay';
/** 世界の中継の輪の札（entities/relay-ring。文頭） */
export const relayRingLabelEn = (ja: string): string => { const s = relayEn(ja); return s.charAt(0).toUpperCase() + s.slice(1); };
/** 列の向きと速さ（systems/recon-telemetry の「東へ 18 ノット」＝8 方位と数） */
export function fleetEn(ja: string): string {
  if (ja === '') return '';
  const dir = dirsShortInOrderEn(ja)[0] ?? '';
  const n = /\d+(?:\.\d+)?/.exec(ja);
  return `Heading ${dir} at ${kt(n ? Number(n[0]) : 0)}`;
}

/** 2 行目の出来事（ui/recon-texts の recon*Ja） */
export const RECON_LINE_EN = {
  seen: (nounJa: string, s: number): string => `${cap(classNounEn(nounJa))} sighted!${SEP}Track it on radar and report (${sec(s)})`,
  sent: (nounJa: string, n: number, fleetJa: string): string => `Report sent! Fleet with ${count(n, classNounEn(nounJa))}${fleetJa === '' ? '' : `${SEP}${fleetEn(fleetJa)}`}`,
  radio: (dirJa: string, relayJa: string): string => `Radio hit! Report at the yellow ring ${dirShortEn(dirJa)} (${relayEn(relayJa)})`,
  relayed: `Report relayed!${SEP}Now get home alive`,
  capHit: (nounJa: string, n: number): string => `Hit the ${classNounEn(nounJa)}! Torpedo ${n}${SEP}Still afloat`,
  boom: 'Magazine explodes! The battleship blew up',
} as const;

/** 常の文（ui/recon-texts の reconStandingJa）と呼びかけの頭（reconCallJa） */
export const RECON_STANDING_EN = {
  radioTag: `${SEP}No radio`,
  tracking: (radio: string): string => `Report: tracking${SEP}Keep it on radar${radio}`,
  pending: (relayJa: string): string => `Radio down${SEP}Relay at the ${relayEn(relayJa)} (yellow ring)`,
  sent: `Reported${SEP}Return home`,
  look: (nounJa: string, radio: string): string => `Report: confirm the ${classNounEn(nounJa)} by eye (radar can't tell types)${radio}`,
  callHead: `Reported${SEP}`,
} as const;

/** 4 行目の任務の行（ui/objective-specs の RECON_OBJECTIVE） */
export const OBJECTIVE_RECON_EN = {
  sent: `${OBJECTIVE_TAG_EN}Reported${SEP}${OBJECTIVE_DONE_EN}`,
  pending: `${OBJECTIVE_TAG_EN}Report: radio down${SEP}Relay at the yellow ring`,
  tracking: (a: number, b: number, radio: string): string => `${OBJECTIVE_TAG_EN}Report: tracked ${sec(a)}${SEP}${sec(b)} to go${radio}`,
  look: (nounJa: string, radio: string): string => `${OBJECTIVE_TAG_EN}Report: spot ${classNounEn(nounJa)}, track it${radio}`,
} as const;

/** 中継の端の印のラベルの頭（config/recon-hud-config の RELAY_MARKER_LABEL_JA） */
export const RELAY_MARKER_EN = 'Relay';

/** Result の 2 行（ui/recon-result） */
export const RECON_RESULT_EN = {
  seen: (nounJa: string, s: number): string => `${SEP}${cap(classNounEn(nounJa))} sighted at ${sec(s)}`,
  sent: (s: number, seen: string): string => `Report: sent by radio at ${sec(s)}${seen}`,
  relayed: (relayJa: string, s: number, seen: string): string => `Report: radio hit, relayed via ${relayEn(relayJa)} at ${sec(s)}${seen}`,
  pending: (seen: string): string => `No report (radio hit, never relayed)${seen}`,
  tracking: (s: number, seen: string): string => `No report (tracked ${sec(s)})${seen}`,
  none: (nounJa: string): string => `No report (${classNounEn(nounJa)} not seen)`,
  bb: (hits: number, boom: number, byHits: number, sunk: number): string =>
    `battleship hits ${hits}${boom > 0 ? ` (blew up ${boom}${byHits > 0 ? `, sunk ${byHits}` : ''})` : sunk > 0 ? ` (sunk ${sunk})` : ''}`,
  ca: (hits: number, sunk: boolean): string => `cruiser ${hits}${sunk ? ' (sunk)' : ''}`,
  dd: (hits: number, sunk: number): string => `destroyers ${hits}${sunk > 0 ? ` (sunk ${sunk})` : ''}`,
  head: (total: number, bb: string, ca: string, dd: string, gone: number): string => `Fleet ${total}: ${bb}${SEP}${ca}${SEP}${dd} → ${gone} into the strait`,
  kpiTail: `${SEP}not in Total`,
} as const;

/** tests だけが読む（表の鍵の一覧） */
export const RECON_EN_KEYS = { nouns: Object.keys(CLASS_NOUN_EN), relays: Object.keys(RELAY_EN) } as const;
