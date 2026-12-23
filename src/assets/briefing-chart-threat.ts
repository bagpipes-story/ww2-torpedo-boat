// 出撃準備の海図の敵（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: 「敵」の行の 8 方位だけを、海域の縁の赤いにじみと矢じり 3 つで。艦の位置・数・航路は描かない（停泊は 1 方位ぶんの扇と錨）。
import type { ChartModel } from '../ui/briefing-chart-model';
import { chartEdge, chartX, chartY, homeRadius, type ChartView } from '../ui/briefing-chart-frame';
import { ANCHOR_AT, CHART_COLOR, type ChartPlan } from '../ui/briefing-chart-plan';
import { clipArea } from './briefing-chart-marks';
import { rgba } from './poster-scene';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 停泊の扇を重ねる数と 1 枚の濃さ */
const ANCHORAGE_STEPS = 26;
const ANCHORAGE_A = 0.018;

/** 停泊の扇（文の 1 方位ぶん ± 22.5°）と錨。縁の線は引かない＝縁の溶けた赤い明るみ（巡航の輪の赤い破線と混ざらない） */
function paintAnchorage(ctx: Ctx, m: ChartModel, v: ChartView, e: ChartModel['enemies'][number]): void {
  const edge = chartEdge(m, e.from, e.deg);
  const x = chartX(v, e.from.x);
  const y = chartY(v, e.from.y);
  const r = Math.hypot(edge.x - e.from.x, edge.y - e.from.y) * v.s;
  const a = ((e.deg - 90) * Math.PI) / 180;
  const half = Math.PI / 8;
  ctx.save();
  clipArea(ctx, m, v);
  // 細い扇から広い扇へ重ねて、両脇を溶かす（内と外の縁は色の段で溶かす）
  const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.12);
  g.addColorStop(0, rgba(CHART_COLOR.warn, 0));
  g.addColorStop(0.3, rgba(CHART_COLOR.warn, ANCHORAGE_A));
  g.addColorStop(0.75, rgba(CHART_COLOR.warn, ANCHORAGE_A));
  g.addColorStop(1, rgba(CHART_COLOR.warn, 0));
  ctx.fillStyle = g;
  for (let i = 1; i <= ANCHORAGE_STEPS; i++) {
    const q = half * (0.4 + (0.72 * i) / ANCHORAGE_STEPS);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r * 1.12, a - q, a + q);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const cx = x + Math.cos(a) * r * ANCHOR_AT;
  const cy = y + Math.sin(a) * r * ANCHOR_AT;
  ctx.strokeStyle = rgba(CHART_COLOR.warn, 1);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - 8, 2.6, 0, TAU);
  ctx.moveTo(cx, cy - 5);
  ctx.lineTo(cx, cy + 9);
  ctx.moveTo(cx - 5, cy - 1.5);
  ctx.lineTo(cx + 5, cy - 1.5);
  ctx.moveTo(cx - 9, cy + 2.5);
  ctx.quadraticCurveTo(cx - 6.5, cy + 9, cx, cy + 9);
  ctx.quadraticCurveTo(cx + 6.5, cy + 9, cx + 9, cy + 2.5);
  ctx.stroke();
}

/** 敵の来る向き: 縁の赤いにじみと矢じり 3 つ。にじみは帰投の輪・自艇・その名の上には乗せない */
export function paintChartEnemy(ctx: Ctx, m: ChartModel, v: ChartView, p: ChartPlan): void {
  const spot = (x: number, y: number, r: number, inner: number, stops: readonly (readonly [number, string])[]): void => {
    const g = ctx.createRadialGradient(x, y, inner, x, y, r);
    for (const [t, c] of stops) g.addColorStop(t, c);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  ctx.save();
  for (const a of p.arrows) spot(a.x, a.y, Math.min(110, v.pw * 0.3), 0, [[0, rgba(CHART_COLOR.warn, 0.5)], [0.5, rgba(CHART_COLOR.warn, 0.17)], [1, rgba(CHART_COLOR.warn, 0)]]);
  ctx.globalCompositeOperation = 'destination-out';
  const hole = (x: number, y: number, r: number): void => spot(x, y, r, r * 0.55, [[0, 'rgba(0,0,0,0.9)'], [1, 'rgba(0,0,0,0)']]);
  hole(chartX(v, m.home.x), chartY(v, m.home.y), homeRadius(m, v) + 14);
  hole(chartX(v, m.start.x), chartY(v, m.start.y), 28);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 10;
  for (const l of p.labels) if (l.bold) ctx.fillRect(l.x + 3, l.y + 3, l.w - 6, l.h - 6);
  ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'source-over';
  for (const a of p.arrows) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(((a.deg + 180) * Math.PI) / 180);
    ctx.lineJoin = 'miter';
    for (let i = 0; i < 3; i++) {
      const y = 2 - i * 14;
      const w = 13 - i * 1.5;
      ctx.beginPath();
      ctx.moveTo(-w, y);
      ctx.lineTo(0, y - 11);
      ctx.lineTo(w, y);
      ctx.lineTo(w, y - 6.5);
      ctx.lineTo(0, y - 17.5);
      ctx.lineTo(-w, y - 6.5);
      ctx.closePath();
      ctx.fillStyle = rgba(CHART_COLOR.warn, 0.5 + 0.25 * i);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,6,4,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const e of m.enemies) if (e.anchored) paintAnchorage(ctx, m, v, e);
  ctx.restore();
}
