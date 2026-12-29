// 畑の区画（v0.13.17。Phaser に依らない）: 凸の多角形を線で切り分けて、大きさも向きもばらばらの区画に（行と列の格子にしない）。値は config/land-bocage-config。
// 1 点の問いは「どの区画か・一番近い境までの m とその種類・道までの m」。凸だけなので、辺ごとの距離の最小で済む。x は海域の幅で繰り返す。
import { BLOCK_D, type BocageSpec, type ParcelEdge } from '../config/land-bocage-config';
import { SeededRng } from '../core/rng';
import { wrapDx } from './land-noise';

/** 頂点 x, d を順に・l[i] は頂点 i から次への辺の境の番号 */
interface Poly { readonly p: readonly number[]; readonly l: readonly number[] }
const N = (q: Poly): number => q.l.length;
const area = (q: Poly): number => {
  let s = 0;
  for (let i = 0, n = N(q); i < n; i++) { const j = (i + 1) % n; s += q.p[i * 2]! * q.p[j * 2 + 1]! - q.p[j * 2]! * q.p[i * 2 + 1]!; }
  return Math.abs(s) / 2;
};
/** 向き (c, s) に沿った広がり [最小, 最大] */
const extent = (q: Poly, c: number, s: number): readonly [number, number] => {
  let a = Infinity, b = -Infinity;
  for (let i = 0; i < N(q); i++) { const t = q.p[i * 2]! * c + q.p[i * 2 + 1]! * s; a = Math.min(a, t); b = Math.max(b, t); }
  return [a, b];
};
/** 線 a·x ＋ b·d ＝ c で 2 つに（line は切り口の境の番号） */
function cut(q: Poly, a: number, b: number, c: number, line: number): [Poly | null, Poly | null] {
  const n = N(q), out = [[[], []], [[], []]] as [[number[], number[]], [number[], number[]]];
  const v = (i: number): number => q.p[i * 2]! * a + q.p[i * 2 + 1]! * b - c;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, f = v(i), g = v(j), k = f < 0 ? 0 : 1;
    out[k][0].push(q.p[i * 2]!, q.p[i * 2 + 1]!);
    out[k][1].push(q.l[i]!);
    if (f < 0 === g < 0) continue;
    const t = f / (f - g), x = q.p[i * 2]! + (q.p[j * 2]! - q.p[i * 2]!) * t, y = q.p[i * 2 + 1]! + (q.p[j * 2 + 1]! - q.p[i * 2 + 1]!) * t;
    out[k][0].push(x, y); // 出る側は切り口の辺・入る側は元の辺の続き
    out[k][1].push(line);
    out[1 - k]![0].push(x, y);
    out[1 - k]![1].push(q.l[i]!);
  }
  return out.map(([p, l]) => (l.length >= 3 ? { p, l } : null)) as [Poly | null, Poly | null];
}

export const EDGE_NO: Readonly<Record<ParcelEdge, number>> = { hedge: 0, lane: 1, ditch: 2, causeway: 3, soft: 4 };
/** 区画 1 つの性質: 湿地か・畑の種類・畝の向き（単位の法線）・色の揺れ 0〜1 を 2 つ・湿地の低さ 0〜1 */
export interface Parcel { readonly marsh: boolean; readonly kind: number; readonly nx: number; readonly nd: number; readonly tone: number; readonly hue: number; readonly low: number }

/** 索引の升 m と、区画を敷く奥行き */
const CELL = 14;
const D0 = -150, D1 = 1420;

export class ParcelMap {
  readonly parcels: Parcel[] = [];
  /** 境の番号 → 種類・茂り 0〜1 */
  readonly edgeOf: number[] = [];
  readonly thick: number[] = [];
  private readonly polys: { readonly cx: number; readonly e: Float32Array; readonly l: readonly number[]; readonly t: readonly number[] }[] = [];
  /** いま敷いている湿地の奥の端の境 */
  private rimLine = -1;
  private readonly nx: number;
  private readonly nd: number;
  private start!: Int32Array;
  private ids!: Int32Array;
  // ---- 問いの答え ----
  id = 0;
  border = 0;
  line = 0;
  /** 小道か土手道までの m・その境 */
  lane = 0;
  laneLine = 0;
  /** 湿地の奥の端までの m（湿地だけ） */
  rim = 0;
  /** 区画のそばへ寄せた u（畝の縞。海域の縁の両側で同じ値） */
  u = 0;

  constructor(readonly spec: BocageSpec, private readonly P: number) {
    this.nx = Math.ceil(P / CELL);
    this.nd = Math.ceil((D1 - D0) / CELL);
  }
  /** 割る（大きな区切り 1 つ・索引の数十枚ごとに yield） */
  *build(seed: number, crop: (x: number, d: number) => number | null): Generator<void> {
    const { spec, P } = this, rng = new SeededRng(seed);
    const line = (kind: ParcelEdge): number => { this.edgeOf.push(EDGE_NO[kind]); this.thick.push(rng.next()); return this.edgeOf.length - 1; };
    const { cuts, blocks } = spec, n = cuts.length;
    const wet = cuts.map((q) => line(q.edge[0])), dry = cuts.map((q) => line(q.edge[1]));
    const out = line('soft');
    const total = spec.kinds.reduce((s, q) => s + q.share, 0);
    const push = (q: Poly, marsh: boolean, deg: number): void => {
      const [cx, cd] = [0, 1].map((o) => q.l.reduce((s, _, i) => s + q.p[i * 2 + o]!, 0) / N(q)) as [number, number];
      let t = rng.next() * total, kind = 0;
      while (kind < spec.kinds.length - 1 && (t -= spec.kinds[kind]!.share) > 0) kind++;
      const a = ((deg + 90 + rng.nextRange(-6, 6)) * Math.PI) / 180;
      this.parcels.push({ marsh, kind: marsh ? 0 : (crop(cx, cd) ?? kind), nx: Math.cos(a), nd: Math.sin(a), tone: rng.next(), hue: rng.next(), low: rng.next() });
      const m = N(q), e = new Float32Array(m * 3);
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, dx = q.p[j * 2]! - q.p[i * 2]!, dd = q.p[j * 2 + 1]! - q.p[i * 2 + 1]!, L = Math.hypot(dx, dd) || 1;
        const s = (q.p[i * 2]! - cx) * dd - (q.p[i * 2 + 1]! - cd) * dx > 0 ? 1 : -1; // 内が正
        e.set([(-dd / L) * s, (dx / L) * s, ((dd * q.p[i * 2]! - dx * q.p[i * 2 + 1]!) / L) * s], i * 3);
      }
      this.polys.push({ cx, e, l: q.l, t: q.l.map((z) => this.edgeOf[z]! + (marsh && z === this.rimLine ? 8 : 0)) });
      boxes.push([...extent(q, 1, 0), ...extent(q, 0, 1)]);
    };
    const boxes: number[][] = [];
    /** 奥の畑: 長い方を切る。切る向きは区画の組の向き（大きい組ごとに変わる）から少しずれる */
    const fields = (q: Poly, deg: number, want: number): void => {
      const A = area(q);
      if (A < want) { push(q, false, deg); return; }
      const dir = A > 90_000 ? deg + rng.nextRange(-20, 20) : deg;
      let best: [Poly, Poly] | null = null, score = 0, kind: ParcelEdge = 'hedge';
      for (let k = 0; k < 5; k++) {
        const a = ((dir + rng.nextRange(-9, 9)) * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)];
        const [u0, u1] = extent(q, c, s), [v0, v1] = extent(q, -s, c), along = u1 - u0 > (v1 - v0) * rng.nextRange(0.8, 1.25);
        const t = rng.nextRange(0.34, 0.66);
        const [x, y] = along ? cut(q, c, s, u0 + (u1 - u0) * t, this.edgeOf.length) : cut(q, -s, c, v0 + (v1 - v0) * t, this.edgeOf.length);
        if (!x || !y) continue;
        const thin = (z: Poly): number => { const [p0, p1] = extent(z, c, s), [r0, r1] = extent(z, -s, c); return (Math.min(p1 - p0, r1 - r0) / Math.max(p1 - p0, r1 - r0)) * Math.sqrt(area(z)); };
        const g = Math.min(thin(x), thin(y));
        if (g > score) { score = g; best = [x, y]; }
      }
      if (!best) { push(q, false, deg); return; }
      if (A > 100_000 && rng.next() < 0.5) kind = 'lane';
      line(kind);
      const [lo, hi] = spec.areaM2;
      for (const z of best) fields(z, dir, lo + (hi - lo) * rng.next() ** 2.2);
    };
    /** 湿地: 岸に直角の細長い帯。ところどころ横にも切れる */
    const strips = (q: Poly, lean: number): void => {
      const [a0, a1] = extent(q, 1, -lean);
      let rest: Poly | null = q;
      for (let t = a0 + rng.nextRange(...spec.stripM); rest && t < a1 - spec.stripM[0] * 0.8; t += rng.nextRange(...spec.stripM)) {
        const k = lean + rng.nextRange(-0.05, 0.05);
        const [x, y] = cut(rest, 1, -k, t + (lean - k) * 230, line('ditch'));
        if (x) half(x, k);
        rest = y;
      }
      if (rest) half(rest, lean);
    };
    const half = (q: Poly, lean: number): void => {
      const deg = 90 - (Math.atan(lean) * 180) / Math.PI;
      if (rng.next() < 0.55) { push(q, true, deg); return; }
      const [x, y] = cut(q, rng.nextRange(-0.16, 0.16), 1, rng.nextRange(200, 330) + rng.nextRange(-0.1, 0.1), line('ditch'));
      for (const z of [x, y]) if (z) push(z, true, deg);
    };
    for (let k = 0; k < n; k++) {
      const a = cuts[k]!, b = cuts[(k + 1) % n]!, bx = b.x + (k === n - 1 ? P : 0), w = blocks[k]!, m = (this.rimLine = line(w.edge));
      const xa = (d: number): number => a.x + (d - BLOCK_D) * a.lean, xb = (d: number): number => bx + (d - BLOCK_D) * b.lean;
      const [d0, d1] = w.d;
      strips({ p: [xa(D0), D0, xb(D0), D0, xb(d1), d1, xa(d0), d0], l: [out, wet[(k + 1) % n]!, m, wet[k]!] }, (a.lean + b.lean) / 2);
      fields({ p: [xa(d0), d0, xb(d1), d1, xb(D1), D1, xa(D1), D1], l: [m, dry[(k + 1) % n]!, out, dry[k]!] }, w.deg, spec.areaM2[1]);
      yield;
    }
    // 索引: 升ごとに掛かる区画
    const lists: number[][] = Array.from({ length: this.nx * this.nd }, () => []);
    yield;
    for (let id = 0; id < this.polys.length; id++) {
      const { e } = this.polys[id]!;
      const [x0, x1, y0, y1] = boxes[id]! as [number, number, number, number];
      for (let j = Math.max(0, Math.floor((y0 - D0) / CELL)); j < this.nd && j * CELL + D0 <= y1; j++) for (let i = Math.floor(x0 / CELL); i * CELL <= x1; i++) {
        const [mx, md] = [(i + 0.5) * CELL, (j + 0.5) * CELL + D0];
        let in_ = Infinity;
        for (let q = 0; q < e.length; q += 3) in_ = Math.min(in_, mx * e[q]! + md * e[q + 1]! + e[q + 2]!);
        if (in_ < -CELL) continue;
        for (const s of [0, 1]) { // 周期の境で升の幅が端数になる分は両側へ
          const c = Math.floor((((i + s * 0.999) * CELL % P) + P) % P / CELL) + j * this.nx;
          if (!lists[c]!.includes(id)) lists[c]!.push(id);
        }
      }
      if (id % 8 === 7) yield;
    }
    yield;
    this.start = new Int32Array(lists.length + 1);
    lists.forEach((q, i) => { this.start[i + 1] = this.start[i]! + q.length; });
    this.ids = Int32Array.from(lists.flat());
  }
  /** 点 (u, v) の区画。答えは id・border・line・lane・laneLine・rim */
  find(u: number, v: number): void {
    const { P } = this;
    let q = u % P;
    if (q < 0) q += P;
    const c = Math.min(this.nx - 1, Math.floor(q / CELL)) + Math.max(0, Math.min(this.nd - 1, Math.floor((v - D0) / CELL))) * this.nx;
    let best = -Infinity;
    for (let k = this.start[c]!; k < this.start[c + 1]!; k++) {
      const id = this.ids[k]!, { cx, e, l, t: T } = this.polys[id]!, x = cx + wrapDx(q - cx, P);
      let m = Infinity, at = 0, lane = 999, ll = 0, rim = 999;
      for (let i = 0; i < l.length; i++) {
        const g = x * e[i * 3]! + v * e[i * 3 + 1]! + e[i * 3 + 2]!, z = l[i]!, t = T[i]! & 7;
        if (g < m) { m = g; at = z; }
        if (g < -0.01) break; // 外
        if ((t === 1 || t === 3) && g < lane) { lane = g; ll = z; }
        if (T[i]! > 7) rim = g;
      }
      if (m <= best) continue;
      best = m; this.id = id; this.border = m; this.line = at; this.lane = lane; this.laneLine = ll; this.rim = rim; this.u = x;
      if (m > 0) break;
    }
  }
}
