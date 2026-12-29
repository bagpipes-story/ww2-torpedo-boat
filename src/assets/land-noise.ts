// 陸の絵の乱れの道具（v0.13.17。Phaser に依らない）: x が海域の幅で繰り返す値の格子（縁の外へは反対の端の続きを並べる＝継ぎ目が無い）・整数の番号から決まる乱れ（置き方が切れの境に依らない）・細かい粒の表。
import { SeededRng } from '../core/rng';

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 値 0〜1 の滑らかな乱れ（x は幅 W で繰り返す。lx・ly は山の間隔 m） */
export class Noise2 {
  private readonly nx: number;
  private readonly fx: number;
  private readonly fy: number;
  private readonly v: Float32Array;
  private static readonly NY = 64;

  constructor(seed: number, W: number, lx: number, ly = lx) {
    const rng = new SeededRng(seed);
    this.nx = Math.max(3, Math.round(W / lx));
    this.fx = this.nx / W;
    this.fy = 1 / ly;
    this.v = new Float32Array(this.nx * Noise2.NY);
    for (let i = 0; i < this.v.length; i++) this.v[i] = rng.next();
  }

  at(x: number, y: number): number {
    const u = x * this.fx, w = y * this.fy + 4096;
    const i = Math.floor(u), j = Math.floor(w);
    let a = u - i, b = w - j;
    a = a * a * a * (a * (a * 6 - 15) + 10);
    b = b * b * b * (b * (b * 6 - 15) + 10);
    const n = this.nx;
    const i0 = ((i % n) + n) % n;
    const i1 = i0 + 1 === n ? 0 : i0 + 1;
    const r0 = (j & 63) * n, r1 = ((j + 1) & 63) * n;
    const V = this.v;
    const p = V[r0 + i0]! + (V[r0 + i1]! - V[r0 + i0]!) * a;
    const q = V[r1 + i0]! + (V[r1 + i1]! - V[r1 + i0]!) * a;
    return p + (q - p) * b;
  }
}

/** 整数 3 つから決まる 32 bit の値と、そこから続く 0〜1（確保なし。置き方は切れの順に依らない） */
export class CellRng {
  private s = 0;
  constructor(private readonly seed: number) {}
  set(i: number, j: number, k: number): this {
    let h = (this.seed ^ Math.imul(i + 7919, 0x9e3779b1) ^ Math.imul(j + 104729, 0x85ebca6b) ^ Math.imul(k + 1299709, 0xc2b2ae35)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    this.s = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    return this;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

/** 細かい粒の表 TILE × TILE（上下左右に繰り返す。−1〜1）: 粒と、左上からの月の光で見た起伏 */
export const TILE = 256;
export interface GrainTiles { readonly grain: Float32Array; readonly bump: Float32Array }
export function* grainTiles(seed: number, lambdas: readonly number[]): Generator<void, GrainTiles> {
  const h = new Float32Array(TILE * TILE);
  for (let k = 0; k < lambdas.length; k++) {
    const l = lambdas[k]!;
    const n = Math.round(TILE / l);
    const rng = new SeededRng(seed + k);
    const v = Float32Array.from({ length: n * n }, () => rng.next() * 2 - 1);
    const amp = 0.62 ** k;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const u = (x / TILE) * n, w = (y / TILE) * n;
      const i = Math.floor(u), j = Math.floor(w);
      const a = smooth(0, 1, u - i), b = smooth(0, 1, w - j);
      const i1 = (i + 1) % n, j1 = (j + 1) % n;
      h[y * TILE + x]! += amp * lerp(lerp(v[j * n + i]!, v[j * n + i1]!, a), lerp(v[j1 * n + i]!, v[j1 * n + i1]!, a), b);
      if (x === TILE - 1 && y % 32 === 31) yield;
    }
  }
  yield;
  const bump = new Float32Array(TILE * TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const o = h[y * TILE + x]!;
    const gx = h[y * TILE + ((x + 2) & 255)]! - o, gy = h[((y + 2) & 255) * TILE + x]! - o;
    bump[y * TILE + x] = Math.max(-1, Math.min(1, (gx + gy) * 1.5)); // 左上に向いた面（右下へ高くなる面）が明るい
  }
  return { grain: h, bump };
}

/** 1 m あたり約 s 升で表を引く時の、岸の 1 周 P m がちょうど表の整数枚になる升（負も可） */
export const wholeTiles = (s: number, P: number): number => (TILE * Math.round((P * s) / TILE)) / P;

/** x の差（幅 W で繰り返す時の近い方） */
export const wrapDx = (dx: number, W: number): number => dx - W * Math.round(dx / W);
