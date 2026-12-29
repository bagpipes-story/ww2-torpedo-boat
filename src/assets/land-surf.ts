// 寄せ波の絵（v0.13.17。Phaser に依らない）: ① 打ち上げる波＝浜を舌のように上る薄い水と、その先の細い明るい縁・沖の側の網目の泡・引いた後の濡れた砂の帯 ② 沖で砕ける波＝切れ切れの弓なりの筋。白（濡れた砂だけ暗い色）と濃さだけ＝光ごとの色と寄せ引きは systems/land-fx。
// 1 枚の上半分が ①・下半分が ②。強さは場所の表の surf。木の沼（マングローブ）の岸は泡が無く、葉の先の少し沖に淡い筋だけ。枝の上には掛からない（assets/land-crowns）。
import { LAND_SURF_M, LAND_WET_RGB } from '../config/land-art-config';
import { crownFront } from './land-crowns';
import { FoamLace } from './land-lace';
import { CellRng, clamp01, Noise2, smooth } from './land-noise';
import type { ScatterPass } from './land-scatter';
import { SoftRow } from './land-soft';
import type { BakeRect } from './land-tiles';
import type { LandZones } from './land-zones';

/** 岸に沿って並ぶ弓なりの波の舌（幅 cellM ほど。幅も高さもふぞろい・岸の 1 周で繰り返す）: x の [舌の中の場所 −1〜1, 高さの乱れ 0〜1] */
class Lobes {
  private readonly n: number;
  private readonly r: CellRng;
  constructor(seed: number, private readonly P: number, cellM: number, private readonly wild = 0.72) {
    this.n = Math.max(3, Math.round(P / cellM));
    this.r = new CellRng(seed);
  }
  private edge(k: number): number {
    const { n, P } = this, m = ((k % n) + n) % n;
    return ((k + this.wild * (this.r.set(m, 1, 0).next() - 0.5)) * P) / n;
  }
  at(x: number, out: [number, number]): void {
    let k = Math.floor((x * this.n) / this.P);
    if (x < this.edge(k)) k--; else if (x >= this.edge(k + 1)) k++;
    const a = this.edge(k), b = this.edge(k + 1);
    out[0] = ((x - a) / (b - a)) * 2 - 1;
    out[1] = this.r.set(((k % this.n) + this.n) % this.n, 2, 0).next();
  }
}
/** 舌の形: 真ん中が高く、つなぎ目がとがって沖を向く */
const arch = (u: number): number => Math.sqrt(Math.max(0, 1 - u * u * 0.985));

/** 葉の先の列 v（左右に 2r の余り）を、まわり ±r 列の一番小さい値にしてならした物＝葉の 1 つずつでなく、木の並びに沿う線（余りを落とした幅） */
function ease(v: Float32Array, r: number): Float32Array {
  const n = v.length, low = new Float32Array(n).fill(999), out = new Float32Array(n - 4 * r);
  for (let i = r; i < n - r; i++) for (let k = -r; k <= r; k++) low[i] = Math.min(low[i]!, v[i + k]!);
  for (let i = 0; i < out.length; i++) {
    let a = 0;
    for (let k = -r; k <= r; k++) a += Math.min(60, low[i + 2 * r + k]!);
    out[i] = a / (2 * r + 1);
  }
  return out;
}

export function* paintSurf(z: LandZones, passes: readonly ScatterPass[], q: BakeRect, px: Uint8ClampedArray): Generator<void> {
  const { plan } = z, { period: P, seed } = plan.shore, { w, s, x0 } = q, rows = q.h / 2, inv = 1 / s;
  const long = new Noise2(seed + 81, P, 170), soft = new Noise2(seed + 83, P, 17, 11), lace = new FoamLace(seed + 86, P, 11, 6.5), fine = new Noise2(seed + 84, P, 5), brk = new Noise2(seed + 85, P, 74), calm = new Noise2(seed + 91, P, 380);
  const X = (i: number): number => x0 + (i + 0.5) * inv, d0 = -LAND_SURF_M[0];
  const dOf = (j: number): number => d0 + ((q.sign > 0 ? j : rows - 1 - j) + 0.5) * inv;
  const R = Math.round(8 * s), wide = yield* crownFront(z, passes, { ...q, x0: x0 - 2 * R * inv, wM: q.wM + 4 * R * inv, w: w + 4 * R });
  const front = wide.subarray(2 * R, 2 * R + w), rim = ease(wide, R);
  yield;
  const cols = (): Float32Array => new Float32Array(w);
  const [foam, glint, up, up2, seam, on, off, mid] = [cols(), cols(), cols(), cols(), cols(), cols(), cols(), cols()];
  const A = new Lobes(seed + 87, P, 52), B = new Lobes(seed + 88, P, 67), C = new Lobes(seed + 89, P, 96, 0.96), C2 = new Lobes(seed + 90, P, 96), t: [number, number] = [0, 0], t2: [number, number] = [0, 0];
  for (let i = 0; i < w; i++) {
    if (i % 400 === 399) yield;
    const x = X(i), belt = z.belt(x, 0), k = plan.looks.num('surf', x) * smooth(2, 34, plan.shape.river(x, 0));
    foam[i] = k * (0.3 + 0.7 * smooth(2, 12, belt)) * smooth(-3, 3, belt);
    glint[i] = k * (1 - smooth(-6, 2, belt));
    const room = Math.max(0, Math.min(1, belt / 14)), g = long.at(x, 0);
    A.at(x, t);
    up[i] = -2.2 + room * (1.6 + 4.4 * t[1]!) * arch(t[0]!) + 1.6 * (g - 0.5); // 新しい波の先
    mid[i] = t[1]!;
    seam[i] = smooth(0.72, 1, Math.abs(t[0]!));
    B.at(x + 23, t);
    up2[i] = -3 + room * (0.8 + 4 * t[1]!) * arch(t[0]!) - 2 * (g - 0.5); // 引いていく前の波の先
    C.at(x, t);
    C2.at(x, t2);
    off[i] = 13.5 - 5.5 * arch(t[0]!) + 3 * (g - 0.5) + 5 * (t[1]! - 0.5) + 4 * t[0]! * (t2[1]! - 0.5); // 沖の波は両端が岸へ遅れて曲がる
    on[i] = 0.8 * brk.at(x, 2) + 0.75 * (calm.at(x, 5) - 0.42) - 0.95 * smooth(0.62, 1, Math.abs(t[0]!)) + 0.25 * z.rocky(x, 0) - 0.34;
  }
  yield;
  const dist = new SoftRow(w, 4, (i, j) => plan.dist.at(X(i), dOf(j)));
  const [wr, wg, wb] = LAND_WET_RGB;
  /** 濃さ f の白と、その下の濡れた砂 m を 1 画素に */
  const put = (o: number, f: number, m: number): void => {
    const a = f + m * (1 - f);
    if (a <= 0.004) return;
    const k = f / a;
    px[o] = wr + (255 - wr) * k; px[o + 1] = wg + (255 - wg) * k; px[o + 2] = wb + (255 - wb) * k; px[o + 3] = 255 * a;
  };
  for (let j = 0; j < rows; j++) {
    const d = dOf(j);
    dist.load(j);
    const edge = smooth(d0, d0 + 6, d) * smooth(LAND_SURF_M[1], LAND_SURF_M[1] - 5, d); // 絵の縁で切れない
    for (let i = 0; i < w; i++) {
      const D = dist.out[i]!, clear = edge * smooth(0.6, -1.2, d - front[i]!);
      if (D > 14 || D < -38 || clear <= 0) continue;
      const x = X(i), o = (j * w + i) * 4;
      const n = 2 * soft.at(x, d) - 1, f = 2 * fine.at(x, d) - 1;
      const k = foam[i]! * clear;
      if (k > 0.01) {
        const e = D - up[i]! - 0.5 * f, e2 = D - up2[i]! - 0.6 * f;
        const c = D + off[i]! + 1.4 * n, b = smooth(-0.1, 0.62, on[i]! + 0.05 * n); // 筋の両端は細く薄く消える
        const near = smooth(-6 - 13 * mid[i]!, -1, e) * (1 - smooth(-0.9, 0, e)), tail = b * b * smooth(-9, -0.5, c) * (1 - smooth(-0.6, 0.4, c));
        // 泡の網目: 波の縁のそばは太く詰まり、離れるほど細く切れ切れに
        const net = near + tail > 0.01 ? lace.at(x + 2.2 * n, d + 1.6 * f) : 1, m = Math.max(near, tail);
        const web = (1 - smooth(0.05 + 0.1 * m, 0.16 + 0.42 * m, net)) * smooth(-0.55, 0.25, n + 1.3 * m - 0.45);
        const thick = 0.6 + 0.8 * (1 - seam[i]!) + 0.5 * n;
        const lip = smooth(-thick - 0.7, -0.4, e) * (1 - smooth(0, 0.9, e)) * (0.86 + 0.14 * f);
        const back = smooth(-1.3, -0.4, e2) * (1 - smooth(0, 0.8, e2)) * 0.34 * smooth(-0.5, 0.3, n);
        const film = smooth(-6, -1, e) * (1 - smooth(-0.6, 0.3, e)) * 0.14; // 浜を上る薄い水
        const wet = smooth(-0.6, 2.4, e) * (1 - smooth(3, 8 + 2.5 * n, e)) + 0.5 * smooth(-3, 0, D) * (1 - smooth(-0.2, 0.4, e));
        put(o, k * Math.min(1, lip + back + 0.62 * near * web + film), Math.min(1, 1.5 * k) * 0.42 * clamp01(wet) * smooth(-1.5, 0.5, D));
        if (b > 0) {
          const crest = smooth(-0.7 - 2.6 * b, -0.2, c + 0.5 * f) * (1 - smooth(0, 0.8, c)) * (0.8 + 0.2 * f);
          put(o + rows * w * 4, k * Math.min(1, 1.6 * b) * Math.min(1, crest + 0.4 * tail * web + 0.14 * tail), 0);
        }
      }
      const h = glint[i]! * edge;
      if (h > 0.01) { // 木の沼: 葉の先のすぐ沖の、淡く切れ切れの水の光
        const v = (1 - smooth(0.3, 1.5, Math.abs(rim[i]! - d - 2.6 + 1.6 * n))) * smooth(-0.35, 0.35, 0.35 * f + n) * 0.7;
        if (v > 0) put(o, h * v, 0);
      }
    }
    yield;
  }
}
