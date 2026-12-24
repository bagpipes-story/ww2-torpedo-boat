// ストアの説明の列の置き方（v0.13.7。純粋・Phaser なし＝tests が node で読む）: 効きの数の升の字と並び（一緒に縮む）・本文の字の段（入る一番大きい物）・一言の 2 行の切り方・「A → B」の題の縮め。
// 本文の折り方は wrapPara。幅は等幅の見積もり。確保は呼ぶ時だけ（品を選んだ時）。
import { STAGE_BODY_PX, STAGE_INFO, STAGE_STAT as S, stageBodyLh } from '../config/store-stage-config';
import { wrapLines } from './briefing-wrap';
import { wrapText, type Measure } from './result-wrap';
import type { StoreStat } from './store-gains';
import { estimateTextPx, formatFactor, formatPoints } from './store-texts';

/** 折り返しの助けに文へ入れてある「、 」「。 」の空白（日本語の句読点の後ろ）を外す（ここでは句読点の所で折るので要らない） */
const AFTER_MARK = /([\u3001\u3002]) /g;
/** 離すと読みにくい空白を折れない空白（NBSP。幅は同じ）に替える: 「3.2 秒 → 2.0 秒」の矢印の両側・英数の後ろの助詞（「18 kt も」）・「S ボート」（後ろ見の正規表現は使わない＝古い iOS の Safari で動かない） */
const ARROW = / \u2192 /g;
const PARTICLE = / (?=[\u3041-\u3096])/g;
const LETTER = /\b([A-Z]) (?=[\u30a1-\u30f6])/g;
export function storeBodyText(text: string): string {
  return text.replace(AFTER_MARK, '$1').replace(ARROW, '\u00a0\u2192\u00a0').replace(PARTICLE, '\u00a0').replace(LETTER, '$1\u00a0');
}

/** 任務の id の並び: 「us_01」「us_02・us_04」「us_01〜us_06」、英語は「us_02, us_04」「us_01 to us_06」 */
const ID = '(?:us|jp)_\\d\\d';
const IDS = `${ID}(?:(?:\u30fb|\u301c|, | to )${ID})*`;
const IDS_IN_PAREN = new RegExp(` ?[(\uff08]${IDS}[)\uff09]`, 'g');
const IDS_BARE = new RegExp(IDS, 'g');
const RANGE = /\u301c| to /;
/**
 * 説明の文（data の字）の任務の id を、画面に出ている番号に直す: 効く任務は絵の升が出すので、括弧の中が id だけなら消し、文の中の id は word(番号, 文の頭か)（「任務 1」「Mission 1」）に。
 * id の数字をそのまま出すと任務の選択画面の番号と食い違う（us_05 は 6 番目の任務）。no は id → 番号（表に無い id は字のまま）
 */
export function storeMissionText(text: string, no: ReadonlyMap<string, number>, word: (nos: readonly number[], head: boolean) => string): string {
  return text.replace(IDS_IN_PAREN, '').replace(IDS_BARE, (list: string, at: number, all: string) => {
    const ends = list.match(new RegExp(ID, 'g'))!;
    const ids = !RANGE.test(list) ? ends : [...no.keys()].filter((id) => id >= ends[0]! && id <= ends[1]!);
    const nos = ids.map((id) => no.get(id));
    if (nos.some((n) => n === undefined)) return list;
    return word((nos as number[]).sort((a, b) => a - b), at === 0 || /[.!?)] $/.test(all.slice(0, at)));
  });
}

/** 升の数の字（12,344・×1.25・2.0。字で渡した値はそのまま） */
export function statText(v: number | string, s: Pick<StoreStat, 'prefix' | 'digits'>): string {
  if (typeof v === 'string') return v;
  return `${s.prefix ?? ''}${s.digits !== undefined ? v.toFixed(s.digits) : v >= 1000 ? formatPoints(v) : formatFactor(v)}`;
}

/** 升 1 つの字の幅（倍率 1） */
export interface StatWidths {
  readonly label: number;
  /** 前の値と矢印（前が無ければ 0） */
  readonly from: number;
  readonly arrow: number;
  readonly to: number;
  readonly unit: number;
}
export interface StatCell {
  readonly x: number;
  readonly w: number;
  /** 前の値の右の矢印・後の値・単位の左端 */
  readonly arrowX: number;
  readonly toX: number;
  readonly unitX: number;
}
/** 単位と矢印の倍率: 値と一緒に縮むが 16 px より小さくしない */
const smallK = (k: number, px: number): number => Math.max(k, 16 / px);
/** 升を x から並べる: 幅 w に収まらなければ間を詰め、値と単位を一緒に縮める（0.68 倍まで。名は縮めない）。k は値・ku は単位・ka は矢印の倍率 */
export function layoutStats(cells: readonly StatWidths[], x: number, w: number): { k: number; ku: number; ka: number; cells: StatCell[]; right: number } {
  const place = (c: StatWidths, x0: number, k: number): StatCell => {
    const arrowX = x0 + (c.from > 0 ? c.from * k + S.pad : 0);
    const toX = c.from > 0 ? arrowX + c.arrow * smallK(k, S.arrowPx) + S.pad : x0;
    const unitX = toX + c.to * k + S.unitGap;
    const end = c.unit > 0 ? unitX + c.unit * smallK(k, S.unitPx) : toX + c.to * k;
    return { x: x0, w: Math.max(end - x0, c.label + S.unitGap, S.minW), arrowX, toX, unitX };
  };
  let gap: number = S.gap;
  const width = (k: number): number => cells.reduce((a, c) => a + place(c, 0, k).w, 0) + gap * Math.max(0, cells.length - 1);
  if (width(1) > w) gap = S.gapMin;
  let k = 1;
  while (k > S.minK && width(k) > w) k = Math.max(S.minK, Math.round((k - 0.02) * 100) / 100);
  let at = x;
  const out = cells.map((c) => {
    const p = place(c, at, k);
    at += p.w + gap;
    return p;
  });
  return { k, ku: smallK(k, S.unitPx), ka: smallK(k, S.arrowPx), cells: out, right: out.length > 0 ? at - gap : x };
}
/** 下の帯の 3 つの長さ（幅 w）: 変わらない分・増えた分・消えた分（斜線）。前の値が無いか字の時は null */
export function statGauge(s: StoreStat, w: number): { keep: number; gain: number; gone: number } | null {
  if (s.from === null || typeof s.to === 'string') return null;
  const m = Math.max(s.from, s.to);
  if (m <= 0) return null;
  const keep = (w * Math.min(s.from, s.to)) / m;
  return s.to >= s.from ? { keep, gain: w - keep, gone: 0 } : { keep, gain: 0, gone: w - keep };
}

const measure: Measure = (s, px) => estimateTextPx(s, px);
const LATIN = /^[\x20-\x7e\u00a0\u00b7\u00d7\u2192]*$/;
const PHRASE = 0.2;
const EVEN = 12;
/**
 * 英語の、行をまたぐと別の意味に読める組（「2 Type / 93 torpedoes」は 93 本に読める）を折れない空白で 1 つの塊に。折る所の 1 か所だけ＝説明の文を足しても効く（後ろ見の正規表現は使わない）。
 * 順に 名と番号（Elco 77・Mk 8・Type 93・cruiser Lv2・damage 95）・段と値（Lv1 450）・数と続く語（2 Type 93 torpedoes・225 rds/min。前置詞などは離れてよい）・並びと等号（1, 2・1 hit = 8）・(stock: 2)・艦と機と艇の名
 */
const EN_LOOSE = 'and|as|at|but|for|from|in|instead|is|of|on|once|only|or|per|still|than|the|to|vs|when|with';
const EN_GLUE: readonly RegExp[] = [
  /\b([A-Z][a-z]+|missions?|cruiser|tender|damage|spread) (?=(?:Lv)?\d)/g,
  /\b(Lv\d+:?) /g,
  new RegExp(`(\\d%?) (?!(?:${EN_LOOSE})\\b)(?=[A-Za-z])`, 'g'),
  /(\d,|=) (?=\d)/g,
  /(\w) (?==)/g,
  /(:) (?=\d+\))/g,
  /\b(North|Black|PT|VIP) (?=Carolina|Cat|boat)/g,
];
/** 折る間だけの矢印の代わり（どちらも 1 em。矢印の前後では折れてしまう。英語の文に \u2212 は無い＝LATIN） */
const ARROW_STAND = '\u2212';
export function glueEn(text: string): string {
  return EN_GLUE.reduce((s, re) => s.replace(re, '$1\u00a0'), text);
}
/** 1 段落を折る: 英語は語の間で行の長さを揃え（出撃準備の史実メモと同じ折り方）、日本語は結果の画面と同じ折り方（文の切れ目と文節）で、文の途中の短い行を避ける */
export function wrapPara(text: string, px: number, w: number): string[] {
  if (!LATIN.test(text)) return wrapText(text, px, w, measure, false, EVEN);
  return wrapLines(glueEn(text).replace(/\u2192/g, ARROW_STAND), px, w, 0, PHRASE).map((l) => l.replace(/\u2212/g, '\u2192'));
}
/** 本文: 高さ h に入る一番大きい字の段で折る（入らなければ一番小さい段） */
export function fitBody(text: string, w: number, h: number): { px: number; lh: number; lines: string[]; h: number } {
  const paras = storeBodyText(text).split('\n');
  let px = STAGE_BODY_PX[0]!;
  let lines: string[] = [];
  for (px of STAGE_BODY_PX) {
    lines = paras.flatMap((p) => wrapPara(p, px, w));
    if (lines.length * stageBodyLh(px) <= h) break;
  }
  return { px, lh: stageBodyLh(px), lines, h: lines.length * stageBodyLh(px) };
}

/** 題（1 つか「前 → 後」）の倍率と置き場: 幅 w に収まるまで一緒に縮む */
export function layoutName(widths: readonly number[], arrow: number, x: number, w: number): { k: number; xs: number[]; arrowX: number } {
  const gap = STAGE_INFO.arrowGap;
  const all = widths.length > 1 ? widths[0]! + arrow + 2 * gap + widths[1]! : (widths[0] ?? 0);
  const k = Math.max(STAGE_INFO.nameMin / STAGE_INFO.namePx, Math.min(1, w / Math.max(1, all)));
  const arrowX = x + (widths[0]! + gap) * k;
  return { k, xs: [x, arrowX + (arrow + gap) * k], arrowX };
}

/**
 * 一言を 2 行に: 括弧の前で切る（1 行目と 2 行目がどちらも入る時。maxPx は 2 行の幅か、行ごとの幅の組）。入らない英語と、括弧がとても短い英語（「(historical too)」だけの行）は長さの揃う空白で切る。
 * 1 行に入る文でも切る（置き場がどれも 2 行）
 */
const PAREN = / ?(?=[(\uff08])/;
const SHORT_TAIL = 0.45;
export function storeNoteLines(text: string, maxPx: number | readonly [number, number], px: number): string[] {
  const max = typeof maxPx === 'number' ? [maxPx, maxPx] : maxPx;
  const at = PAREN.exec(text);
  if (at && at.index > 0) {
    const two = [text.slice(0, at.index), text.slice(at.index + at[0].length)];
    const orphan = two[1]!.startsWith('(') && two[1]!.length < SHORT_TAIL * two[0]!.length;
    if (!orphan && two.every((s, i) => estimateTextPx(s, px) <= max[i]!)) return two;
  }
  let best = -1;
  let bestW = Infinity;
  for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
    const w = Math.max(i, text.length - i - 1);
    if (w < bestW) {
      bestW = w;
      best = i;
    }
  }
  return best > 0 ? [text.slice(0, best), text.slice(best + 1)] : [text];
}
/** 保存できなかった一言の 2 行（1 つ目の文の後ろで切る） */
export function storeNoticeLines(text: string): string[] {
  const at = /[.\u3002] ?/.exec(text);
  const end = at ? at.index + at[0].length : text.length;
  return end < text.length ? [text.slice(0, end).trimEnd(), text.slice(end)] : [text];
}
