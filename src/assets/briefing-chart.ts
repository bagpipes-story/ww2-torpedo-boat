// 出撃準備の海図の下地（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: 夜の海・1 km の升（任務の海の升と同じ考え）・海域の枠・浅瀬・目盛り（陸は briefing-chart-land）。
// 乱数は絵だけの SeededRng（種は任務の id から＝同じ任務はいつも同じ絵）。
import { SeededRng } from '../core/rng';
import type { ChartModel } from '../ui/briefing-chart-model';
import { chartX, chartY, type ChartView } from '../ui/briefing-chart-frame';
import { CHART_COLOR } from '../ui/briefing-chart-plan';
import { paintLand } from './briefing-chart-land';
import { rgba } from './poster-scene';

type Ctx = CanvasRenderingContext2D;
/** 目盛りと升を引く範囲（海域の外まで） */
const GRID_OVER = 20;

/** 任務の id から絵の種（ゲームの乱数の系列とは別） */
export function chartArtSeed(id: string): number {
  let a = 7;
  for (let i = 0; i < id.length; i++) a = (Math.imul(a, 31) + id.charCodeAt(i)) >>> 0;
  return a;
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
