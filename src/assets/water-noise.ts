// 水と光の絵（航跡・水柱・煙幕・光）の下地の雑音。周期 1 で上下左右に継ぎ目なく続く 256 × 256 の面を 2 枚だけ作り、どの絵もここから双 1 次で読む
// （画素ごとに雑音を計算すると起動が重い。面は 1 回作れば使い回せる）。乱数は絵だけの SeededRng。Phaser に依らない。
import { SeededRng } from '../core/rng';

/** 面の 1 辺 px（2 の累乗＝添字の折り返しを & で） */
export const NOISE_N = 256;
const MASK = NOISE_N - 1;

/** 雑音の面: fbm（もくもく 0〜1）・fine（細かい fbm 0〜1） */
export interface WaterNoise {
  readonly fbm: Float32Array;
  readonly fine: Float32Array;
}

function lattice(rng: SeededRng, n: number): Float32Array {
  const a = new Float32Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = rng.next();
  return a;
}

/** 値の雑音を octaves 枚重ねて 0〜1 に広げる（どの枚も周期 1） */
function fbmField(rng: SeededRng, base: number, octaves: number, gain: number): Float32Array {
  const out = new Float32Array(NOISE_N * NOISE_N);
  let amp = 1;
  for (let o = 0, f = base; o < octaves; o++, f *= 2, amp *= gain) {
    const L = lattice(rng, f);
    for (let y = 0; y < NOISE_N; y++) {
      const gy = (y / NOISE_N) * f;
      const iy = Math.floor(gy);
      const ty = gy - iy;
      const wy = ty * ty * (3 - 2 * ty);
      const r0 = (iy % f) * f;
      const r1 = ((iy + 1) % f) * f;
      for (let x = 0; x < NOISE_N; x++) {
        const gx = (x / NOISE_N) * f;
        const ix = Math.floor(gx);
        const tx = gx - ix;
        const wx = tx * tx * (3 - 2 * tx);
        const x0 = ix % f;
        const x1 = (ix + 1) % f;
        const a = L[r0 + x0]! + (L[r0 + x1]! - L[r0 + x0]!) * wx;
        const b = L[r1 + x0]! + (L[r1 + x1]! - L[r1 + x0]!) * wx;
        out[y * NOISE_N + x] = out[y * NOISE_N + x]! + amp * (a + (b - a) * wy);
      }
    }
  }
  return normalize(out);
}

function normalize(a: Float32Array): Float32Array {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < a.length; i++) {
    if (a[i]! < lo) lo = a[i]!;
    if (a[i]! > hi) hi = a[i]!;
  }
  const k = 1 / (hi - lo);
  for (let i = 0; i < a.length; i++) a[i] = (a[i]! - lo) * k;
  return a;
}

/** 面を作る仕事の列（1 面＝1 つ）と、できていく入れ物 */
export function waterNoiseJobs(seed: number): { readonly noise: WaterNoise; readonly jobs: (() => void)[] } {
  const N2 = NOISE_N * NOISE_N;
  const noise: WaterNoise = { fbm: new Float32Array(N2), fine: new Float32Array(N2) };
  const ART_SEED = seed;
  return {
    noise,
    jobs: [
      () => noise.fbm.set(fbmField(new SeededRng(ART_SEED), 4, 5, 0.52)),
      () => noise.fine.set(fbmField(new SeededRng(ART_SEED + 101), 16, 3, 0.6)),
    ],
  };
}

/** 面 a を (u, v)（1 で 1 周期）で双 1 次に読む */
export function tap(a: Float32Array, u: number, v: number): number {
  const x = u * NOISE_N;
  const y = v * NOISE_N;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const x0 = ix & MASK;
  const x1 = (ix + 1) & MASK;
  const r0 = (iy & MASK) * NOISE_N;
  const r1 = ((iy + 1) & MASK) * NOISE_N;
  const p = a[r0 + x0]! + (a[r0 + x1]! - a[r0 + x0]!) * fx;
  const q = a[r1 + x0]! + (a[r1 + x1]! - a[r1 + x0]!) * fx;
  return p + (q - p) * fy;
}

export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** なめらかな段（e0 → e1 で 0 → 1。e0 > e1 なら逆向き） */
export function sstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
