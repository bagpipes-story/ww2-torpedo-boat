// 出撃準備の海図の下地（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: 夜の海・1 km の升（任務の海の升と同じ考え）・海域の枠・浅瀬・陸と等高線・目盛り。
// 岸のふぞろいは陸の側へだけ＝海が data より広く見えない。乱数は絵だけの SeededRng（種は任務の id から＝同じ任務はいつも同じ絵）。
import { SeededRng } from '../core/rng';
import type { ChartLand, ChartModel, ChartPoint } from '../ui/briefing-chart-model';
import { CHART_COLOR, chartX, chartY, type ChartView } from '../ui/briefing-chart-plan';
import { rgba } from './poster-scene';

type Ctx = CanvasRenderingContext2D;
/** 岸の線の点の間 px・ふぞろいの幅 px・切れ目の角の丸み px */
const COAST_STEP = 4;
const COAST_AMP = 9;
const COAST_ROUND = 22;
/** 目盛りと升を引く範囲（海域の外まで） */
const GRID_OVER = 20;

/** 任務の id から絵の種（ゲームの乱数の系列とは別） */
export function chartArtSeed(id: string): number {
  let a = 7;
  for (let i = 0; i < id.length; i++) a = (Math.imul(a, 31) + id.charCodeAt(i)) >>> 0;
  return a;
}

/** 岸の線（切れ目ごとの続き）。data の縁は真っ直ぐ＝ふぞろいは陸の側（dir）へだけ */
function coastRuns(m: ChartModel, v: ChartView, land: ChartLand, seed: number): ChartPoint[][] {
  const r = new SeededRng(seed);
  const south = land.side === 'south';
  const base = chartY(v, south ? m.h : 0);
  const dir = south ? 1 : -1;
  const runs: ChartPoint[][] = [];
  let cur: ChartPoint[] = [];
  let a = r.next();
  let b = r.next();
  for (let x = -12, i = 0; x <= v.pw + 12; x += COAST_STEP, i++) {
    if (i % 7 === 0) {
      a = b;
      b = r.next();
    }
    const t = (i % 7) / 7;
    const q = t * t * (3 - 2 * t);
    const mx = (x - v.ox) / v.s;
    if (land.gaps.some((g) => mx > g.x0 && mx < g.x1)) {
      if (cur.length > 1) runs.push(cur);
      cur = [];
      continue;
    }
    let round = 0;
    for (const g of land.gaps) {
      for (const e of [g.x0, g.x1]) {
        const d = Math.abs(mx - e) * v.s;
        if (d < COAST_ROUND) round = Math.max(round, 26 * (1 - Math.sqrt(1 - (1 - d / COAST_ROUND) ** 2)));
      }
    }
    cur.push({ x, y: base + dir * ((a + (b - a) * q) * COAST_AMP + r.next() * 1.4 + round) });
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

function trace(ctx: Ctx, ps: readonly ChartPoint[], dy = 0): void {
  ctx.beginPath();
  ps.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y + dy) : ctx.lineTo(p.x, p.y + dy)));
}

/** 海と灯りと升 */
function paintSeaSheet(ctx: Ctx, m: ChartModel, v: ChartView, grid: number): void {
  const { pw, ph } = v;
  const sea = ctx.createLinearGradient(0, 0, 0, ph);
  sea.addColorStop(0, '#0f3348');
  sea.addColorStop(1, '#0a2436');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, pw, ph);
  // 自艇と帰投の間がいちばん明るい
  const cx = (chartX(v, m.start.x) + chartX(v, m.home.x)) / 2;
  const cy = (chartY(v, m.start.y) + chartY(v, m.home.y)) / 2;
  const pool = ctx.createRadialGradient(cx, cy, 0, cx, cy, pw * 0.72);
  pool.addColorStop(0, 'rgba(88,160,190,0.30)');
  pool.addColorStop(1, 'rgba(88,160,190,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, pw, ph);
  ctx.strokeStyle = rgba(CHART_COLOR.line, 0.1);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -GRID_OVER * grid; x <= m.w + GRID_OVER * grid; x += grid) {
    const q = Math.round(chartX(v, x)) + 0.5;
    if (q <= 0 || q >= pw) continue;
    ctx.moveTo(q, 0);
    ctx.lineTo(q, ph);
  }
  for (let y = -GRID_OVER * grid; y <= m.h + GRID_OVER * grid; y += grid) {
    const q = Math.round(chartY(v, y)) + 0.5;
    if (q <= 0 || q >= ph) continue;
    ctx.moveTo(0, q);
    ctx.lineTo(pw, q);
  }
  ctx.stroke();
}

/** 海域の外を落とし、縁を破線で */
function paintLimit(ctx: Ctx, m: ChartModel, v: ChartView): void {
  const l = chartX(v, 0);
  const r = chartX(v, m.w);
  const t = chartY(v, 0);
  const b = chartY(v, m.h);
  ctx.fillStyle = 'rgba(3,10,18,0.46)';
  ctx.fillRect(0, 0, l, v.ph);
  ctx.fillRect(r, 0, v.pw - r, v.ph);
  if (!m.lands.some((q) => q.side === 'north')) ctx.fillRect(l, 0, r - l, t);
  if (!m.lands.some((q) => q.side === 'south')) ctx.fillRect(l, b, r - l, v.ph - b);
  ctx.strokeStyle = rgba(CHART_COLOR.line, 0.34);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([7, 4]);
  ctx.strokeRect(l, t, r - l, b - t);
  ctx.setLineDash([]);
}

/** 浅瀬 1 つ: 淡い緑の面・点線の縁・暗岩の十字 */
function paintShoal(ctx: Ctx, v: ChartView, s: ChartModel['shoals'][number], seed: number): void {
  const x0 = chartX(v, s.x);
  const y0 = chartY(v, s.y);
  const w = s.w * v.s;
  const h = s.h * v.s;
  const outline = (grow: number): void => {
    const z = new SeededRng(seed + 20);
    let a = z.next();
    let c = z.next();
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      if (i % 4 === 0) {
        a = c;
        c = z.next();
      }
      const th = (i / 48) * Math.PI * 2;
      const co = Math.cos(th);
      const si = Math.sin(th);
      const e = (Math.abs(co) ** 5 + Math.abs(si) ** 5) ** -0.2; // 角の丸い四角
      const g = grow + (a + (c - a) * ((i % 4) / 4)) * 2.5;
      const x = x0 + w / 2 + co * e * (w / 2 + g);
      const y = y0 + h / 2 + si * e * (h / 2 + g);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  outline(2);
  ctx.fillStyle = 'rgba(120,214,196,0.20)';
  ctx.fill();
  outline(-Math.min(4, h * 0.2));
  ctx.fillStyle = 'rgba(150,232,210,0.16)';
  ctx.fill();
  outline(2);
  ctx.setLineDash([1.5, 3.2]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(170,238,220,0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  const r = new SeededRng(seed);
  const n = Math.max(3, Math.min(18, Math.round((w * h) / 190)));
  ctx.strokeStyle = 'rgba(190,240,226,0.72)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.3 + 0.4 * r.next()) / n) * w;
    const y = y0 + 4 + r.next() * Math.max(1, h - 8);
    ctx.moveTo(x - 2.4, y);
    ctx.lineTo(x + 2.4, y);
    ctx.moveTo(x, y - 2.4);
    ctx.lineTo(x, y + 2.4);
  }
  ctx.stroke();
}

/** 陸 1 辺: 水際の線 3 本 → 塗り → 等高線 4 本 → 明るい岸 */
function paintLand(ctx: Ctx, m: ChartModel, v: ChartView, land: ChartLand, seed: number): void {
  const south = land.side === 'south';
  const d = south ? 1 : -1;
  const far = south ? v.ph + 8 : -8;
  const base = chartY(v, south ? m.h : 0);
  const z = new SeededRng(seed + 7);
  const p1 = z.next() * 6;
  const p2 = z.next() * 6;
  for (const run of coastRuns(m, v, land, seed)) {
    for (const [o, a] of [[3.5, 0.5], [7.5, 0.28], [12.5, 0.14]] as const) {
      trace(ctx, run, -d * o);
      ctx.strokeStyle = `rgba(150,226,240,${a})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    trace(ctx, run);
    ctx.lineTo(run[run.length - 1]!.x, far);
    ctx.lineTo(run[0]!.x, far);
    ctx.closePath();
    ctx.save();
    const g = ctx.createLinearGradient(0, base, 0, base + d * 70);
    g.addColorStop(0, '#5a5236');
    g.addColorStop(1, '#2f2b1e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();
    for (let k = 1; k <= 4; k++) {
      ctx.beginPath();
      for (let x = -8; x <= v.pw + 8; x += 8) {
        const y = base + d * (8 + k * 9 + (3 + k * 1.6) * Math.sin(x * 0.021 + p1 + k * 0.5) + 3 * Math.sin(x * 0.053 + p2 + k));
        if (x > -8) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = `rgba(226,204,150,${0.2 - k * 0.025})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
    trace(ctx, run);
    ctx.strokeStyle = '#e2cf9a';
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/** 四隅の暗さと縁の目盛り */
function paintFrame(ctx: Ctx, v: ChartView, grid: number): void {
  const { pw, ph } = v;
  const g = ctx.createRadialGradient(pw / 2, ph / 2, Math.min(pw, ph) * 0.35, pw / 2, ph / 2, Math.hypot(pw, ph) * 0.56);
  g.addColorStop(0, 'rgba(2,8,14,0)');
  g.addColorStop(1, 'rgba(2,8,14,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, pw, ph);
  ctx.strokeStyle = rgba(CHART_COLOR.line, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -40; i < 80; i++) {
    const k = i % 2 === 0 ? 6 : 3.5;
    const x = chartX(v, (i * grid) / 2);
    const y = chartY(v, (i * grid) / 2);
    if (x > 2 && x < pw - 2) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, k);
      ctx.moveTo(x, ph);
      ctx.lineTo(x, ph - k);
    }
    if (y > 2 && y < ph - 2) {
      ctx.moveTo(0, y);
      ctx.lineTo(k, y);
      ctx.moveTo(pw, y);
      ctx.lineTo(pw - k, y);
    }
  }
  ctx.stroke();
}

/** 海図の下地を 1 回描く（枠 v.pw × v.ph の論理 px） */
export function paintChartBase(ctx: Ctx, m: ChartModel, v: ChartView, seed: number): void {
  const grid = m.w > 4000 ? 1000 : 500;
  paintSeaSheet(ctx, m, v, grid);
  paintLimit(ctx, m, v);
  m.shoals.forEach((s, k) => paintShoal(ctx, v, s, seed + 40 + k));
  for (const l of m.lands) paintLand(ctx, m, v, l, seed + (l.side === 'south' ? 1 : 2));
  paintFrame(ctx, v, grid);
}
