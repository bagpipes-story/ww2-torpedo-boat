// Result の戦闘記録の置き方（v0.13.6。純粋）: 左に任務の経過（絵つきの行）、右にくわしい記録（距離帯の表と KPI の行）。字は 21 px から 16 px まで、両方の列が入る一番大きい字。
import { RESULT_UI as U } from '../config/result-layout-config';
import type { ResultBand, ResultRow } from './result-doc';
import type { Box } from './result-layout';
import { fitOrWrap, type Measure } from './result-wrap';

export interface LogRow { row: ResultRow; x: number; y: number; h: number; lh: number; px: number; lines: string[]; /** 上の線の y（無ければ −1） */ ruleY: number }
/** px は「今夜」の字（通算の文は px − 1、16 より小さくしない） */
export interface LogBand { band: ResultBand; y: number; h: number; px: number }
export interface ResultLog { sheet: Box; left: Box; right: Box; night: LogRow[]; bands: LogBand[]; record: LogRow[]; px: number; bottom: number }

/** 行の高さ（小さい字は少し詰める） */
const lhOf = (px: number): number => px * (px <= 17 ? 1.24 : 1.3);
/** 行を箱へ流す（短い静かな行「来ず」は 2 つ並べる）。余った高さは行の間へ（上限 max） */
function flow(rows: readonly ResultRow[], b: Box, px: number, m: Measure, max: number): { rows: LogRow[]; need: number; bottom: number } {
  const tw = b.w - U.LOG_ICON_W;
  const half = b.w / 2 - U.LOG_ICON_W - 8;
  const items: { row: ResultRow; lines: string[]; px: number; lh: number; side: 0 | 1 | 2 }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const n = rows[i + 1];
    if (n && r.quiet && n.quiet && m(r.text, px) <= half && m(n.text, px) <= half) {
      for (const [q, side] of [[r, 1], [n, 2]] as const) items.push({ row: q, lines: [q.text], px, lh: lhOf(px), side });
      i++;
      continue;
    }
    const big = r.kind === 'lead' ? Math.max(px, Math.min(U.LOG_LEAD_PX, Math.floor((U.LOG_LEAD_PX * tw) / m(r.text, U.LOG_LEAD_PX, true)))) : px;
    const bold = r.kind === 'lead';
    // 1 割まで小さくして行の数が減るなら小さく。折ると最後の行が短く余る（幅の 3 割より短い＝「612 秒」だけ）なら、縮めて 1 行に（0.84 倍まで＝隣の行と字の大きさをそろえる。艇の行だけ 0.76 倍）
    let f = fitOrWrap(r.text, big, Math.max(16, Math.ceil(big * 0.9)), tw, m, bold);
    if (f.lines.length === 2) {
      const one = Math.floor((big * tw) / m(r.text, big, bold));
      if (one >= 16 && one >= big * (r.kind === 'boat' ? 0.76 : 0.84) && m(f.lines[1]!, f.px, bold) < tw * 0.3) f = { px: one, lines: [r.text] };
    }
    items.push({ row: r, lines: f.lines, px: f.px, lh: lhOf(f.px), side: 0 });
  }
  let sum = 0;
  let slots = 0;
  for (const it of items) if (it.side !== 1) { sum += it.lines.length * it.lh;
  slots++; }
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

/** 通算の棒の幅と、1 段の中の字（通算のある段は 2 行: 上に今夜・点・棒、下に通算の文）。段が低い夜は 16 px */
export const BAND_X = 134;
export const bandBarW = (w: number): number => Math.min(220, w - BAND_X - 262);
const bandPx = (h: number): number => (h >= 46 ? 18 : 16);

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
  for (let px = 21; ; px--) {
    const l = flow(night, left, px, m, 22);
    let bh = n === 0 ? 0 : career ? 58 : 40;
    const min = career ? (px <= 17 ? 38 : 46) : 26;
    const rec = (k: number): ReturnType<typeof flow> => flow(record, { ...right, y: right.y + n * k + head, h: right.h - n * k - head }, px, m, 22);
    let r = rec(bh);
    while (n && bh > min && n * bh + head + r.need > h) { bh -= 2;
    r = rec(bh); }
    if ((l.need <= h && n * bh + head + r.need <= h) || px <= 16) {
      return { sheet, left, right, night: l.rows, bands: bands.map((band, i) => ({ band, y: right.y + i * bh, h: bh, px: bandPx(bh) })), record: r.rows, px, bottom: Math.max(l.bottom, r.bottom) };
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
