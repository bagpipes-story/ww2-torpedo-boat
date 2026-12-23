// 出撃準備の海図の陸（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: 岸の線・水際の線 3 本・塗り・等高線 4 本・明るい岸。
// 岸のふぞろいは陸の側へだけ＝海が data より広く見えない。陸の切れ目の岸は、枠の縁へ広がる岬の形に曲げる（真っ直ぐな柱に見えないように。jp_03 の屋我地島・us_04 の水道の口）。
// 乱数は絵だけの SeededRng（種は任務の id から＝同じ任務はいつも同じ絵）。
import { SeededRng } from '../core/rng';
import type { ChartLand, ChartModel, ChartPoint } from '../ui/briefing-chart-model';
import { capeSpread, chartY, type ChartView } from '../ui/briefing-chart-frame';

type Ctx = CanvasRenderingContext2D;
/** 岸の線の点の間 px・ふぞろいの幅 px・切れ目の角の丸み px */
const COAST_STEP = 4;
const COAST_AMP = 9;
const COAST_ROUND = 22;
/** 切れ目の岸（枠の縁へ広がる側）のふぞろいの幅 px */
const FLANK_AMP = 7;
/** 枠の外まで描く余り px */
const FAR = 8;

/** 続きの岸 1 本。cape = 両側が切れ目（枠の中で終わる陸） */
interface Coast {
  pts: ChartPoint[];
  cape: boolean;
}

/** 0〜1 のなめらかな揺れ（7 点ごとの乱数の間を滑らかに） */
function sway(r: SeededRng): () => number {
  let a = r.next();
  let b = r.next();
  let i = 0;
  return () => {
    if (i > 0 && i % 7 === 0) {
      a = b;
      b = r.next();
    }
    const t = (i++ % 7) / 7;
    return a + (b - a) * t * t * (3 - 2 * t);
  };
}

/** 切れ目の岸: 端 p から枠の縁（y = far）まで、out の側へ reach px 広がりながら */
function flank(p: ChartPoint, far: number, out: number, reach: number, r: SeededRng): ChartPoint[] {
  const wave = sway(r);
  const depth = Math.abs(far - p.y);
  const n = Math.max(2, Math.round(depth / COAST_STEP));
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n;
    return { x: p.x + out * (reach * t ** 1.5 + (wave() * FLANK_AMP + r.next() * 1.2) * Math.min(1, t * 4)), y: p.y + (far - p.y) * t };
  });
}

/** 岸の線（切れ目ごとの続き。左から右へ）。data の縁は真っ直ぐ＝ふぞろいは陸の側（dir）へだけ */
function coastRuns(m: ChartModel, v: ChartView, land: ChartLand, seed: number): Coast[] {
  const r = new SeededRng(seed);
  const south = land.side === 'south';
  const base = chartY(v, south ? m.h : 0);
  const dir = south ? 1 : -1;
  const far = south ? v.ph + FAR : -FAR;
  const wave = sway(r);
  const out: Coast[] = [];
  let cur: ChartPoint[] = [];
  let cut = false; // 今の続きの左が切れ目か
  const end = (right: boolean): void => {
    if (cur.length > 1) {
      const side = new SeededRng(seed + 60 + out.length);
      const reach = capeSpread(Math.abs(far - base), v, land);
      const l = cut ? flank(cur[0]!, far, -1, reach, side).reverse() : [];
      out.push({ pts: [...l, ...cur, ...(right ? flank(cur[cur.length - 1]!, far, 1, reach, side) : [])], cape: cut && right });
    }
    cur = [];
  };
  for (let x = -12; x <= v.pw + 12; x += COAST_STEP) {
    const sway01 = wave();
    const mx = (x - v.ox) / v.s;
    if (land.gaps.some((g) => mx > g.x0 && mx < g.x1)) {
      end(true);
      cut = true;
      continue;
    }
    let round = 0;
    for (const g of land.gaps) {
      for (const e of [g.x0, g.x1]) {
        const d = Math.abs(mx - e) * v.s;
        if (d < COAST_ROUND) round = Math.max(round, 26 * (1 - Math.sqrt(1 - (1 - d / COAST_ROUND) ** 2)));
      }
    }
    cur.push({ x, y: base + dir * (sway01 * COAST_AMP + r.next() * 1.4 + round) });
  }
  end(false);
  return out;
}

/** 岸を海の側へ o px ずらした線（前後 4 点の向きから。o が負なら陸の側） */
function shifted(ps: readonly ChartPoint[], south: boolean, o: number): ChartPoint[] {
  return ps.map((p, i) => {
    const a = ps[Math.max(0, i - 4)]!;
    const b = ps[Math.min(ps.length - 1, i + 4)]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const k = (south ? o : -o) / d;
    return { x: p.x + (b.y - a.y) * k, y: p.y - (b.x - a.x) * k };
  });
}

function trace(ctx: Ctx, ps: readonly ChartPoint[]): void {
  ctx.beginPath();
  ps.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
}

/** 陸 1 辺: 水際の線 3 本 → 塗り → 等高線 4 本 → 明るい岸 */
export function paintLand(ctx: Ctx, m: ChartModel, v: ChartView, land: ChartLand, seed: number): void {
  const south = land.side === 'south';
  const d = south ? 1 : -1;
  const far = south ? v.ph + FAR : -FAR;
  const base = chartY(v, south ? m.h : 0);
  const z = new SeededRng(seed + 7);
  const p1 = z.next() * 6;
  const p2 = z.next() * 6;
  ctx.lineJoin = 'round';
  for (const { pts, cape } of coastRuns(m, v, land, seed)) {
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    for (const [o, a] of [[3.5, 0.5], [7.5, 0.28], [12.5, 0.14]] as const) {
      trace(ctx, shifted(pts, south, o));
      ctx.strokeStyle = `rgba(150,226,240,${a})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    trace(ctx, pts);
    ctx.lineTo(last.x, far);
    ctx.lineTo(first.x, far);
    ctx.closePath();
    ctx.save();
    const g = ctx.createLinearGradient(0, base, 0, base + d * 70);
    g.addColorStop(0, '#5a5236');
    g.addColorStop(1, '#2f2b1e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();
    const cx = (first.x + last.x) / 2;
    for (let k = 1; k <= 4; k++) {
      if (cape) {
        // 岬: 岸の形のまま、枠の縁の真ん中へ小さくした線
        const q = 1 - k * 0.17;
        trace(ctx, pts.map((p, i) => ({ x: cx + (p.x - cx) * q + 2 * Math.sin(i * 0.3 + p1), y: far + (p.y - far) * q + 1.5 * Math.sin(i * 0.23 + p2 + k) })));
      } else {
        ctx.beginPath();
        for (let x = -8; x <= v.pw + 8; x += 8) {
          const y = base + d * (8 + k * 9 + (3 + k * 1.6) * Math.sin(x * 0.021 + p1 + k * 0.5) + 3 * Math.sin(x * 0.053 + p2 + k));
          if (x > -8) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
      }
      ctx.strokeStyle = `rgba(226,204,150,${0.2 - k * 0.025})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
    trace(ctx, pts);
    ctx.strokeStyle = '#e2cf9a';
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
}
