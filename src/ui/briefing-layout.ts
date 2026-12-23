// 出撃準備の置き方（v0.13.5。論理幅 W と文だけの純粋な関数。Phaser・DOM なし＝tests/briefing-layout が全部の任務 × 形 × 言語 × 幅で重なりを見る）。
// 計器（ui/briefing-layout-console）を下から積み、右の柱（ui/briefing-layout-rail）を「出撃」の上へ積み、残りの高さに左の列（目的・成功・危険）が収まる初めの詰めの段を選ぶ。
import {
  BRF_BACK_H, BRF_BACK_W, BRF_BACK_Y, BRF_CHIP_GAP_X, BRF_CHIP_GAP_Y, BRF_COL_GAP, BRF_COL_TOP, BRF_CONSOLE_STYLES, BRF_CUP_GAP, BRF_CUP_LABEL_DX, BRF_CUP_LABEL_PX, BRF_DENSITIES, BRF_ICON_W, BRF_LABEL_PX, BRF_LEFT_FRAC, BRF_LEFT_MAX,
  BRF_M, BRF_MIN_PX, BRF_TITLE_EXTRA_W, BRF_TITLE_PX, BRF_X, type BriefDensity, type ConsoleStyle,
} from '../config/briefing-layout-config';
import { consoleLayout, type ConsoleLayout } from './briefing-layout-console';
import { railLayout, type RailLayout } from './briefing-layout-rail';
import { bareGroup, type BriefView } from './briefing-typeset';
import { fitLines, flowChips, type BriefChip, type Fit } from './briefing-wrap';
import { titleEm, type TitleRect } from './title-layout';

/** 港内空襲の 2 択の文（今夜その 2 択がある時だけ）: 見出しは警報と選んだ後の答えの全部（高さを先に取る） */
export interface RaidTexts {
  heads: readonly string[];
  titles: readonly [string, string];
  subs: readonly [string, string];
}

export interface BriefLayoutInput {
  view: BriefView;
  title: string;
  /** 金の杯の文（無ければ ''） */
  trophy: string;
  history: string;
  historyLabel: string;
  /** 「装備」のボタンがあるか */
  loadout: boolean;
  /** 敵の行ごとの艦影の長さ（assets/briefing-recog） */
  shipLengths: readonly number[];
  raid: RaidTexts | null;
}

export interface LeftColumn {
  /** 詰めの段の番号 */
  level: number;
  density: BriefDensity;
  goalY: number;
  goal: Fit;
  successLabelY: number;
  success: Fit;
  successIndent: number;
  successY: number;
  ring: Fit;
  ringY: number;
  hazardLabelY: number;
  hazardY: number;
  chips: BriefChip[];
  hint: Fit;
  hintY: number;
  bottom: number;
}

export interface BriefLayout {
  W: number;
  /** 左の列の幅 */
  L: number;
  back: TitleRect;
  titlePx: number;
  cupPx: number;
  /** 杯の左端 */
  cupX: number;
  left: LeftColumn;
  rail: RailLayout;
  console: ConsoleLayout;
}

/** 左の列: 計器の上（limit）に収まる初めの段 */
function leftColumn(v: BriefView, L: number, limit: number): LeftColumn {
  const runinOf = (label: string): number => titleEm(label) * BRF_LABEL_PX + 12;
  let out: LeftColumn | null = null;
  for (let level = 0; level < BRF_DENSITIES.length; level++) {
    const d = BRF_DENSITIES[level]!;
    const lastLevel = level === BRF_DENSITIES.length - 1;
    const goal = fitLines(v.goal, L, [d.goal], 0, 1, 2);
    if (goal.lines.length > d.goal[2] && !lastLevel) continue;
    const body = [[d.body, d.lineH, 9]] as const;
    let y = BRF_COL_TOP + d.label + goal.h + d.gap;
    const successLabelY = y;
    const successIndent = d.runin ? runinOf(v.labels[1]!) : 0;
    if (!d.runin) y += d.label;
    const success = fitLines(v.success, L, body, successIndent / d.body);
    const successY = y;
    y += success.h;
    const ring = fitLines(bareGroup(v.ring), L - BRF_ICON_W, body);
    const ringY = y;
    y += ring.h + d.gap;
    const hazardLabelY = y;
    if (!d.runin) y += d.label;
    const hazardY = y;
    const items = v.hazards.map((t, i) => ({ t, i }));
    if (v.absent) items.push({ t: v.absent, i: -1 });
    const flow = flowChips(items, { px: d.body, lh: d.lineH, x0: BRF_X, w: L, y0: y, icon: BRF_ICON_W, gapX: BRF_CHIP_GAP_X, gapY: BRF_CHIP_GAP_Y, indent: d.runin ? runinOf(v.labels[4]!) : 0 });
    y += flow.h;
    const hint = fitLines(v.hazardHint.join(' '), L - BRF_ICON_W, body);
    const hintY = y;
    y += hint.h;
    out = { level, density: d, goalY: BRF_COL_TOP, goal, successLabelY, success, successIndent, successY, ring, ringY, hazardLabelY, hazardY, chips: flow.chips, hint, hintY, bottom: y };
    if (y <= limit) break;
  }
  return out!;
}

export function briefLayout(W: number, q: BriefLayoutInput): BriefLayout {
  const v = q.view;
  const L = Math.round(Math.min(BRF_LEFT_MAX, W * BRF_LEFT_FRAC));
  const rail = railLayout(W, q);
  // 計器の字の組: まず詰めた組で左の列の段を決め、その段のまま入る一番大きい組に替える（目的の字を小さくしてまで計器を大きくしない。真ん中の組だけ、目的 26 → 24 px までは譲る）
  const at = (st: ConsoleStyle): { con: ConsoleLayout; left: LeftColumn } => {
    const c = consoleLayout(W, rail.cta.x, q, st);
    return { con: c, left: leftColumn(v, L, c.hairY - BRF_COL_GAP) };
  };
  const base = at(BRF_CONSOLE_STYLES[BRF_CONSOLE_STYLES.length - 1]!);
  let { con, left } = base;
  for (const [i, st] of BRF_CONSOLE_STYLES.slice(0, -1).entries()) {
    const t = at(st);
    const c = t.con;
    if (t.left.level > (i === 0 ? base.left.level : Math.max(base.left.level, 1)) || t.left.bottom > c.hairY - BRF_COL_GAP || c.hairY < st.minHairY || c.clockSpans || c.bars.stacked || c.history.lines.length > st.history[st.history.length - 1]![2]) continue;
    ({ con, left } = t);
    break;
  }
  // 題: 杯の文が右の柱に触れない大きさ
  const em = titleEm(q.title);
  const limit = rail.cta.x - BRF_MIN_PX;
  const cupEm = Math.max(1, titleEm(q.trophy));
  const full = Math.min(BRF_TITLE_PX, (L + BRF_TITLE_EXTRA_W) / em);
  const cupPx = Math.max(BRF_MIN_PX, Math.min(BRF_CUP_LABEL_PX, (limit - (BRF_X + full * em + BRF_CUP_GAP + BRF_CUP_LABEL_DX)) / cupEm));
  const titlePx = q.trophy ? Math.min(full, (limit - BRF_X - BRF_CUP_GAP - BRF_CUP_LABEL_DX - cupEm * cupPx) / em) : full;
  return {
    W,
    L,
    back: { x: W - BRF_M - BRF_BACK_W, y: BRF_BACK_Y, w: BRF_BACK_W, h: BRF_BACK_H },
    titlePx,
    cupPx,
    cupX: BRF_X + em * titlePx + BRF_CUP_GAP,
    left,
    rail,
    console: con,
  };
}
