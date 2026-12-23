// 出撃準備の計器の置き方（v0.13.5）: 画面の下から 史実（見出しは行の頭）→ 一言の行 → 数字（見える・見つかる距離の棒／時計／燃料／魚雷）→ 琥珀の線。Phaser・DOM なし。
// 字の組（ConsoleStyle）は 3 つ: 場所の余る任務は 18〜20 px、詰まる任務は 16〜18 px（どれを使うかは ui/briefing-layout が左の列と合わせて決める）。
import {
  BRF_BAR_STACK, BRF_BAR_TRACK_MIN, BRF_BOTTOM, BRF_CONSOLE_GAP, BRF_FIG_GAP_NARROW, BRF_FIG_GAP_WIDE, BRF_FIG_NUM_PX, BRF_FIG_UNIT_PX, BRF_FIG_WIDE_W, BRF_GAUGE_MAX_W, BRF_GAUGE_MIN_W, BRF_GAUGE_SPAN_W, BRF_LABEL_PX, BRF_TORP_STEP_X,
  BRF_TORP_W, BRF_X, type ConsoleStyle,
} from '../config/briefing-layout-config';
import type { BriefLayoutInput } from './briefing-layout';
import { bareGroup, type BriefBar, type BriefFigure } from './briefing-typeset';
import { fitLines, flowChips, wrapLines, type BriefChip, type Fit } from './briefing-wrap';
import { titleEm, type TitleRect } from './title-layout';

/** 距離の棒の置き方（どれも枠の左上から） */
export interface BarsLayout {
  /** 棒ごとの行の上端と、名の x */
  ys: number[];
  labelX: number[];
  /** 組の名（「見つかる」）の行の上端 */
  groupY: number;
  /** 溝の左端と長さ */
  x: number;
  w: number;
  /** 組の名を 2 本の上の行に置いたか */
  stacked: boolean;
}

export interface ConsoleLayout {
  style: ConsoleStyle;
  /** 計器の幅（右の柱の手前まで） */
  C: number;
  hairY: number;
  figY: number;
  figH: number;
  /** 数字の間 */
  gap: number;
  gauge: TitleRect;
  bars: BarsLayout;
  clock: TitleRect;
  /** 時計の一言の幅（ふだんは枠の幅。clockSpans なら燃料の下まで） */
  clockNoteW: number;
  clockSpans: boolean;
  fuel: TitleRect;
  weapon: TitleRect;
  notePx: number;
  /** 一言の行の印の幅 */
  noteIcon: number;
  notes: BriefChip[];
  historyY: number;
  history: Fit;
  historyIndent: number;
}

/** 魚雷の印の 1 行の数（2 本までは 1 行・4 本は 2 × 2・6 本は 3 × 2） */
export function torpedoesPerRow(n: number): number {
  return n <= 2 ? Math.max(1, n) : Math.min(3, Math.ceil(n / 2));
}

/** 条件の見出し（時計の頭に置く）の幅 */
function headW(label: string): number {
  return titleEm(label) * BRF_LABEL_PX + 10;
}

const captionOf = (f: BriefFigure | null): string => (f ? bareGroup(f.note) : '');

/** 距離の棒: 名の列 → 溝 → 数字。溝が短い夜は、組の名を 2 本の上の行へ */
function barsLayout(bars: readonly BriefBar[], w: number, st: ConsoleStyle): BarsLayout {
  const wide = (t: string): number => titleEm(t) * st.bar;
  const group = Math.max(0, ...bars.map((b) => wide(b.group)));
  const single = Math.max(0, ...bars.filter((b) => b.group === '').map((b) => wide(b.label)));
  const pair = Math.max(0, ...bars.filter((b) => b.group !== '').map((b) => wide(b.label)));
  const first = Math.max(0, bars.findIndex((b) => b.group !== ''));
  const col = Math.max(group, single) + 8;
  const x = col + pair + 10;
  if (bars.length === 0 || w - x - st.barNumW >= BRF_BAR_TRACK_MIN || first === 0) {
    const ys = bars.map((_, i) => st.barTop + i * st.barStep);
    return { ys, labelX: bars.map((b) => (b.group === '' ? 0 : col)), groupY: ys[first] ?? 0, x, w: w - x - st.barNumW, stacked: false };
  }
  const k = BRF_BAR_STACK;
  const x2 = Math.max(single, k.indent + pair) + 10;
  return { ys: bars.map((b, i) => k.top + (b.group === '' ? i : i + 1) * k.step), labelX: bars.map((b) => (b.group === '' ? 0 : k.indent)), groupY: k.top + first * k.step, x: x2, w: w - x2 - st.barNumW, stacked: true };
}

export function consoleLayout(W: number, railX: number, q: BriefLayoutInput, style: ConsoleStyle): ConsoleLayout {
  const v = q.view;
  const C = railX - BRF_CONSOLE_GAP - BRF_X;
  const indentEm = titleEm(q.historyLabel) + 0.9;
  const history = fitLines(q.history, C, style.history, indentEm, 0.2, 1);
  const historyY = BRF_BOTTOM - history.h;
  // 一言の行: 組の字の大きさ、行が減るなら 1 つ下
  const items = v.notes.map((t, i) => ({ t, i }));
  const notesAt = ([px, lh, icon]: readonly [number, number, number]): { chips: BriefChip[]; h: number } => (items.length === 0 ? { chips: [], h: 0 } : flowChips(items, { px, lh, x0: BRF_X, w: C, y0: 0, icon, gapX: 20, gapY: 1 }));
  let step = style.notes[0]!;
  let notes = notesAt(step);
  const less = style.notes[1];
  if (less && notes.h > step[1] + 2) {
    const small = notesAt(less);
    if (small.h < notes.h - 8) {
      notes = small;
      step = less;
    }
  }
  const notesY = historyY - 11 - notes.h;
  // 数字: 燃料と魚雷は中身の幅、時計の一言は棒に GAUGE_MIN_W 残れば 1 行、残りが棒
  const gap = W < BRF_FIG_WIDE_W ? BRF_FIG_GAP_NARROW : BRF_FIG_GAP_WIDE;
  const en = /[a-z]/.test(v.clock?.label ?? '');
  const natural = (f: BriefFigure | null, head = 0): number => (f ? Math.max(head + titleEm(f.label) * style.label + 27, titleEm(f.num) * BRF_FIG_NUM_PX + titleEm(f.unit) * BRF_FIG_UNIT_PX + 10) : 0);
  const caption = (f: BriefFigure | null): number => titleEm(captionOf(f)) * style.cap + 4;
  const fuelW = Math.max(natural(v.fuel), v.fuel?.note ? Math.min(caption(v.fuel), style.cap * 10) : 0);
  const weaponW = v.weapon ? Math.max(natural(v.weapon), torpedoesPerRow(Number(v.weapon.num)) * BRF_TORP_STEP_X - (BRF_TORP_STEP_X - BRF_TORP_W)) : 0;
  const rest = C - fuelW - weaponW - (v.weapon ? 3 : 2) * gap;
  const clockMin = natural(v.clock, headW(v.labels[5]!));
  const clockOne = Math.max(clockMin, caption(v.clock));
  const captionRows = (f: BriefFigure | null, w: number): number => wrapLines(captionOf(f) || ' ', style.cap, w + 2).length;
  const twoRows = Math.max(...wrapLines(captionOf(v.clock) || ' ', style.cap, Math.max(clockMin, (en ? 14.75 : 11) * style.cap)).map((t) => titleEm(t) * style.cap)) + 4;
  let clockW = rest - clockOne >= BRF_GAUGE_MIN_W ? clockOne : Math.max(clockMin, twoRows);
  // それでも棒が狭い夜（英語の 1280・品を全部積んだ燃料「42.5 gal」と魚雷 6 本）は、一言の無い燃料の下まで時計の一言を通す
  const clockSpans = v.bars.length > 0 && !v.fuel?.note && rest - clockW < BRF_GAUGE_SPAN_W && clockW > clockMin;
  if (clockSpans) clockW = clockMin;
  const clockNoteW = clockSpans ? clockW + gap + fuelW - 4 : clockW;
  const skyW = Math.max(headW(v.labels[2]!) + titleEm(v.moon) * style.label + 30, ...v.skyLines.map((t) => titleEm(t) * style.label + 4));
  const gaugeW = Math.min(rest - clockW, v.bars.length > 0 ? BRF_GAUGE_MAX_W : skyW);
  const bars = barsLayout(v.bars, gaugeW, style);
  const figH = bars.stacked || Math.max(captionRows(v.clock, clockNoteW), captionRows(v.fuel, fuelW)) > 1 ? style.h2 : style.h;
  const figY = notesY - 9 - figH;
  let x = BRF_X;
  const cell = (w: number): TitleRect => {
    const r = { x, y: figY, w, h: figH };
    x += w + gap;
    return r;
  };
  return {
    style,
    C,
    hairY: figY - 13,
    figY,
    figH,
    gap,
    gauge: cell(gaugeW),
    bars,
    clock: cell(clockW),
    clockNoteW,
    clockSpans,
    fuel: cell(fuelW),
    weapon: cell(weaponW),
    notePx: step[0],
    noteIcon: step[2],
    notes: notes.chips.map((c) => ({ ...c, y: c.y + notesY })),
    historyY,
    history,
    historyIndent: indentEm * history.px,
  };
}
