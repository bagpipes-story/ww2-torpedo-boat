// 出撃準備の海図の印（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: 自分の側（水路・味方・帰投の輪・自艇・名・北・物差し）と距離の輪。別々のテクスチャ＝輪は自艇から開く（敵は briefing-chart-threat）。
// 置き場は ui/briefing-chart-plan が決めた物を読むだけ。
import type { ChartMark, ChartModel } from '../ui/briefing-chart-model';
import { chartX, chartY, homeRadius, type ChartView } from '../ui/briefing-chart-frame';
import { CHART_COLOR, scaleText, type ChartPlan } from '../ui/briefing-chart-plan';
import { rgba } from './poster-scene';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CHART_FONT = 'Menlo, Consolas, monospace';
const SEA_INK = '#0a2436';
const SHIP_FILL = '#8fc8ff';
const HALO = 'rgba(5,18,28,0.82)';

/** 上から見た艇（艇首 = deg・長さ len） */
function hull(ctx: Ctx, x: number, y: number, deg: number, len: number, fill: string, edge: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.beginPath();
  ctx.moveTo(0, -len / 2);
  ctx.bezierCurveTo(len * 0.17, -len * 0.3, len * 0.19, -len * 0.05, len * 0.16, len / 2);
  ctx.lineTo(-len * 0.16, len / 2);
  ctx.bezierCurveTo(-len * 0.19, -len * 0.05, -len * 0.17, -len * 0.3, 0, -len / 2);
  ctx.closePath();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = edge;
  ctx.fillRect(-len * 0.07, -len * 0.08, len * 0.14, len * 0.22);
  ctx.restore();
}

/** 縁取りのある字（背が何でも読める） */
function haloText(ctx: Ctx, text: string, x: number, y: number, halo: string): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = halo;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

/** 掃海された水路（縁と中身の 2 度塗り） */
function paintLanes(ctx: Ctx, m: ChartModel, v: ChartView): void {
  if (m.lanes.length === 0) return;
  const w = Math.max(9, m.lanes[0]!.w * v.s);
  for (const [color, width] of [[rgba(CHART_COLOR.home, 0.85), w + 2.4], ['#2f7d96', w]] as const) {
    ctx.beginPath();
    for (const l of m.lanes) {
      ctx.moveTo(chartX(v, l.x0), chartY(v, l.y0));
      ctx.lineTo(chartX(v, l.x1), chartY(v, l.y1));
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** 味方と目印の 1 つ */
function paintMark(ctx: Ctx, k: ChartMark, x: number, y: number): void {
  const blue = rgba(CHART_COLOR.home, 1);
  switch (k.kind) {
    case 'ally': hull(ctx, x, y, 60, 28, SHIP_FILL, SEA_INK); break;
    case 'transport': hull(ctx, x, y, 135, 26, SHIP_FILL, SEA_INK); break;
    case 'squad': hull(ctx, x, y, 90, 13, SHIP_FILL, SEA_INK); break;
    case 'wreck':
      for (const [width, color] of [[5, SEA_INK], [2, '#e8dcb4']] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x - 10, y);
        ctx.lineTo(x + 10, y);
        for (const q of [-5, 0, 5]) {
          const h = q === 0 ? 7 : 4;
          ctx.moveTo(x + q, y - h);
          ctx.lineTo(x + q, y + h);
        }
        ctx.stroke();
      }
      break;
    case 'cave':
      ctx.fillStyle = '#0a1622';
      ctx.strokeStyle = blue;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 7);
      ctx.lineTo(x - 9, y);
      ctx.arc(x, y, 9, Math.PI, 0);
      ctx.lineTo(x + 9, y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'cover':
      ctx.strokeStyle = blue;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    case 'beach': // 浜へ下る矢印 3 本
      ctx.strokeStyle = blue;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (const q of [-9, 0, 9]) {
        ctx.moveTo(x + q, y - 15);
        ctx.lineTo(x + q, y - 4);
        ctx.moveTo(x + q - 3, y - 7.5);
        ctx.lineTo(x + q, y - 3.5);
        ctx.lineTo(x + q + 3, y - 7.5);
      }
      ctx.stroke();
      break;
  }
}

/** 北の印と物差し */
function paintKey(ctx: Ctx, v: ChartView, p: ChartPlan): void {
  const n = p.north;
  ctx.fillStyle = rgba(CHART_COLOR.line, 0.95);
  ctx.beginPath();
  ctx.moveTo(n.x + 11, n.y);
  ctx.lineTo(n.x + 17, n.y + 13);
  ctx.lineTo(n.x + 11, n.y + 9.5);
  ctx.lineTo(n.x + 5, n.y + 13);
  ctx.closePath();
  ctx.fill();
  ctx.font = `16px ${CHART_FONT}`;
  ctx.textAlign = 'center';
  haloText(ctx, p.northText, n.x + 11, n.y + 30, HALO);
  const s = p.scale;
  if (!s) return;
  const y = s.y + 13;
  const w = s.m * v.s;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = rgba(CHART_COLOR.line, 0.85);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(s.x, y - 6);
  ctx.lineTo(s.x, y);
  ctx.lineTo(s.x + w, y);
  ctx.lineTo(s.x + w, y - 6);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = rgba(CHART_COLOR.line, 0.9);
  haloText(ctx, scaleText(s.m), s.x + w + 6, y + 1, 'rgba(5,18,28,0.7)');
}

/** 自分の側の印と名 */
export function paintChartOwn(ctx: Ctx, m: ChartModel, v: ChartView, p: ChartPlan): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.textBaseline = 'alphabetic';
  paintLanes(ctx, m, v);
  for (const k of m.marks) if (k.kind !== 'cave') paintMark(ctx, k, chartX(v, k.x), chartY(v, k.y));
  const hx = chartX(v, m.home.x);
  const hy = chartY(v, m.home.y);
  const r = homeRadius(m, v);
  const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 2.4);
  g.addColorStop(0, rgba(CHART_COLOR.home, 0.5));
  g.addColorStop(0.45, rgba(CHART_COLOR.home, 0.24));
  g.addColorStop(1, rgba(CHART_COLOR.home, 0));
  ctx.fillStyle = g;
  ctx.fillRect(hx - r * 2.4, hy - r * 2.4, r * 4.8, r * 4.8);
  ctx.strokeStyle = '#a9d6ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, TAU);
  ctx.stroke();
  for (const k of m.marks) if (k.kind === 'cave') paintMark(ctx, k, chartX(v, k.x), chartY(v, k.y)); // 帰投の輪の中の壕も見えるように、輪の後
  hull(ctx, chartX(v, m.start.x), chartY(v, m.start.y), m.start.deg, 26, '#f4f9ff', '#071a28');
  ctx.textAlign = 'left';
  for (const l of p.labels) {
    ctx.font = `${l.bold ? 'bold ' : ''}${l.px}px ${CHART_FONT}`;
    ctx.fillStyle = rgba(l.color, 1);
    haloText(ctx, l.text, l.x + 1, l.y + l.h / 2 + l.px * 0.36, l.color === CHART_COLOR.land ? 'rgba(24,20,10,0.7)' : HALO);
  }
  paintKey(ctx, v, p);
  ctx.restore();
}

/** 海域の内だけに描く */
export function clipArea(ctx: Ctx, m: ChartModel, v: ChartView): void {
  ctx.beginPath();
  ctx.rect(chartX(v, 0), chartY(v, 0), m.w * v.s, m.h * v.s);
  ctx.clip();
}

/** 距離の輪（計器の 3 本の棒と同じ色・同じ数）: 見える = 青い明るみ、静音で見つかる = 琥珀の点線、巡航で見つかる = 赤い破線 */
export function paintChartRings(ctx: Ctx, m: ChartModel, v: ChartView): void {
  const x = chartX(v, m.start.x);
  const y = chartY(v, m.start.y);
  ctx.save();
  clipArea(ctx, m, v);
  for (const q of m.rings) {
    const r = q.r * v.s;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (q.kind === 'see') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(CHART_COLOR.see, 0.3));
      g.addColorStop(0.7, rgba(CHART_COLOR.see, 0.13));
      g.addColorStop(1, rgba(CHART_COLOR.see, 0.22));
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.setLineDash(q.kind === 'see' ? [] : q.kind === 'quiet' ? [2, 4] : [8, 5]);
    ctx.strokeStyle = rgba(CHART_COLOR[q.kind], 0.95);
    ctx.lineWidth = q.kind === 'quiet' ? 2 : 1.8;
    ctx.stroke();
  }
  ctx.restore();
}
