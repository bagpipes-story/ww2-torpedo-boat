// 止まった艦の任務（us_06「オルモック湾の決着」）の英語（v0.11.0 S5）: ui/anchor-texts の 2 行目の出来事と夜明けの帯の退く行・Result の 1 行。
// 日本語は ui/anchor-texts・ui/anchor-result のまま（使う所で isEn() ? 英語 : 日本語）。艦の名・気づいた理由は日本語の値ごとの表（無ければ一般の語）。
// 値の import は src/i18n の中だけ（R8）。数は日本語と同じ順（tests/i18n-us-s5）。
import { NBSP, SEP, count } from './format';
import { dirEn } from './briefing';
import { forceEn } from './hud';

const m = (n: number): string => `${n}${NBSP}m`;
const sec = (n: number): string => `${n}${NBSP}s`;

/** 2 行目の出来事（ui/anchor-texts） */
export const ANCHOR_LINE_EN = {
  underway: 'The anchored ship is under way!',
  hint: `Close in from the dark water S of the ships (shore shadow)${SEP}Harder to see`,
  backdrop: (d: number): string => `In the shore shadow${SEP}Spotted at ${m(d)}`,
} as const;

/** 夜明けの帯の退く行（ui/anchor-texts の anchorWithdrawJa。torps は魚雷が残っている） */
export const ANCHOR_WITHDRAW_EN = {
  ships: (forceJa: string, dirJa: string, torps: boolean): string => `${forceEn(forceJa)} withdrawing ${dirEn(dirJa)}${SEP}The transport stays at anchor${SEP}${torps ? 'Chase or go home?' : 'Return home'}`,
  transport: (torps: boolean): string => `The transport stays at anchor${SEP}${torps ? 'Attack or go home?' : 'Return home'}`,
} as const;

/** 艦の名（systems/anchor-result-part の anchorShipNameJa の値ごと） */
const SHIP_NAME_EN: Readonly<Record<string, string>> = { 卯月: 'Uzuki', 駆逐艦: 'Destroyer' };
export const anchorShipNameEn = (ja: string): string => SHIP_NAME_EN[ja] ?? 'Destroyer';
/** 気づいた理由（core/anchored-ship の ANCHOR_REASON_* の番号ごと＝ui/anchor-result の ANCHOR_REASON_JA と同じ番号。tests/i18n-us-s5 が鍵をそろえる） */
export const ANCHOR_REASON_EN: Readonly<Record<number, string>> = { 1: 'spotted', 2: 'wake', 3: 'hit', 4: 'alarm', 5: 'dawn' };
export const anchorReasonEn = (reason: number): string => ANCHOR_REASON_EN[reason] ?? '—';

/** Result の 1 行（ui/anchor-result の anchorResultLineJa） */
export const ANCHOR_RESULT_EN = {
  moved: (s: number, reason: number): string => `${SEP}Under way at ${sec(s)} (${anchorReasonEn(reason)})`,
  held: (n: number, hits: number): string => `${SEP}${count(n, 'torpedo', 'torpedoes')} at anchored ships (hits ${hits}, not in Total)`,
  line: (nameJa: string, sunk: boolean, movedOrBefore: string, held: string, backdropS: number): string =>
    `${anchorShipNameEn(nameJa)}: ${sunk ? 'sunk' : 'afloat'}${movedOrBefore}${held}${SEP}Shore shadow ${sec(backdropS)}`,
  beforeMoving: ' (before it moved)',
} as const;
/** tests だけが読む（表の鍵の一覧） */
export const ANCHOR_EN_KEYS = { names: Object.keys(SHIP_NAME_EN) } as const;
