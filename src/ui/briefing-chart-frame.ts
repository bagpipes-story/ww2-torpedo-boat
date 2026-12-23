// 出撃準備の海図の枠と海域の合わせ方（v0.13.5。純粋な関数・1 回だけ）: 海域を枠に収める縮尺と左上、論理 px への換算、帰投の輪の半径、敵の来る縁と角、枠の縁まで広がる岬の四角。絵（assets/briefing-chart*）と置き方（briefing-chart-plan）が同じ値を読む。
// 自艇が敵の来る角のすぐそばから出る任務（jp_02）は、角の側の余白を広げる＝矢じりを自艇の向こう側（海域の外）に置いても枠に入る。
import type { ChartEnemy, ChartLand, ChartModel, ChartPoint } from './briefing-chart-model';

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

/** 陸のある側・海の側・左右の余白 px */
const LAND_PAD = 34;
const SEA_PAD = 12;
const SIDE_PAD = 10;
/** 自艇が敵の来る角からこの px の内なら、矢じりは自艇の向こう側へ（NEAR）。自艇から矢じりの尾まで（OUT）と、その側の枠の縁まで（ROOM） */
const CORNER_NEAR = 80;
export const CORNER_OUT = 60;
const CORNER_ROOM = 60;

export const chartX = (v: ChartView, x: number): number => v.ox + x * v.s;
export const chartY = (v: ChartView, y: number): number => v.oy + y * v.s;
/** 帰投の輪の半径 px（壕の口が輪の中にある任務は、壕の印が見える大きさ） */
export const homeRadius = (m: ChartModel, v: ChartView): number => Math.max(m.marks.some((k) => k.kind === 'cave' && Math.hypot(k.x - m.home.x, k.y - m.home.y) * v.s < 12) ? 16 : 11, m.home.r * v.s);

/** 敵の来る角（海域の中心から見た斜めの方角）の点 */
const cornerOf = (m: ChartModel, deg: number): ChartPoint => ({ x: deg < 180 ? m.w : 0, y: deg > 90 && deg < 270 ? m.h : 0 });
/** 自艇がその角のすぐそばか */
export function cornerBlocked(m: ChartModel, e: ChartEnemy, s: number): boolean {
  const c = cornerOf(m, e.deg);
  return e.corner && !e.anchored && Math.hypot(m.start.x - c.x, m.start.y - c.y) * s < CORNER_NEAR;
}

/** 海域を枠に収める（余りは陸の側へ多めに。角のすぐそばから出る自艇の向こうに矢じりが入る余白も） */
export function chartView(m: ChartModel, pw: number, ph: number): ChartView {
  const north = m.lands.some((l) => l.side === 'north');
  const south = m.lands.some((l) => l.side === 'south');
  let [left, right] = [SIDE_PAD, SIDE_PAD];
  let [top, bottom] = [north ? LAND_PAD : SEA_PAD, south ? LAND_PAD : SEA_PAD];
  const fit = (): number => Math.min((pw - left - right) / m.w, (ph - top - bottom) / m.h);
  const s0 = fit();
  for (const e of m.enemies) {
    if (!cornerBlocked(m, e, s0)) continue;
    const c = cornerOf(m, e.deg);
    const [px, py] = [CORNER_ROOM - Math.abs(m.start.x - c.x) * s0 * 0.9, CORNER_ROOM - Math.abs(m.start.y - c.y) * s0 * 0.9];
    if (c.x > 0) right = Math.max(right, px);
    else left = Math.max(left, px);
    if (c.y > 0) bottom = Math.max(bottom, py);
    else top = Math.max(top, py);
  }
  const s = fit();
  const rest = ph - top - bottom - m.h * s;
  return { pw, ph, s, ox: left + (pw - left - right - m.w * s) / 2, oy: top + rest * (north === south ? 0.5 : north ? 0.62 : 0.38) };
}

/** 切れ目の岸が枠の縁へ広がる幅 px（陸の奥行きの半分・狭い切れ目は幅の 0.14 倍まで＝水道の口を塞がない。絵と名の置き場が同じ値を読む） */
export function capeSpread(depth: number, v: ChartView, land: ChartLand): number {
  return Math.min(depth * 0.5, ...land.gaps.map((g) => (g.x1 - g.x0) * v.s * 0.14));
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

/** 両側が切れ目の陸（岬。kind = 'cape'）か、両側が陸の切れ目（水道の口。'mouth'）の四角 */
export function shoreBoxes(m: ChartModel, v: ChartView, l: ChartLand, kind: 'cape' | 'mouth'): ChartBox[] {
  const edge = chartY(v, l.side === 'south' ? m.h : 0);
  const depth = l.side === 'south' ? v.ph - edge : edge;
  const reach = kind === 'cape' ? capeSpread(depth, v, l) : 4;
  const cuts = l.gaps.flatMap((g) => [g.x0, g.x1]);
  const out: ChartBox[] = [];
  for (let i = kind === 'cape' ? 1 : 0; i + 1 < cuts.length; i += 2) {
    const [a, b] = [cuts[i]!, cuts[i + 1]!];
    if (a > 0 && b < m.w) out.push({ x: chartX(v, a) - reach, y: l.side === 'south' ? edge : 0, w: (b - a) * v.s + reach * 2, h: depth });
  }
  return out;
}

/** 2 つの四角の重なりの面積 */
export const overlap = (a: ChartBox, b: ChartBox): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
