// 陸の絵の値の格子（v0.13.17。Phaser に依らない）: x は周期で続き d（岸から奥へ）は端で止まる双線形の格子と、符号の変わる所からの本当の距離への解き直し。
import { lerp } from './land-noise';

export class LandGrid {
  readonly v: Float32Array;
  /** x の節の間隔 m（岸の 1 周がちょうど割り切れる。step とのちがいは 0.1% まで） */
  readonly stepX: number;
  constructor(readonly nx: number, readonly nd: number, readonly step: number, readonly d0: number, period = nx * step) {
    this.v = new Float32Array(nx * nd);
    this.stepX = period / nx;
  }
  at(x: number, d: number): number {
    const u = x / this.stepX, w = Math.max(0, Math.min(this.nd - 1.001, (d - this.d0) / this.step));
    const i = Math.floor(u), j = Math.floor(w);
    const a = u - i, b = w - j, n = this.nx;
    const i0 = ((i % n) + n) % n, i1 = i0 + 1 === n ? 0 : i0 + 1;
    const r0 = j * n, r1 = r0 + n, V = this.v;
    return lerp(lerp(V[r0 + i0]!, V[r0 + i1]!, a), lerp(V[r1 + i0]!, V[r1 + i1]!, a), b);
  }
}

/** g の値（陸が正の目安）を、符号の変わる所からの距離 m に（近い点を 4 回の走査で広げる）。数行ごとに yield */
export function* solveDistance(g: LandGrid): Generator<void> {
  const { nx, nd, v, step } = g;
  const N = nx * nd;
  const px = new Float32Array(N).fill(1e6), py = new Float32Array(N).fill(1e6);
  for (let j = 1; j < nd - 1; j++) {
    for (let i = 0; i < nx; i++) {
      const o = j * nx + i, l = i > 0 ? o - 1 : o + nx - 1, r = i < nx - 1 ? o + 1 : o - nx + 1;
      const s = v[o]! > 0;
      if (v[l]! > 0 === s && v[r]! > 0 === s && v[o - nx]! > 0 === s && v[o + nx]! > 0 === s) continue;
      const gx = (v[r]! - v[l]!) / 2, gy = (v[o + nx]! - v[o - nx]!) / 2;
      const m = Math.max(0.5, gx * gx + gy * gy);
      px[o] = Math.max(-1.2, Math.min(1.2, (-v[o]! * gx) / m));
      py[o] = Math.max(-1.2, Math.min(1.2, (-v[o]! * gy) / m));
    }
    if (j % 24 === 0) yield;
  }
  /** 隣 q の近い点 ＋ (dx, dy) の方が近ければ替える */
  const row = (j: number, dj: number): void => {
    const here = j * nx, up = (j - dj) * nx;
    for (let i = 0; i < nx; i++) {
      const o = here + i, l = i > 0 ? i - 1 : nx - 1, r = i < nx - 1 ? i + 1 : 0;
      let x = px[o]!, y = py[o]!, m = x * x + y * y;
      let ax = px[up + i]!, ay = py[up + i]! - dj, q = ax * ax + ay * ay;
      if (q < m) { x = ax; y = ay; m = q; }
      ax = px[up + l]! - 1; ay = py[up + l]! - dj; q = ax * ax + ay * ay;
      if (q < m) { x = ax; y = ay; m = q; }
      ax = px[up + r]! + 1; ay = py[up + r]! - dj; q = ax * ax + ay * ay;
      if (q < m) { x = ax; y = ay; m = q; }
      ax = px[here + l]! - 1; ay = py[here + l]!; q = ax * ax + ay * ay;
      if (q < m) { x = ax; y = ay; }
      px[o] = x; py[o] = y;
    }
    for (let i = nx - 1; i >= 0; i--) {
      const o = here + i, r = here + (i < nx - 1 ? i + 1 : 0);
      const ax = px[r]! + 1, ay = py[r]!;
      if (ax * ax + ay * ay < px[o]! * px[o]! + py[o]! * py[o]!) { px[o] = ax; py[o] = ay; }
    }
  };
  for (let j = 1; j < nd; j++) { row(j, 1); if (j % 8 === 0) yield; }
  for (let j = nd - 2; j >= 0; j--) { row(j, -1); if (j % 8 === 0) yield; }
  for (let o = 0; o < N; o++) {
    v[o] = (v[o]! > 0 ? 1 : -1) * Math.min(4000, Math.sqrt(px[o]! * px[o]! + py[o]! * py[o]!)) * step;
    if (o % 90000 === 89999) yield;
  }
  yield;
}
