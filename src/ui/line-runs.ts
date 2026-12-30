// 上の 2 行（［任務］の行と知らせ）の字の組み方（v0.13.20。純粋。tests/line-runs）: 文は 1 字も変えず、区切りで切って、札・語・数・危ない切れ端の大きさと色を分ける。描くのは ui/rich-text（1 行に 1 枚の絵）。
// - ［任務］の行（ユーザーの決め: 字の色は任務の橙のまま・囲いと塗りは無し）: 札 16 px を薄く・語は少し控えめ・数は太く、同じ色相で一段明るく。
// - 知らせ: 危ない切れ端（沿岸砲！・浅瀬 …）を先頭に琥珀で、ほかは柔らかい白。悪い知らせは「！」の切れ端（無ければ頭の 1 つ）が琥珀。
// - 「 ・ 」は、間 14 px ずつの細い縦の線に。「！」の後は間だけ。
import { TXT_AMBER, TXT_BLUE, TXT_GOLD, TXT_IVORY, TXT_SOFT } from '../config/hud-ink-config';
import { LINE_EVENT, TONE_BAD, TONE_GOOD, TONE_HOME, TONE_SLOW } from './line-level';
import { actRank, isAlarm, linePieces } from './line-split';

/** 字の 1 続き。gap は前との間 px（0 は同じ切れ端の続き）・rule はその間の真ん中に細い線 */
export interface RichRun { readonly text: string; readonly px: number; readonly bold: boolean; readonly color: string; readonly a: number; readonly gap: number; readonly rule: boolean }
/** 字の幅（論理 px）を測る */
export type Measure = (text: string, px: number, bold: boolean) => number;
interface PlacedRun { readonly run: RichRun; readonly x: number; readonly px: number; readonly gap: number }
export interface RichLayout {
  readonly rows: readonly { readonly runs: readonly PlacedRun[]; readonly w: number }[];
  readonly w: number;
  /** 一番多い字の大きさ（縮めた後。道具が読む） */
  readonly px: number;
}

/** 間（線のある所は線の左右に 1 つずつ・「！」の後）と、線の高さ */
export const RICH_GAP = { rule: 14, bang: 11, ruleH: 14 } as const;
const MIN_PX = 16;
/** 文を切る形（読むだけ。日本語と英語の両方）: 頭の札・区切り・数と注の括弧・注・「！」で終わる切れ端 */
const TAG = /^(?:［[^］]+］|\[[^\]]+\]\s?)/;
const SPLIT = / [・·] /;
const NUMS = /([（(][^（()）]*[）)]|\d[\d,.]*(?:\/\d+)?%?)/;
const NOTE = /^[（(]/;
const BANG = /[！!]$/;

/** 切れ端の頭の 1 続きの、前との間 */
const lead = (n: number, prev: string): { gap: number; rule: boolean } => (n === 0 ? { gap: 0, rule: false } : BANG.test(prev) ? { gap: RICH_GAP.bang, rule: false } : { gap: RICH_GAP.rule * 2 + 1, rule: true });

/** ［任務］の行: base は行の色・bright は数の色（同じ色相で一段明るい） */
export function taskRuns(text: string, px: number, tagPx: number, base: string, bright: string): RichRun[] {
  const out: RichRun[] = [];
  const tag = TAG.exec(text)?.[0] ?? '';
  if (tag !== '') out.push({ text: tag.trim(), px: tagPx, bold: false, color: base, a: 0.6, gap: 0, rule: false });
  let prev = '';
  text.slice(tag.length).split(SPLIT).forEach((piece, n) => {
    const at = n === 0 ? { gap: tag === '' ? 0 : tag.startsWith('[') ? 12 : 6, rule: false } /* 半角の括弧は字の余白が無い */ : lead(n, prev);
    prev = piece;
    // 数と注（括弧の中は語のまま控えめに）
    piece.split(NUMS).filter((s) => s !== '').forEach((s, k) => {
      const num = /^\d/.test(s);
      out.push({ text: s, px, bold: num, color: num ? bright : base, a: num ? 1 : NOTE.test(s) ? 0.66 : 0.8, gap: k === 0 ? at.gap : 0, rule: k === 0 && at.rule });
    });
  });
  return out;
}

/** 知らせの行 */
export function infoRuns(text: string, px: number, kind: number, tone: number): RichRun[] {
  const p = linePieces(text);
  const pieces = [...p.filter(isAlarm), ...p.filter((s) => !isAlarm(s))];
  const one = tone === TONE_HOME ? TXT_BLUE : tone === TONE_GOOD ? TXT_GOLD : null;
  const head = tone === TONE_BAD && !pieces.some((s) => isAlarm(s) || BANG.test(s)) ? 0 : -1;
  return pieces.map((s, n) => {
    const hot = isAlarm(s) || n === head || (tone === TONE_BAD && BANG.test(s)) || (tone === TONE_SLOW && actRank(s) < 9);
    return { text: s, px, bold: false, color: one ?? (hot ? TXT_AMBER : kind === LINE_EVENT ? TXT_IVORY : TXT_SOFT), a: 1, ...lead(n, pieces[n - 1] ?? '') };
  });
}
/** 出している文（区切りは元の「 ・ 」。道具と試験が読む） */
export const runsText = (runs: readonly RichRun[], sep: string): string => runs.reduce((s, r, n) => s + (n > 0 && r.gap > 0 ? (r.rule ? sep : ' ') : '') + r.text, '');

/** 幅 room に置く: 入るなら 1 段（tight まで縮めてよい）、入らなければ切れ目で幅の近い 2 段（twoRows の時だけ）、それでも広ければ縮める（16 px まで） */
export function layoutRuns(runs: readonly RichRun[], room: number, measure: Measure, twoRows = false, tight = 0.84): RichLayout {
  const span = (from: number, to: number, k: number): { runs: PlacedRun[]; w: number } => {
    const out: PlacedRun[] = [];
    let x = 0;
    for (let i = from; i < to; i++) {
      const r = runs[i]!;
      const gap = i === from ? 0 : r.gap * k;
      const px = Math.max(Math.min(r.px, MIN_PX), r.px * k);
      x += gap;
      out.push({ run: r, x, px, gap });
      x += measure(r.text, px, r.bold);
    }
    return { runs: out, w: x };
  };
  let cuts = [0, runs.length];
  const whole = span(0, runs.length, 1).w;
  if (twoRows && whole * tight > room) {
    let best = whole;
    for (let i = 1; i < runs.length; i++) {
      if (runs[i]!.gap === 0) continue;
      const w = Math.max(span(0, i, 1).w, span(i, runs.length, 1).w);
      if (w >= best) continue;
      best = w;
      cuts = [0, i, runs.length];
    }
  }
  const rowsAt = (k: number): { runs: PlacedRun[]; w: number }[] => cuts.slice(1).map((to, n) => span(cuts[n]!, to, k));
  let k = 1;
  let rows = rowsAt(1);
  // 小さい札は 16 px より縮まないので、余った分をもう一度だけ数え直す
  for (let n = 0; n < 3; n++) {
    const w = Math.max(...rows.map((r) => r.w));
    if (w <= room) break;
    k *= room / w;
    rows = rowsAt(k);
  }
  const big = runs.reduce((m, r) => (r.px > m.px ? r : m), runs[0] ?? { px: MIN_PX });
  return { rows, w: rows.reduce((m, r) => Math.max(m, r.w), 0), px: Math.max(Math.min(big.px, MIN_PX), big.px * k) };
}
