// 畑の地割り（v0.13.17。値は config/land-field-config。Phaser に依らない）: 岸に沿う帯を幅の違う区画に切り、座標をゆるく曲げる（まっすぐな格子に見えない）。区画の番号・一番近い境までの距離・小道は、
// 地の絵（land-veg-* の floor）と生け垣の置き方（passes）が同じ物を読む。
import type { LandFieldSpec } from '../config/land-field-config';
import { SeededRng } from '../core/rng';
import type { LandBrush } from './land-brush';
import { lerp, Noise2, smooth } from './land-noise';
import type { LandShore } from './land-source';

export const LANE_HALF_M = 4;
export interface FieldHit { cell: number; border: number; lane: number; kind: number; /** 区画の左の境からの m */ along: number }

export class FieldMap {
  private readonly rows: number[] = [];
  private readonly cols: { x: Float32Array; kind: Uint8Array; lane: Uint8Array }[] = [];
  private readonly rowLane: boolean[] = [];
  private readonly wx: Noise2;
  private readonly wd: Noise2;
  private readonly wd2: Noise2;
  private readonly P: number;
  readonly hit: FieldHit = { cell: 0, border: 0, lane: 0, kind: 0, along: 0 };
  // 行の中のゆるい値（8 px おき）
  private u = new Float32Array(0);
  private v = new Float32Array(0);

  constructor(readonly spec: LandFieldSpec, shore: LandShore) {
    const { seed, period: P } = shore;
    this.P = P;
    this.wx = new Noise2(seed + 71, P, 520, 260);
    this.wd = new Noise2(seed + 72, P, 640, 700);
    this.wd2 = new Noise2(seed + 73, P, 230, 300);
    const rng = new SeededRng(seed + 75);
    const total = spec.kinds.reduce((s, q) => s + q.share, 0);
    for (let v = -40; v < 1300; v += rng.nextRange(spec.rowM[0], spec.rowM[1])) {
      this.rows.push(v);
      this.rowLane.push(this.rows.length % spec.laneEvery === 0);
      const xs: number[] = [];
      for (let x = rng.nextRange(0, spec.colM[0]); x < P - spec.colM[0] * 0.8; x += rng.nextRange(spec.colM[0], spec.colM[1])) xs.push(x);
      const kind = Uint8Array.from(xs, () => { let t = rng.next() * total; for (let k = 0; k < spec.kinds.length; k++) { t -= spec.kinds[k]!.share; if (t < 0) return k; } return 0; });
      this.cols.push({ x: Float32Array.from(xs), kind, lane: Uint8Array.from(xs, () => (rng.next() < spec.laneShare ? 1 : 0)) });
    }
  }

  private uAt(x: number, d: number): number { return x + 0.22 * d + this.spec.bendM[0] * (this.wx.at(x, d) - 0.5); }
  private vAt(x: number, d: number): number { return d + this.spec.bendM[1] * ((this.wd.at(x, d) - 0.5) + 0.37 * (this.wd2.at(x, d) - 0.5)); }
  /** 1 点の区画（置き方が使う） */
  at(x: number, d: number): FieldHit { return this.locate(this.uAt(x, d), this.vAt(x, d)); }

  private locate(u: number, v: number): FieldHit {
    const h = this.hit, R = this.rows;
    let j = 0;
    while (j + 1 < R.length && R[j + 1]! <= v) j++;
    const c = this.cols[j]!, X = c.x, n = X.length;
    let q = u % this.P;
    if (q < 0) q += this.P;
    let lo = 0, hi = n - 1;
    if (q < X[0]!) lo = n - 1;
    else while (lo < hi) { const m = (lo + hi + 1) >> 1; if (X[m]! <= q) lo = m; else hi = m - 1; }
    const a = X[lo]!, nx = (lo + 1) % n, e = X[nx]!;
    const dl = q >= a ? q - a : q + this.P - a, dr = e > q ? e - q : e + this.P - q;
    const dt = v - R[j]!, db = j + 1 < R.length ? R[j + 1]! - v : 99;
    h.lane = Math.min(this.rowLane[j] ? dt : 99, this.rowLane[j + 1] ? db : 99, c.lane[lo] ? dl : 99, c.lane[nx] ? dr : 99);
    h.border = Math.min(dl, dr, dt, db);
    h.cell = j * 211 + lo; h.kind = c.kind[lo]!; h.along = dl;
    return h;
  }

  /** 行の用意（land-ground が行ごとに呼ぶ。8 px おきに曲がりを求める） */
  row(x0: number, d: number, w: number, inv: number): void {
    const n = (w >> 3) + 2;
    if (this.u.length < n) { this.u = new Float32Array(n); this.v = new Float32Array(n); }
    for (let k = 0; k < n; k++) { const x = x0 + (k * 8 + 0.5) * inv; this.u[k] = this.uAt(x, d); this.v[k] = this.vAt(x, d); }
  }

  /** 画素 b.i の畑の色と明るさ（行は row で用意した物） */
  paint(b: LandBrush): void {
    const { gr, bu, T, e, i, pal: G } = b;
    const k = i >> 3, t = (i & 7) / 8;
    const u = lerp(this.u[k]!, this.u[k + 1]!, t), v = lerp(this.v[k]!, this.v[k + 1]!, t);
    const h = this.locate(u, v);
    const F = this.spec.kinds[h.kind]!;
    b.set(F.a);
    b.mix(F.b, F.rowM > 0 ? 0.5 + 0.5 * Math.sin(((h.cell % 2 ? h.along : v) * 6.283) / F.rowM) : smooth(0.3, 0.7, T + gr * 0.3));
    const tone = 0.93 + 0.14 * (((h.cell * 2654435761) >>> 0) / 4294967296);
    b.r *= tone; b.g *= tone; b.b *= tone;
    b.lit = 1 + bu * 0.1;
    b.mix(G.grassB, 0.45 * (1 - smooth(3, 9, h.border + gr * 2)));
    b.mix(G.lane, 1 - smooth(LANE_HALF_M - 1.4, LANE_HALF_M, h.lane + gr * 0.8));
    if (b.river < 9) b.mix(G.floodEdge, 1 - smooth(2, 9, b.river)); // 川の土手
  }
}
