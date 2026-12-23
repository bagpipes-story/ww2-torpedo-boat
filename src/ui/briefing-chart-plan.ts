// 出撃準備の海図の置き方（v0.13.5。純粋な関数・1 回だけ）: 海域を枠に収める縮尺と、名・矢じり・北の印・縮尺の物差しの置き場。どの層（下地・輪・自分の側・敵）も同じ置き場を読む。
// 名は 8 つの候補のうち重なりの一番少ない所（掃海された水路と浅瀬の上も避ける）。陸と水路の名は入る所が無ければ出さない。矢じりの向きは文の 8 方位のまま、置き場だけ縁に沿ってずらして帰投の輪と自艇を避ける。
// 自艇が敵の来る角のすぐそばから出る任務（jp_02）は、矢じりを自艇の向こう側（海域の外。余白は briefing-chart-frame が空ける）に置く＝自艇から見ても文と同じ方角から来る。
import { BRF_AMBER, BRF_HOME, BRF_WARN } from '../config/briefing-layout-config';
import { CORNER_OUT, chartEdge, chartX, chartY, cornerBlocked, homeRadius, overlap, shoreBoxes, type ChartBox, type ChartView } from './briefing-chart-frame';
import type { ChartModel } from './briefing-chart-model';
import { titleEm } from './title-layout';

/** 海図の色 */
export const CHART_COLOR = { see: BRF_HOME, quiet: BRF_AMBER, cruise: BRF_WARN, home: BRF_HOME, own: 0xf4f9ff, warn: BRF_WARN, land: 0xd9caa0, line: 0xbfe2ff } as const;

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

/** 名と枠の縁の間 */
const EDGE = 6;
/** 縁の矢じりの群れの長さと、縁に沿ってずらす候補 px */
const ARROW_LEN = 40;
const ARROW_SLIDES = [0, 20, -20, 40, -40, 60, -60, 80, -80, 105, -105, 130, -130, 160, -160];
const LAND_SLIDES = [0, 12, -12, 28, -28, 44, -44, 60, -60, 84, -84];
/** 浅瀬の上に名を置く悪さ（面積の割合）と、北の印・物差しが距離の輪の線にかかる悪さ・見える輪の中に入る悪さ */
const SHOAL_WEIGHT = 0.6;
const RING_CROSS = 60;
const RING_INSIDE = 40;
/** 停泊の扇の中の錨の印の位置（基準点から海域の縁までの割合） */
export const ANCHOR_AT = 0.72;

/** 物差しの文 */
export const scaleText = (m: number): string => (m >= 1000 ? `${m / 1000} km` : `${m} m`);

/** 印 (x, y) の周りの名の候補（半径 r の外の 8 つと、少し離れた 8 つ。幅 w・高さ h） */
function around(x: number, y: number, r: number, w: number, h: number): ChartBox[] {
  const ring = (q: number): ChartBox[] =>
    ([[q, -h / 2], [-q - w, -h / 2], [-w / 2, -q - h], [-w / 2, q], [q * 0.7, -q * 0.8 - h], [-q * 0.7 - w, -q * 0.8 - h], [q * 0.7, q * 0.8], [-q * 0.7 - w, q * 0.8]] as const).map(([dx, dy]) => ({ x: x + dx, y: y + dy, w, h }));
  return [...ring(r), ...ring(r + 9)];
}

/** 置いた物を覚えて、重なりの一番少ない候補を選ぶ（k = 重なりの重さ。省けば 1） */
class Placer {
  readonly boxes: (ChartBox & { k?: number })[] = [];
  readonly labels: ChartLabel[] = [];
  over = 0;
  constructor(private readonly v: ChartView) {}

  hits(b: ChartBox): number {
    return this.boxes.reduce((c, q) => c + overlap(b, q) * (q.k ?? 1), 0);
  }
  /** 重なりの面積（枠から出る分は重い罰） */
  private cost(b: ChartBox): number {
    const out = Math.max(0, EDGE - b.x) + Math.max(0, b.x + b.w - this.v.pw + EDGE) + Math.max(0, EDGE - b.y) + Math.max(0, b.y + b.h - this.v.ph + EDGE);
    return this.hits(b) + 80 * out;
  }
  best(list: readonly ChartBox[], more: (b: ChartBox) => number = () => 0): { b: ChartBox; cost: number } {
    let b = list[0]!;
    let k = Infinity;
    list.forEach((c, i) => {
      const q = this.cost(c) + more(c) + i * 1.5;
      if (q < k) {
        k = q;
        b = c;
      }
    });
    return { b, cost: this.cost(b) + more(b) };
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

/** 縁の矢じり: 向きは文のまま、縁に沿ってずらして空いている所へ。自艇が塞ぐ角は自艇の向こう側へ */
function placeArrows(m: ChartModel, v: ChartView, p: Placer): ChartPlan['arrows'] {
  const clampX = (x: number): number => Math.max(chartX(v, 0), Math.min(chartX(v, m.w), x));
  const clampY = (y: number): number => Math.max(chartY(v, 0), Math.min(chartY(v, m.h), y));
  return m.enemies.filter((e) => !e.anchored).map((e) => {
    const a = (e.deg * Math.PI) / 180;
    const at = e.corner ? { x: m.w * (Math.sin(a) > 0 ? 0.985 : 0.015), y: m.h * (Math.cos(a) > 0 ? 0.03 : 0.97) } : chartEdge(m, e.from, e.deg);
    let best = { x: 0, y: 0, k: Infinity, b: { x: 0, y: 0, w: 0, h: 0 } };
    const beyond = cornerBlocked(m, e, v.s);
    for (const o of beyond ? [0] : ARROW_SLIDES) {
      const x = beyond ? chartX(v, m.start.x) + Math.sin(a) * CORNER_OUT : clampX(chartX(v, at.x) + Math.cos(a) * o);
      const y = beyond ? chartY(v, m.start.y) - Math.cos(a) * CORNER_OUT : clampY(chartY(v, at.y) + Math.sin(a) * o);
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

/** 距離の輪の線にかかる・見える輪の中に入る悪さ（北の印と物差し） */
function ringCost(m: ChartModel, v: ChartView, b: ChartBox): number {
  const x = chartX(v, m.start.x);
  const y = chartY(v, m.start.y);
  const near = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h));
  const far = Math.hypot(Math.max(Math.abs(b.x - x), Math.abs(b.x + b.w - x)), Math.max(Math.abs(b.y - y), Math.abs(b.y + b.h - y)));
  const out = overlap(b, { x: chartX(v, 0), y: chartY(v, 0), w: m.w * v.s, h: m.h * v.s }) === 0; // 輪は海域の中だけに描く
  return out ? 0 : m.rings.reduce((c, r) => c + (near < r.r * v.s + 3 && far > r.r * v.s - 3 ? RING_CROSS : far <= r.r * v.s && r.kind === 'see' ? RING_INSIDE : 0), 0);
}

/** 物差し: 100 px に入る 2 km・1 km・500 m の長い方から、下か上の空いている所へ（海域の外 → 海域の中の順に。どこにも無ければ距離の輪の線の上でもよい） */
function placeScale(m: ChartModel, v: ChartView, p: Placer): ChartPlan['scale'] {
  for (const y of [chartY(v, 0), chartY(v, m.h)]) p.boxes.push({ x: 0, y: y - 2, w: v.pw, h: 4 });
  for (const l of m.lands) p.boxes.push(...shoreBoxes(m, v, l, 'mouth')); // 水道の口の岸の線にもかけない
  for (const b of p.boxes) {
    b.x -= 5;
    b.w += 10;
    b.y -= 2;
    b.h += 4;
  }
  for (const [len, k] of [[2000, 1], [1000, 1], [500, 1], [2000, 0], [1000, 0], [500, 0]] as const) {
    if (len * v.s > 100) continue;
    const w = len * v.s + titleEm(scaleText(len)) * 16 + 6;
    const list: ChartBox[] = [];
    for (const y of [v.ph - 26, 8, chartY(v, m.h) - 28, chartY(v, 0) + 8]) for (let i = 0; i <= 12; i++) list.push({ x: 10 + ((v.pw - 20 - w) * i) / 12, y, w, h: 18 });
    const q = p.best(list, (b) => k * ringCost(m, v, b));
    if (q.cost <= 10) return { ...q.b, m: len };
  }
  return null;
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
  // 名より先に、水路と浅瀬の場所を取る（守る物と避ける物が名の下に隠れない）
  for (const l of m.lanes) {
    const w = Math.max(9, l.w * v.s) + 2;
    const [x0, y0, x1, y1] = [chartX(v, l.x0), chartY(v, l.y0), chartX(v, l.x1), chartY(v, l.y1)];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / w));
    for (let i = 0; i < n; i++) p.boxes.push({ x: x0 + ((x1 - x0) * (i + 0.5)) / n - w / 2, y: y0 + ((y1 - y0) * (i + 0.5)) / n - w / 2, w, h: w });
  }
  for (const q of m.shoals) p.boxes.push({ x: chartX(v, q.x), y: chartY(v, q.y), w: q.w * v.s, h: q.h * v.s, k: SHOAL_WEIGHT });
  for (const e of m.enemies) {
    if (!e.anchored) continue;
    const at = chartEdge(m, e.from, e.deg);
    p.boxes.push({ x: chartX(v, e.from.x + (at.x - e.from.x) * ANCHOR_AT) - 16, y: chartY(v, e.from.y + (at.y - e.from.y) * ANCHOR_AT) - 16, w: 32, h: 32 });
  }
  p.put({ text: words.home, px: 17, color: CHART_COLOR.home, bold: true, must: true }, (w) => around(hx, hy, hr + 5, w, 18));
  p.put({ text: words.start, px: 17, color: CHART_COLOR.own, bold: true, must: true }, (w) => around(sx, sy, 15, w, 18));
  for (const k of m.marks) if (k.text) p.put({ text: k.text, px: 16, color: k.kind === 'wreck' ? CHART_COLOR.land : CHART_COLOR.home, bold: false, must: true }, (w) => around(chartX(v, k.x), chartY(v, k.y), 13, w, 17));
  // 北の印は名の後（右上 → 左上 → 右下 → 左下の空いている隅。枠の縁まで広がる岬の上は避ける）
  const capes = m.lands.flatMap((l) => shoreBoxes(m, v, l, 'cape'));
  const north = p.best([[v.pw - 36, 7], [6, 7], [v.pw - 36, v.ph - 43], [6, v.ph - 43]].map(([x, y]) => ({ x: x!, y: y!, w: 30, h: 36 })), (b) => ringCost(m, v, b) + capes.reduce((c, q) => c + overlap(b, q), 0)).b;
  p.boxes.push(north);
  if (m.lanes.length > 0) {
    p.put({ text: m.laneText, px: 16, color: CHART_COLOR.home, bold: false, must: false }, (w) => m.lanes.flatMap((l) => around(chartX(v, (l.x0 + l.x1) / 2), chartY(v, (l.y0 + l.y1) / 2), 14, w, 17)));
  }
  placeLands(m, v, p);
  const northAt = { x: north.x + 4, y: north.y + 1, w: 22, h: 32 };
  return { labels: p.labels, arrows, north: northAt, northText: words.north, scale: placeScale(m, v, p), over: p.over };
}
