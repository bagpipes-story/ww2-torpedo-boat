// 礁と浅瀬の絵の乱れの道具（v0.13.2。Phaser に依らない）: 格子の値の補間（NoiseField。x は絵の幅で繰り返す）・4 px おきに求めて間を補う行（RowField）・細かい粒の表（grainTile）・sin の表。
// 1 画素ごとに乱れを引くと 1 枚に 1〜2 秒かかった＝ゆるい物は粗く、細かい物は表で引く。乱数は絵だけの SeededRng（呼ぶ側が渡す）。
import type { SeededRng } from '../core/rng';

export const TAU = Math.PI * 2;
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const clamp1 = (v: number): number => (v < -1 ? -1 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** 格子の値 0〜1 を滑らかに補間した乱れ（x は幅 W で繰り返す） */
export class NoiseField {
  private readonly nx: number;
  private readonly ny: number;
  private readonly fx: number;
  private readonly fy: number;
  private readonly v: Float32Array;

  constructor(rng: SeededRng, W: number, H: number, lambda: number) {
    this.nx = Math.max(2, Math.round(W / lambda));
    this.ny = Math.ceil(H / lambda) + 2;
    this.fx = this.nx / W;
    this.fy = 1 / lambda;
    this.v = new Float32Array(this.nx * this.ny);
    for (let i = 0; i < this.v.length; i++) this.v[i] = rng.next();
  }

  at(x: number, y: number): number {
    const u = x * this.fx;
    const w = (y > 0 ? y : 0) * this.fy; // ゆがめて絵の上へ出た点は上の縁の値（表の外を引くと NaN＝黒い画素になる）
    const i = Math.floor(u);
    const j = Math.floor(w);
    let a = u - i;
    let b = w - j;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const i0 = ((i % this.nx) + this.nx) % this.nx;
    const i1 = i0 + 1 === this.nx ? 0 : i0 + 1;
    const r0 = Math.min(j, this.ny - 1) * this.nx;
    const r1 = Math.min(j + 1, this.ny - 1) * this.nx;
    const p = this.v[r0 + i0]! + (this.v[r0 + i1]! - this.v[r0 + i0]!) * a;
    const q = this.v[r1 + i0]! + (this.v[r1 + i1]! - this.v[r1 + i0]!) * a;
    return p + (q - p) * b;
  }
}

/** ゆるい濃淡を GRID_PX おきに求め、行ごとに間を直線で補う（1 画素ごとに乱れを引かない＝任務の開始に 1 回で作れる速さ） */
const GRID_PX = 4;
export class RowField {
  readonly row: Float32Array;
  private readonly nx: number;
  private readonly nodes: Float32Array;

  constructor(private readonly W: number, H: number, inset: number, fn: (x: number, y: number) => number) {
    this.nx = Math.ceil(W / GRID_PX) + 1;
    const ny = Math.ceil(H / GRID_PX) + 1;
    this.row = new Float32Array(W);
    this.nodes = new Float32Array(this.nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < this.nx; i++) this.nodes[j * this.nx + i] = fn(i * GRID_PX * inset, j * GRID_PX * inset);
  }

  /** 行 j（px）の値を row に入れる */
  load(j: number): void {
    const g = Math.floor(j / GRID_PX);
    const b = (j - g * GRID_PX) / GRID_PX;
    const r0 = g * this.nx;
    const r1 = r0 + this.nx;
    let p = this.nodes[r0]! + (this.nodes[r1]! - this.nodes[r0]!) * b;
    for (let n = 1; n < this.nx; n++) {
      const q = this.nodes[r0 + n]! + (this.nodes[r1 + n]! - this.nodes[r0 + n]!) * b;
      const x0 = (n - 1) * GRID_PX;
      const d = (q - p) / GRID_PX;
      for (let k = 0; k < GRID_PX && x0 + k < this.W; k++) this.row[x0 + k] = p + d * k;
      p = q;
    }
  }
}

/** 細かい粒の表（TILE × TILE px の繰り返し。並べる絵の幅 2,000 px を割り切る） */
export const TILE = 200;
export function grainTile(rng: SeededRng, lambda: number): Float32Array {
  const a = new NoiseField(rng, TILE, TILE * 2, lambda);
  const out = new Float32Array(TILE * TILE);
  const top = Math.ceil(TILE / lambda) * lambda; // 縦も繰り返す: 下の端を上の端へ混ぜる
  for (let y = 0; y < TILE; y++) {
    const m = clamp01((y - TILE * 0.8) / (TILE * 0.2));
    for (let x = 0; x < TILE; x++) out[y * TILE + x] = a.at(x, y + top) * (1 - m) + a.at(x, y + top - TILE) * m;
  }
  return out;
}
/** 表の番号（整数の余り。TILE の 100 倍を足して正に。ゆがみは ±26 px まで） */
export const wrapTile = (v: number): number => ((v + TILE * 100 + 0.5) | 0) % TILE;
/** sin の表（TAU を 1 とした位相 t。画素ごとに Math.sin を呼ばない） */
const SIN_N = 4096;
const SIN_TAB = new Float32Array(SIN_N);
for (let i = 0; i < SIN_N; i++) SIN_TAB[i] = Math.sin((i / SIN_N) * TAU);
export const sinTurn = (t: number): number => SIN_TAB[((t + 4096) * SIN_N) & (SIN_N - 1)]!;
