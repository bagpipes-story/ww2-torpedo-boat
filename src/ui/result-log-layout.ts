// Result の戦闘記録の置き方（v0.13.6。純粋）: 左に任務の経過（絵つきの行）、右にくわしい記録（距離帯の表と KPI の行）。字は 24 px から 16 px まで、両方の列が入る一番大きい字。
import { RESULT_UI as U } from '../config/result-layout-config';
import type { ResultBand, ResultRow } from './result-doc';
import type { Box } from './result-layout';
import { fitOrWrap, type Measure } from './result-wrap';

export interface LogRow { row: ResultRow; x: number; y: number; h: number; lh: number; px: number; lines: string[]; /** 上の線の y（無ければ −1） */ ruleY: number }
/** px は「今夜」の字と帯の名、careerPx は通算の文（どの段も同じ大きさ） */
export interface LogBand { band: ResultBand; y: number; h: number; px: number; careerPx: number }
/** barW は通算の棒の幅（どの段も同じ。今夜の点が一番多い段の右に収まる分） */
export interface ResultLog { sheet: Box; left: Box; right: Box; night: LogRow[]; bands: LogBand[]; barW: number; record: LogRow[]; px: number; bottom: number }

/** 任務の経過とくわしい記録の字の上限 */
export const LOG_PX_MAX = 24;
/** 行の高さ（小さい字は少し詰める） */
const lhOf = (px: number): number => px * (px <= 17 ? 1.24 : 1.3);

interface Item { row: ResultRow; lines: string[]; px: number; lh: number; /** 並べた行の左 1・右 2（0 = 1 行に 1 つ） */ side: 0 | 1 | 2 }

/** 1 つの行の字と折り返し。1 割まで小さくして行の数が減るなら小さく。折ると 2 行目が短く余る時と、詰まった夜（字が 20 px・艇の行は 22 px より小さい）は、縮めて 1 行に入るなら 1 行に
 * （0.84 倍まで＝隣の行と字の大きさをそろえる。詰まった夜の艇の行だけ 0.76 倍まで） */
function itemOf(row: ResultRow, px: number, tw: number, m: Measure): Item {
  const bold = row.kind === 'lead';
  const big = bold ? Math.max(px, Math.min(U.LOG_LEAD_PX, Math.floor((U.LOG_LEAD_PX * tw) / m(row.text, U.LOG_LEAD_PX, true)))) : px;
  const one = Math.floor((big * tw) / m(row.text, big, bold));
  const f = fitOrWrap(row.text, big, Math.max(16, Math.ceil(big * 0.9)), tw, m, bold);
  const boat = row.kind === 'boat';
  const packed = px < (boat ? 22 : 20);
  const tight = f.lines.length === 2 && one >= 16 && one >= big * (boat && packed ? 0.76 : 0.84) && (packed || m(f.lines[1]!, f.px, bold) < tw * 0.3);
  const fit = tight ? { px: one, lines: [row.text] } : f;
  return { row, lines: fit.lines, px: fit.px, lh: lhOf(fit.px), side: 0 };
}

/** 行を箱へ流す（短い静かな行「来ず」は 2 つ並べる）。余った高さは行の間へ（上限 max） */
function flow(rows: readonly ResultRow[], b: Box, px: number, m: Measure, max: number): { rows: LogRow[]; need: number; bottom: number } {
  const half = b.w / 2 - U.LOG_ICON_W - 8;
  const items: Item[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const n = rows[i + 1];
    if (n && r.quiet && n.quiet && m(r.text, px) <= half && m(n.text, px) <= half) {
      items.push({ row: r, lines: [r.text], px, lh: lhOf(px), side: 1 }, { row: n, lines: [n.text], px, lh: lhOf(px), side: 2 });
      i++;
      continue;
    }
    items.push(itemOf(r, px, b.w - U.LOG_ICON_W, m));
  }
  let sum = 0;
  let slots = 0;
  for (const it of items) {
    if (it.side === 1) continue;
    sum += it.lines.length * it.lh;
    slots++;
  }
  const gap = Math.max(0, Math.min(max, (b.h - sum) / Math.max(1, slots)));
  let y = b.y + gap / 2;
  const out: LogRow[] = [];
  for (const it of items) {
    const h = it.lines.length * it.lh;
    out.push({ row: it.row, x: it.side === 2 ? b.x + b.w / 2 : b.x, y, h, lh: it.lh, px: it.px, lines: it.lines, ruleY: it.side !== 2 && out.length > 0 ? y - gap / 2 : -1 });
    if (it.side !== 1) y += h + gap;
  }
  return { rows: out, need: sum + slots * (px <= 16 ? 2 : 5), bottom: y - gap / 2 };
}

/** 距離帯の段の中の x（帯の名の右）と、今夜の数から点までの余白・点の送り */
export const BAND_X = 146;
export const BAND_DOT = { gap: 14, min: 72, pitch: 17 } as const;
/** 段の高さ: 通算のある段（上に今夜・点・棒、下に通算の文の 2 行）と、今夜だけの段 */
const BAND_H = { career: 66, plain: 46 };
/** 段の中の字（21 px から 16 px。通算のある段は 2 行が入る大きさ） */
const bandPx = (h: number, career: boolean): number => Math.max(16, Math.min(21, Math.floor((h - 2) / (career ? 2.44 : 1.8))));
/** 段の高さの下限（文の字が大きい間は段も詰めない＝命中率を合わせる根拠の数を小さくしない。CLAUDE.md §9） */
const bandMinH = (px: number, career: boolean): number => (career ? (px <= 17 ? 38 : px <= 19 ? 50 : 60) : px <= 19 ? 26 : 40);

function place(W: number, night: readonly ResultRow[], bands: readonly ResultBand[], record: readonly ResultRow[], m: Measure): ResultLog {
  const sheet: Box = { x: U.M, y: U.SHEET_Y, w: W - 2 * U.M, h: U.SHEET_H };
  const cw = (sheet.w - 2 * U.SHEET_PAD - U.LOG_GAP) / 2;
  const top = sheet.y + U.LOG_TOP;
  const h = sheet.h - U.LOG_TOP - 14;
  const left: Box = { x: sheet.x + U.SHEET_PAD, y: top, w: cw, h };
  const right: Box = { x: left.x + cw + U.LOG_GAP, y: top, w: cw, h };
  const career = bands.some((b) => b.career !== '');
  const n = bands.length;
  const head = n ? 8 : 0;
  for (let px = LOG_PX_MAX; ; px--) {
    const l = flow(night, left, px, m, 22);
    let bh = n === 0 ? 0 : career ? BAND_H.career : BAND_H.plain;
    const rec = (k: number): ReturnType<typeof flow> => flow(record, { ...right, y: right.y + n * k + head, h: right.h - n * k - head }, px, m, 22);
    let r = rec(bh);
    while (n && bh > bandMinH(px, career) && n * bh + head + r.need > h) {
      bh -= 2;
      r = rec(bh);
    }
    if ((l.need <= h && n * bh + head + r.need <= h) || px <= 16) {
      const bp = bandPx(bh, career);
      const wide = Math.max(1, ...bands.map((b) => m(b.career, 20)));
      const careerPx = Math.max(16, Math.min(bp - 1, Math.floor((20 * (cw - BAND_X)) / wide)));
      const dots = Math.max(0, ...bands.map((b) => Math.max(m(b.tonight, bp, true) + BAND_DOT.gap, BAND_DOT.min) + (b.hits + b.duds + b.misses) * BAND_DOT.pitch));
      return {
        sheet, left, right, night: l.rows, record: r.rows, px, bottom: Math.max(l.bottom, r.bottom), barW: Math.min(220, cw - BAND_X - dots - 12),
        bands: bands.map((band, i) => ({ band, y: right.y + i * bh, h: bh, px: bp, careerPx })),
      };
    }
  }
}

/** 艇の行（HP・乗員・燃料・秒）は右の終わりか、左の艦の行の下（今の 1 行の後ろ半分）の、字が大きくなる方へ。同じなら右 */
export function resultLog(W: number, d: { night: readonly ResultRow[]; bands: readonly ResultBand[]; record: readonly ResultRow[]; boat: ResultRow }, m: Measure): ResultLog {
  const a = place(W, d.night, d.bands, [...d.record, d.boat], m);
  if (a.px >= 19) return a;
  const i = d.night.findIndex((r) => r.kind === 'status') + 1 || d.night.length;
  const b = place(W, [...d.night.slice(0, i), d.boat, ...d.night.slice(i)], d.bands, d.record, m);
  return b.px > a.px || (b.px === a.px && b.bottom < a.bottom) ? b : a;
}
