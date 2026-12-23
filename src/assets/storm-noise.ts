// 暴風の絵の道具（v0.13.4。Phaser に依らない）: 絵 1 枚ぶんの乱れ（横も縦も繰り返す）・風に沿った筋（1 行ずつずらして足す）・風に直角の波の和・白波 1 つ。
// どれも generator で、CHUNK 行ごとに yield する＝呼ぶ側が 1 コマに 1 切れずつ進められる（切れ目は行の数で決まる＝どの端末でも同じ画素）。
import type { SeededRng } from '../core/rng';
import { clamp01, sinTurn, smooth, TAU } from './shoal-noise';
import { STORM_WIND_SLOPE } from '../config/storm-art-config';

/** 1 切れずつ進む仕事（値は最後に返す） */
export type Steps<T> = Generator<undefined, T, undefined>;
const CHUNK = 128;

/** 格子の値を滑らかに補間した乱れ 0〜1（W × H px。格子は約 lx × ly px・横も縦も繰り返す） */
export function* periodicNoise(rng: SeededRng, W: number, H: number, lx: number, ly: number): Steps<Float32Array> {
  const nx = Math.max(1, Math.round(W / lx));
  const ny = Math.max(1, Math.round(H / ly));
  const v = new Float32Array(nx * ny);
  for (let i = 0; i < v.length; i++) v[i] = rng.next();
  const ix = new Int32Array(W);
  const ax = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const u = (x * nx) / W;
    ix[x] = u | 0;
    const a = u - ix[x]!;
    ax[x] = a * a * (3 - 2 * a);
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const w = (y * ny) / H;
    const j = w | 0;
    const f = w - j;
    const b = f * f * (3 - 2 * f);
    const r0 = (j % ny) * nx;
    const r1 = ((j + 1) % ny) * nx;
    for (let x = 0, o = y * W; x < W; x++, o++) {
      const i = ix[x]!;
      const i1 = i + 1 === nx ? 0 : i + 1;
      const a = ax[x]!;
      const p = v[r0 + i]! + (v[r0 + i1]! - v[r0 + i]!) * a;
      const q = v[r1 + i]! + (v[r1 + i1]! - v[r1 + i]!) * a;
      out[o] = p + (q - p) * b;
    }
    if (y % CHUNK === CHUNK - 1) yield;
  }
  return out;
}

/** 風に沿って尾を引かせる（dirY ＝ 1 は南へ・−1 は北へ。keep ＝ 1 行で残る割合）。wrapY なら 2 周して縦も継ぎ目なく。W は 2 の累乗 */
export function* smearWind(src: Float32Array, W: number, H: number, keep: number, dirY: 1 | -1, wrapY: boolean): Steps<Float32Array> {
  const out = new Float32Array(W * H);
  let prev = new Float32Array(W);
  let cur = new Float32Array(W);
  const s = -STORM_WIND_SLOPE * dirY;
  const si = Math.floor(s);
  const f = s - si;
  const passes = wrapY ? 2 : 1;
  for (let k = 0; k < passes * H; k++) {
    const r = k % H;
    const y = (dirY > 0 ? r : H - 1 - r) * W;
    const keepRow = k >= (passes - 1) * H;
    for (let x = 0; x < W; x++) {
      const a = (x + si) & (W - 1);
      const v = src[y + x]! + keep * (prev[a]! * (1 - f) + prev[(a + 1) & (W - 1)]! * f);
      cur[x] = v;
      if (keepRow) out[y + x] = v;
    }
    const t = prev;
    prev = cur;
    cur = t;
    if (k % (CHUNK * 2) === CHUNK * 2 - 1) yield;
  }
  return out;
}

/** 風に沿った細い筋 0〜1: 乱れを両側へ引き、平均と散らばりで揃えて、強い筋だけ残す */
export function* windThreads(rng: SeededRng, W: number, H: number, lam: number, keep: number, lo: number, hi: number): Steps<Float32Array> {
  const n = yield* periodicNoise(rng, W, H, lam, lam * 2.2);
  const a = yield* smearWind(n, W, H, keep, 1, true);
  const b = yield* smearWind(n, W, H, keep, -1, true);
  let m = 0;
  let m2 = 0;
  for (let i = 0; i < a.length; i++) m += a[i] = a[i]! + b[i]! - n[i]!;
  m /= a.length;
  for (let i = 0; i < a.length; i++) m2 += (a[i]! - m) * (a[i]! - m);
  const sd = Math.sqrt(m2 / a.length);
  yield;
  for (let i = 0; i < a.length; i++) a[i] = smooth(lo, hi, (a[i]! - m) / sd);
  yield;
  return a;
}

/** 波 1 つ = [kx, ky（1 px あたりの回転）, 位相（回転）, 振幅] を並べた表。向きは風から ±spread 度・波長 lam px。整数の波数＝周期の縁で合う */
export function pickWaves(rng: SeededRng, W: number, H: number, lam: readonly [number, number], spread: number, count: number, dirDeg: number, pow: number): Float32Array {
  const c: [number, number, number][] = [];
  const top = Math.ceil(Math.max(W, H) / lam[0]);
  for (let m = -top; m <= top; m++) {
    for (let n = -top; n <= top; n++) {
      const kx = n / W;
      const ky = m / H;
      const k = Math.hypot(kx, ky);
      if (k === 0 || 1 / k < lam[0] || 1 / k > lam[1]) continue;
      const d = ((((Math.atan2(ky, kx) / TAU) * 360 - dirDeg + 540) % 360) + 360) % 360 - 180;
      if (Math.abs(d) <= spread) c.push([kx, ky, 1 / k]);
    }
  }
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < count && c.length > 0; i++) {
    const [kx, ky, L] = c.splice(Math.floor(rng.next() * c.length), 1)[0]!;
    const a = Math.pow(L / lam[1], pow) * rng.nextRange(0.7, 1);
    sum += a;
    out.push(kx, ky, rng.next(), a);
  }
  for (let i = 3; i < out.length; i += 4) out[i] = out[i]! / sum;
  return Float32Array.from(out);
}
export function waveSum(p: Float32Array, x: number, y: number): number {
  let s = 0;
  for (let i = 0; i < p.length; i += 4) s += p[i + 3]! * sinTurn(p[i]! * x + p[i + 1]! * y + p[i + 2]!);
  return s;
}

/** 白波 1 つを src に書く: 波頭に沿う泡の塊（半分の長さ a・深さ b px）。風下（南）は切り立ち、風上へほどける。torn の乱れでちぎる */
export function whitecap(src: Float32Array, W: number, H: number, cx: number, cy: number, a: number, b: number, k: number, skew: number, torn: Float32Array, wrapY: boolean): void {
  const reach = Math.abs(skew) * a;
  for (let y = Math.floor(cy - b * 1.5 - reach); y <= cy + b * 1.1 + reach; y++) {
    if (!wrapY && (y < 0 || y >= H)) continue;
    const r = (wrapY ? ((y % H) + H) % H : y) * W;
    for (let x = Math.floor(cx - a); x <= cx + a; x++) {
      const u = (x - cx) / a;
      const dy = y - cy - skew * (x - cx) - b * 0.35 * (1 - u * u);
      const v = dy / (dy > 0 ? b * 0.55 : b * 1.15);
      const q = 1 - u * u - v * v;
      if (q <= -0.35) continue;
      const i = r + (x & (W - 1));
      const f = k * smooth(0.02, 0.62, q + 1.15 * (torn[i]! - 0.5));
      if (f > src[i]!) src[i] = f;
    }
  }
}

/** 0〜1 の値を [暗い色, 明るい色] の間の画素に */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export { clamp01, smooth };
