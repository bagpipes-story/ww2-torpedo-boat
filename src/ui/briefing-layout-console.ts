// 出撃準備の計器の置き方（v0.13.5）: 画面の下から 史実（見出しは行の頭）→ 一言の行 → 数字（見える・見つかる距離の棒／時計／燃料／魚雷）→ 琥珀の線。Phaser・DOM なし。
import {
  BRF_BOTTOM, BRF_CONSOLE_GAP, BRF_FIG_GAP_NARROW, BRF_FIG_GAP_WIDE, BRF_FIG_H, BRF_FIG_H2, BRF_FIG_LABEL_PX, BRF_FIG_NOTE_PX, BRF_FIG_NUM_PX, BRF_FIG_UNIT_PX, BRF_FIG_WIDE_W, BRF_GAUGE_MAX_W, BRF_GAUGE_MIN_W, BRF_GAUGE_SPAN_W,
  BRF_HISTORY_STEPS, BRF_LABEL_PX, BRF_MIN_PX, BRF_NOTE_ICON_W, BRF_NOTE_PX, BRF_TORP_STEP_X, BRF_TORP_W, BRF_X,
} from '../config/briefing-layout-config';
import type { BriefLayoutInput } from './briefing-layout';
import { bareGroup, type BriefFigure } from './briefing-typeset';
import { fitLines, flowChips, wrapLines, type BriefChip, type Fit } from './briefing-wrap';
import { titleEm, type TitleRect } from './title-layout';

export interface ConsoleLayout {
  /** 計器の幅（右の柱の手前まで） */
  C: number;
  hairY: number;
  figY: number;
  figH: number;
  /** 数字の間 */
  gap: number;
  gauge: TitleRect;
  clock: TitleRect;
  /** 時計の一言の幅（ふだんは枠の幅。clockSpans なら燃料の下まで） */
  clockNoteW: number;
  clockSpans: boolean;
  fuel: TitleRect;
  weapon: TitleRect;
  notePx: number;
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

export function consoleLayout(W: number, railX: number, q: BriefLayoutInput): ConsoleLayout {
  const v = q.view;
  const C = railX - BRF_CONSOLE_GAP - BRF_X;
  const indentEm = titleEm(q.historyLabel) + 0.9;
  const history = fitLines(q.history, C, BRF_HISTORY_STEPS, indentEm, 0.2);
  const historyY = BRF_BOTTOM - history.h;
  // 一言の行: 17 px、行が減るなら 16 px
  const items = v.notes.map((t, i) => ({ t, i }));
  const notesAt = (px: number): { chips: BriefChip[]; h: number } => (items.length === 0 ? { chips: [], h: 0 } : flowChips(items, { px, lh: px < BRF_NOTE_PX ? 20 : 22, x0: BRF_X, w: C, y0: 0, icon: BRF_NOTE_ICON_W, gapX: 20, gapY: 1 }));
  let notePx: number = BRF_NOTE_PX;
  let notes = notesAt(notePx);
  if (notes.h > 24) {
    const small = notesAt(BRF_MIN_PX);
    if (small.h < notes.h - 8) {
      notes = small;
      notePx = BRF_MIN_PX;
    }
  }
  const notesY = historyY - 11 - notes.h;
  // 数字: 燃料と魚雷は中身の幅、時計の一言は棒に GAUGE_MIN_W 残れば 1 行、残りが棒
  const gap = W < BRF_FIG_WIDE_W ? BRF_FIG_GAP_NARROW : BRF_FIG_GAP_WIDE;
  const en = /[a-z]/.test(v.clock?.label ?? '');
  const natural = (f: BriefFigure | null, head = 0): number => (f ? Math.max(head + titleEm(f.label) * BRF_FIG_LABEL_PX + 27, titleEm(f.num) * BRF_FIG_NUM_PX + titleEm(f.unit) * BRF_FIG_UNIT_PX + 10) : 0);
  const caption = (f: BriefFigure | null): number => titleEm(captionOf(f)) * BRF_FIG_NOTE_PX + 4;
  const fuelW = Math.max(natural(v.fuel), v.fuel?.note ? Math.min(caption(v.fuel), 160) : 0);
  const weaponW = v.weapon ? Math.max(natural(v.weapon), torpedoesPerRow(Number(v.weapon.num)) * BRF_TORP_STEP_X - (BRF_TORP_STEP_X - BRF_TORP_W)) : 0;
  const rest = C - fuelW - weaponW - (v.weapon ? 3 : 2) * gap;
  const clockMin = natural(v.clock, headW(v.labels[5]!));
  const clockOne = Math.max(clockMin, caption(v.clock));
  const captionRows = (f: BriefFigure | null, w: number): number => wrapLines(captionOf(f) || ' ', BRF_FIG_NOTE_PX, w + 2).length;
  const twoRows = Math.max(...wrapLines(captionOf(v.clock) || ' ', BRF_FIG_NOTE_PX, Math.max(clockMin, en ? 236 : 176)).map((t) => titleEm(t) * BRF_FIG_NOTE_PX)) + 4;
  let clockW = rest - clockOne >= BRF_GAUGE_MIN_W ? clockOne : Math.max(clockMin, twoRows);
  // それでも棒が狭い夜（英語の 1280・品を全部積んだ燃料「42.5 gal」と魚雷 6 本）は、一言の無い燃料の下まで時計の一言を通す
  const clockSpans = v.bars.length > 0 && !v.fuel?.note && rest - clockW < BRF_GAUGE_SPAN_W && clockW > clockMin;
  if (clockSpans) clockW = clockMin;
  const clockNoteW = clockSpans ? clockW + gap + fuelW - 4 : clockW;
  const skyW = Math.max(headW(v.labels[2]!) + titleEm(v.moon) * BRF_FIG_LABEL_PX + 30, ...v.skyLines.map((t) => titleEm(t) * BRF_FIG_LABEL_PX + 4));
  const gaugeW = Math.min(rest - clockW, v.bars.length > 0 ? BRF_GAUGE_MAX_W : skyW);
  const figH = Math.max(captionRows(v.clock, clockNoteW), captionRows(v.fuel, fuelW)) > 1 ? BRF_FIG_H2 : BRF_FIG_H;
  const figY = notesY - 9 - figH;
  let x = BRF_X;
  const cell = (w: number): TitleRect => {
    const r = { x, y: figY, w, h: figH };
    x += w + gap;
    return r;
  };
  return {
    C,
    hairY: figY - 13,
    figY,
    figH,
    gap,
    gauge: cell(gaugeW),
    clock: cell(clockW),
    clockNoteW,
    clockSpans,
    fuel: cell(fuelW),
    weapon: cell(weaponW),
    notePx,
    notes: notes.chips.map((c) => ({ ...c, y: c.y + notesY })),
    historyY,
    history,
    historyIndent: indentEm * history.px,
  };
}
