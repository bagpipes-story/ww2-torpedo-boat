// 出撃準備の字の折り返し（v0.13.5。純粋な関数）: 行の数を一番少なく、次に文節の切れ目と行の長さの釣り合いで折る。数字・片仮名の語・英語の語・NBSP の組は割らず、行頭と行末の禁則を守る。
// 幅は見積もり（半角 0.602 em・全角 1 em。title-layout の titleEm）＝ DOM を読まない。Phaser の wordWrap は使わず '\n' でつなぐ。
import { BRF_MIN_PX, type FitStep } from '../config/briefing-layout-config';
import { titleEm } from './title-layout';

/** 行の頭に置かない字・行の末に置かない字（数・片仮名の語は種類で見る） */
const NO_HEAD = /[\u3001\u3002\uff0c\uff0e\u30fb\uff09\u300d\u300f\u3011\uff01\uff1f\u30fc\u2026\uff0f)!?,.;:\u3041\u3043\u3045\u3047\u3049\u3063\u3083\u3085\u3087\u30a1\u30a3\u30a5\u30a7\u30a9\u30c3\u30e3\u30e5\u30e7]/;
const NO_TAIL = /[\uff08\u300c\u300e\u3010([\uff3b]/;
const OPENERS = /[\uff08\u300c\uff3b\u2192]/;
const CLOSERS = /[\uff09\u300d\uff3d]/;
const FULL_STOP = /\u3002/;
const COMMA = /\u3001/;
/** 折れない塊: 半角の続き（NBSP・×・−・° も）か、ほかの 1 字 */
const UNIT = /[!-~\u00a0\u00d7\u2212\u00b0]+|[\s\S]/gu;
/** 語の途中で折ったとみなす悪さ（これ以上なら、字を 1〜2 px 小さくして折り直してみる。fitLines の polish） */
const BAD_BREAK = 12;
/** 折り直しのために縮めても、この px より小さくはしない（読みやすさが先） */
const POLISH_FLOOR = 18;
/** 最後の行が短い時の罰と、行の余りの罰 */
const SHORT_LAST = 0.72;
const SHORT_LAST_COST = 14;
const SLACK_COST = 34;

/** 促音（「戦っ」「揚っ」の後ろでは折らない）と、行の頭に来ると読みにくい助詞（も は が を に で と の へ や） */
const SMALL_TSU = /[\u3063\u30c3]/;
const PARTICLE = /[\u3082\u306f\u304c\u3092\u306b\u3067\u3068\u306e\u3078\u3084]/;

type CharKind = 'hira' | 'kata' | 'kanji' | 'num' | 'latin' | 'mark';
function kindOf(c: string): CharKind {
  if (/[\u3041-\u3096]/.test(c)) return 'hira';
  if (/[\u30a1-\u30fa\u30fc]/.test(c)) return 'kata';
  if (/[\u4e00-\u9fff\u3005]/.test(c)) return 'kanji';
  if (/[0-9]/.test(c)) return 'num';
  return c.charCodeAt(0) < 0x2000 ? 'latin' : 'mark';
}

/** a と b の間で折る悪さ: 文節の終わり（助詞と名詞の間）は 0、語の中は高い、禁則は無限 */
function cutCost(a: string, b: string): number {
  if (NO_HEAD.test(b) || NO_TAIL.test(a)) return Infinity;
  if (FULL_STOP.test(a)) return -4;
  if (COMMA.test(a)) return -3;
  if (OPENERS.test(b)) return -2;
  if (CLOSERS.test(a)) return 2;
  const x = kindOf(a);
  const y = kindOf(b);
  if (SMALL_TSU.test(a)) return 40; // 「戦っ／た」
  if (x === 'hira') return y !== 'hira' ? 0 : PARTICLE.test(b) ? 18 : 14; // 「あと／も」は「…に／よる」より悪い
  if (y === 'hira') return 22; // 送り仮名・助詞が行の頭に来る
  if (x === 'kata' && y === 'kata') return 40;
  if (x === 'num') return 16;
  if (x === 'kanji' && y === 'kanji') return 26;
  return 5;
}

/** 塊 j − 1 の後ろで折る悪さ（最後は 0・英語は語の間だけ） */
function breakCost(units: readonly string[], j: number): number {
  const a = units[j - 1]!;
  const b = units[j];
  if (b === undefined) return 0;
  if (a === ' ') return /[.;)]$/.test(units[j - 2] ?? '') ? -2 : 0;
  if (b === ' ') return Infinity;
  return cutCost(a[a.length - 1]!, b[0]!);
}

/** maxW px に折る。indent は 1 行目の頭の空き px、phrase は文の切れ目を引く強さ（1 = 目的・0.2 = 史実＝行を詰める） */
export function wrapLines(text: string, px: number, maxW: number, indent = 0, phrase = 1): string[] {
  const max = maxW / px;
  const ind = indent / px;
  const units = Array.from(text.matchAll(UNIT), (m) => m[0]);
  const widths = units.map(titleEm);
  const n = units.length;
  const best: number[] = [0];
  const count: number[] = [0];
  const from: number[] = [0];
  for (let j = 1; j <= n; j++) {
    best[j] = Infinity;
    count[j] = Infinity;
    from[j] = 0;
    const c = breakCost(units, j);
    if (c === Infinity) continue;
    const last = j === n;
    const trail = units[j - 1] === ' ' ? widths[j - 1]! : 0;
    const brk = c < 0 ? c * phrase : c;
    let len = 0;
    for (let i = j - 1; i >= 0; i--) {
      len += widths[i]!;
      const room = i === 0 ? max - ind : max;
      if (len - trail > room && i < j - 1) break;
      if (count[i] === Infinity) continue;
      const slack = (room - (len - trail)) / max;
      const cost = best[i]! + brk + (last ? (slack > SHORT_LAST && i > 0 ? SHORT_LAST_COST : 0) : SLACK_COST * slack * slack);
      const k = count[i]! + 1;
      if (k < count[j]! || (k === count[j]! && cost < best[j]!)) {
        best[j] = cost;
        count[j] = k;
        from[j] = i;
      }
    }
  }
  const out: string[] = [];
  for (let j = n; j > 0; j = from[j]!) out.unshift(units.slice(from[j]!, j).join('').trim());
  return out;
}

export interface Fit {
  px: number;
  lines: string[];
  lh: number;
  h: number;
}
export const NO_FIT: Fit = { px: 0, lines: [], lh: 0, h: 0 };

/** 語の途中で折った行の数 */
function badBreaks(lines: readonly string[]): number {
  let n = 0;
  for (let i = 1; i < lines.length; i++) if (/[^!-~]$/.test(lines[i - 1]!) && cutCost(lines[i - 1]!.slice(-1), lines[i]![0]!) >= BAD_BREAK) n++;
  return n;
}

/** 行の数が収まる初めの段で折る（最後の段は必ず使う）。indentEm は 1 行目の頭の空き（em）。polish = 語の途中で折れた時に、行の数を増やさず減らせるなら縮めてよい px（目的と史実） */
export function fitLines(text: string, w: number, steps: readonly FitStep[], indentEm = 0, phrase = 1, polish = 0): Fit {
  if (text === '') return NO_FIT;
  let r: Fit = NO_FIT;
  for (const [px, lh, max] of steps) {
    const lines = wrapLines(text, px, w, indentEm * px, phrase);
    r = { px, lines, lh, h: lines.length * lh };
    if (lines.length <= max) break;
  }
  let bad = badBreaks(r.lines);
  const px0 = r.px;
  for (let k = 1; k <= polish && bad > 0; k++) {
    const px = px0 - k;
    if (px < (px0 >= POLISH_FLOOR ? POLISH_FLOOR : BRF_MIN_PX)) break;
    const lines = wrapLines(text, px, w, indentEm * px, phrase);
    const n = badBreaks(lines);
    if (lines.length > r.lines.length || n >= bad) continue;
    bad = n;
    r = { ...r, px, lines };
  }
  return r;
}

/** 1 行に並べた短い項目の 1 行ぶん。i = 項目の番号（負は印なし）、cont = 前の行の続き */
export interface BriefChip {
  x: number;
  y: number;
  i: number;
  cont: boolean;
  text: string;
}

/** 短い項目（印＋字）を並べ、項目の間で折る。長い項目は中で折る。戻りの y は y0 から、h は全体の高さ */
export function flowChips(items: readonly { t: string; i: number }[], o: { px: number; lh: number; x0: number; w: number; y0: number; icon: number; gapX: number; gapY: number; indent?: number }): { chips: BriefChip[]; h: number } {
  const chips: BriefChip[] = [];
  let x = o.x0 + (o.indent ?? 0);
  let y = o.y0;
  for (const it of items) {
    const icon = it.i >= 0 ? o.icon : 0;
    const w = icon + titleEm(it.t) * o.px;
    if (x > o.x0 && x + w > o.x0 + o.w) {
      x = o.x0;
      y += o.lh + o.gapY;
    }
    const lines = wrapLines(it.t, o.px, o.w - icon);
    for (let k = 0; k < lines.length; k++) {
      if (k > 0) y += o.lh;
      chips.push({ x: x + icon, y, i: it.i, cont: k > 0, text: lines[k]! });
    }
    x += (lines.length > 1 ? o.w : w) + o.gapX;
  }
  return { chips, h: y - o.y0 + o.lh };
}
