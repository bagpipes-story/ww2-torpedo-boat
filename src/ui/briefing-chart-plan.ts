// 出撃準備の海図の置き方（v0.13.5。純粋な関数・1 回だけ）: 海域を枠に収める縮尺と、名・矢じり・北の印・縮尺の物差しの置き場。どの層（下地・輪・自分の側・敵）も同じ置き場を読む。
// 名は 8 つの候補のうち重なりの一番少ない所。陸と水路の名は入る所が無ければ出さない。矢じりの向きは文の 8 方位のまま、置き場だけ縁に沿ってずらして帰投の輪と自艇を避ける。
import { BRF_AMBER, BRF_HOME, BRF_WARN } from '../config/briefing-layout-config';
import type { ChartModel, ChartPoint } from './briefing-chart-model';
import { titleEm } from './title-layout';

/** 海図の色 */
export const CHART_COLOR = { see: BRF_HOME, quiet: BRF_AMBER, cruise: BRF_WARN, home: BRF_HOME, own: 0xf4f9ff, warn: BRF_WARN, land: 0xd9caa0, line: 0xbfe2ff } as const;

/** 枠 pw × ph の中の縮尺 s と海域の左上 (ox, oy)（論理 px） */
export interface ChartView {
  pw: number;
  ph: number;
  s: number;
  ox: number;
  oy: number;
}
export interface ChartBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface ChartLabel extends ChartBox {
  text: string;
  px: number;
  color: number;
  bold: boolean;
}
export interface ChartPlan {
  labels: ChartLabel[];
  arrows: { x: number; y: number; deg: number }[];
  north: ChartBox;
  northText: string;
  /** m = 物差しの長さ m（置けなければ null） */
  scale: (ChartBox & { m: number }) | null;
  /** 名の重なりの一番大きい割合（tests が 5% より小さいことを見る） */
  over: number;
}
export interface ChartWords {
  start: string;
  home: string;
  north: string;
}

/** 陸のある側・海の側・左右の余白 px */
const LAND_PAD = 34;
const SEA_PAD = 12;
const SIDE_PAD = 10;
/** 名と枠の縁の間 */
const EDGE = 6;
/** 縁の矢じりの群れの長さと、縁に沿ってずらす候補 px */
const ARROW_LEN = 40;
const ARROW_SLIDES = [0, 20, -20, 40, -40, 60, -60, 80, -80, 105, -105, 130, -130, 160, -160];
const LAND_SLIDES = [0, 12, -12, 28, -28, 44, -44, 60, -60, 84, -84];
/** 停泊の扇の中の錨の印の位置（基準点から海域の縁までの割合） */
export const ANCHOR_AT = 0.72;

export const chartX = (v: ChartView, x: number): number => v.ox + x * v.s;
export const chartY = (v: ChartView, y: number): number => v.oy + y * v.s;
export const homeRadius = (m: ChartModel, v: ChartView): number => Math.max(11, m.home.r * v.s);

/** 海域を枠に収める（余りは陸の側へ多めに） */
export function chartView(m: ChartModel, pw: number, ph: number): ChartView {
  const north = m.lands.some((l) => l.side === 'north');
  const south = m.lands.some((l) => l.side === 'south');
  const top = north ? LAND_PAD : SEA_PAD;
  const bottom = south ? LAND_PAD : SEA_PAD;
  const s = Math.min((pw - 2 * SIDE_PAD) / m.w, (ph - top - bottom) / m.h);
  const rest = ph - top - bottom - m.h * s;
  return { pw, ph, s, ox: (pw - m.w * s) / 2, oy: top + rest * (north === south ? 0.5 : north ? 0.62 : 0.38) };
}

/** 基準点から方位 deg へ進んで海域の縁に当たる点 */
export function chartEdge(m: ChartModel, from: ChartPoint, deg: number): ChartPoint {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (m.w - from.x) / dx);
  if (dx < -1e-6) t = Math.min(t, -from.x / dx);
  if (dy > 1e-6) t = Math.min(t, (m.h - from.y) / dy);
  if (dy < -1e-6) t = Math.min(t, -from.y / dy);
  return { x: from.x + dx * t, y: from.y + dy * t };
}

/** 物差しの文 */
export const scaleText = (m: number): string => (m >= 1000 ? `${m / 1000} km` : `${m} m`);

const overlap = (a: ChartBox, b: ChartBox): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** 印 (x, y) の周りの名の候補（半径 r の外の 8 つと、少し離れた 8 つ。幅 w・高さ h） */
function around(x: number, y: number, r: number, w: number, h: number): ChartBox[] {
  const ring = (q: number): ChartBox[] =>
    ([[q, -h / 2], [-q - w, -h / 2], [-w / 2, -q - h], [-w / 2, q], [q * 0.7, -q * 0.8 - h], [-q * 0.7 - w, -q * 0.8 - h], [q * 0.7, q * 0.8], [-q * 0.7 - w, q * 0.8]] as const).map(([dx, dy]) => ({ x: x + dx, y: y + dy, w, h }));
  return [...ring(r), ...ring(r + 9)];
}

/** 置いた物を覚えて、重なりの一番少ない候補を選ぶ */
class Placer {
  readonly boxes: ChartBox[] = [];
  readonly labels: ChartLabel[] = [];
  over = 0;
  constructor(private readonly v: ChartView) {}

  hits(b: ChartBox): number {
    return this.boxes.reduce((c, q) => c + overlap(b, q), 0);
  }
  /** 重なりの面積（枠から出る分は重い罰） */
  private cost(b: ChartBox): number {
    const out = Math.max(0, EDGE - b.x) + Math.max(0, b.x + b.w - this.v.pw + EDGE) + Math.max(0, EDGE - b.y) + Math.max(0, b.y + b.h - this.v.ph + EDGE);
    return this.hits(b) + 80 * out;
  }
  best(list: readonly ChartBox[]): { b: ChartBox; cost: number } {
    let b = list[0]!;
    let k = Infinity;
    list.forEach((c, i) => {
      const q = this.cost(c) + i * 1.5;
      if (q < k) {
        k = q;
        b = c;
      }
    });
    return { b, cost: this.cost(b) };
  }
  /** 名を置く（must でなければ、入る所が無い時は出さない） */
  put(l: { text: string; px: number; color: number; bold: boolean; must: boolean }, candidates: (w: number) => ChartBox[]): void {
    const list = candidates(titleEm(l.text) * l.px + 2);
    if (list.length === 0) return;
    const q = this.best(list);
    if (!l.must && q.cost > 30) return;
    this.over = Math.max(this.over, q.cost / (q.b.w * q.b.h));
    this.boxes.push({ x: q.b.x - 4, y: q.b.y, w: q.b.w + 8, h: q.b.h });
    this.labels.push({ ...q.b, text: l.text, px: l.px, color: l.color, bold: l.bold });
  }
}

/** 縁の矢じり: 向きは文のまま、縁に沿ってずらして空いている所へ */
function placeArrows(m: ChartModel, v: ChartView, p: Placer): ChartPlan['arrows'] {
  const clampX = (x: number): number => Math.max(chartX(v, 0), Math.min(chartX(v, m.w), x));
  const clampY = (y: number): number => Math.max(chartY(v, 0), Math.min(chartY(v, m.h), y));
  return m.enemies.filter((e) => !e.anchored).map((e) => {
    const a = (e.deg * Math.PI) / 180;
    const at = e.corner ? { x: m.w * (Math.sin(a) > 0 ? 0.985 : 0.015), y: m.h * (Math.cos(a) > 0 ? 0.03 : 0.97) } : chartEdge(m, e.from, e.deg);
    let best = { x: 0, y: 0, k: Infinity, b: { x: 0, y: 0, w: 0, h: 0 } };
    for (const o of ARROW_SLIDES) {
      const x = clampX(chartX(v, at.x) + Math.cos(a) * o);
      const y = clampY(chartY(v, at.y) + Math.sin(a) * o);
      const tx = x - Math.sin(a) * ARROW_LEN;
      const ty = y + Math.cos(a) * ARROW_LEN;
      const b = { x: Math.min(x, tx) - 10, y: Math.min(y, ty) - 10, w: Math.abs(x - tx) + 20, h: Math.abs(y - ty) + 20 };
      const k = p.hits(b) + Math.abs(o) * 2;
      if (k < best.k) best = { x, y, k, b };
    }
    p.boxes.push(best.b);
    return { x: best.x, y: best.y, deg: e.deg };
  });
}

/** 陸の名: 陸の切れ目をまたがない範囲で横にずらす */
function placeLands(m: ChartModel, v: ChartView, p: Placer): void {
  for (const l of m.lands) {
    const south = l.side === 'south';
    const edge = south ? chartY(v, m.h) : chartY(v, 0);
    const room = south ? v.ph - edge : edge;
    if (room < 26) continue;
    const cuts = [-1e6, ...l.gaps.flatMap((g) => [g.x0, g.x1]), 1e6];
    for (const t of l.labels) {
      let lo = EDGE;
      let hi = v.pw - EDGE;
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        if (t.x < cuts[i]! || t.x > cuts[i + 1]!) continue;
        lo = Math.max(lo, chartX(v, cuts[i]!) + 4);
        hi = Math.min(hi, chartX(v, cuts[i + 1]!) - 4);
      }
      const inset = Math.min(room / 2 + 4, 26);
      const y = south ? Math.min(v.ph - EDGE - 17, edge + inset - 8) : Math.max(EDGE, edge - inset - 9);
      p.put({ text: t.text, px: 16, color: CHART_COLOR.land, bold: false, must: false }, (w) =>
        LAND_SLIDES.map((o) => ({ x: Math.max(lo, Math.min(hi - w, chartX(v, t.x) - w / 2 + o)), y, w, h: 17 })).filter((b) => b.x + w <= hi + 1));
    }
  }
}

/** 物差し: 100 px に入る一番長い 2 km・1 km・500 m を下か上の空いている所へ */
function placeScale(m: ChartModel, v: ChartView, p: Placer): ChartPlan['scale'] {
  const len = [2000, 1000, 500].find((q) => q * v.s <= 100) ?? 500;
  const w = len * v.s + titleEm(scaleText(len)) * 16 + 6;
  const list: ChartBox[] = [];
  for (const y of [v.ph - 26, 8]) for (let i = 0; i <= 12; i++) list.push({ x: 10 + ((v.pw - 20 - w) * i) / 12, y, w, h: 18 });
  for (const y of [chartY(v, 0), chartY(v, m.h)]) p.boxes.push({ x: 0, y: y - 2, w: v.pw, h: 4 });
  for (const b of p.boxes) {
    b.x -= 5;
    b.w += 10;
    b.y -= 2;
    b.h += 4;
  }
  const q = p.best(list);
  return q.cost <= 10 ? { ...q.b, m: len } : null;
}

export function planChart(m: ChartModel, v: ChartView, words: ChartWords): ChartPlan {
  const p = new Placer(v);
  const sx = chartX(v, m.start.x);
  const sy = chartY(v, m.start.y);
  const hx = chartX(v, m.home.x);
  const hy = chartY(v, m.home.y);
  const hr = homeRadius(m, v);
  p.boxes.push({ x: sx - 12, y: sy - 14, w: 24, h: 28 }, { x: hx - hr - 3, y: hy - hr - 3, w: hr * 2 + 6, h: hr * 2 + 6 });
  for (const k of m.marks) {
    const r = k.kind === 'squad' ? 7 : 11;
    p.boxes.push({ x: chartX(v, k.x) - r, y: chartY(v, k.y) - r, w: r * 2, h: r * 2 });
  }
  const arrows = placeArrows(m, v, p);
  for (const e of m.enemies) {
    if (!e.anchored) continue;
    const at = chartEdge(m, e.from, e.deg);
    p.boxes.push({ x: chartX(v, e.from.x + (at.x - e.from.x) * ANCHOR_AT) - 16, y: chartY(v, e.from.y + (at.y - e.from.y) * ANCHOR_AT) - 16, w: 32, h: 32 });
  }
  p.put({ text: words.home, px: 17, color: CHART_COLOR.home, bold: true, must: true }, (w) => around(hx, hy, hr + 5, w, 18));
  p.put({ text: words.start, px: 17, color: CHART_COLOR.own, bold: true, must: true }, (w) => around(sx, sy, 15, w, 18));
  for (const k of m.marks) if (k.text) p.put({ text: k.text, px: 16, color: k.kind === 'wreck' ? CHART_COLOR.land : CHART_COLOR.home, bold: false, must: true }, (w) => around(chartX(v, k.x), chartY(v, k.y), 13, w, 17));
  // 北の印は名の後（右上 → 左上 → 右下 → 左下の空いている隅）
  const north = p.best([[v.pw - 36, 7], [6, 7], [v.pw - 36, v.ph - 43], [6, v.ph - 43]].map(([x, y]) => ({ x: x!, y: y!, w: 30, h: 36 }))).b;
  p.boxes.push(north);
  if (m.lanes.length > 0) {
    for (const l of m.lanes) for (let i = 0; i <= 4; i++) p.boxes.push({ x: chartX(v, l.x0 + ((l.x1 - l.x0) * i) / 4) - 7, y: chartY(v, l.y0 + ((l.y1 - l.y0) * i) / 4) - 7, w: 14, h: 14 });
    p.put({ text: m.laneText, px: 16, color: CHART_COLOR.home, bold: false, must: false }, (w) => m.lanes.flatMap((l) => around(chartX(v, (l.x0 + l.x1) / 2), chartY(v, (l.y0 + l.y1) / 2), 14, w, 17)));
  }
  placeLands(m, v, p);
  const northAt = { x: north.x + 4, y: north.y + 1, w: 22, h: 32 };
  return { labels: p.labels, arrows, north: northAt, northText: words.north, scale: placeScale(m, v, p), over: p.over };
}
