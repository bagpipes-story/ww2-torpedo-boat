// 岩の紙（v0.13.17。jp_03 の壕と崖の陰。Phaser にも canvas にも依らない）: 世界の m で 岩の高さ・覆い・色を置くと、艦と陸の絵と同じ光で 明暗・落ちる影・割れ目の暗がり を付けた 1 枚になる。
// 石灰岩の面は「割れて並ぶ塊」（RockCells）。水の側（岩の無い所）は 影・浅い水・泡を濃さつきで重ねる。何段かごとに yield（1 回は数 ms）。
import type { LandRgb } from '../config/land-palette-config';
import { MOON_DIR } from '../config/relief-art-config';
import { SeededRng } from '../core/rng';
import { clamp01, lerp, Noise2, smooth } from './land-noise';
import { landPixels, type LandPixels } from './land-sprite';

/** 割れて並ぶ岩の塊: cell m の升に 1 つずつ乱れた点を置き、一番近い点の番号と、隣の塊との境までの近さを返す（128 × 128 升で繰り返す表） */
export class RockCells {
  /** 塊の乱れ 0〜1・境からの遠さ m（0 が割れ目） */
  id = 0;
  gap = 0;
  private readonly t: Float32Array;
  constructor(seed: number, private readonly cell: number, private readonly squash = 1) {
    const rng = new SeededRng(seed), t = (this.t = new Float32Array(128 * 128 * 3));
    for (let i = 0; i < t.length; i += 3) { t[i] = 0.12 + 0.76 * rng.next(); t[i + 1] = 0.12 + 0.76 * rng.next(); t[i + 2] = rng.next(); }
  }
  at(x: number, y: number): this {
    const c = this.cell, t = this.t, u = x / c, v = y / (c * this.squash), i = Math.floor(u), j = Math.floor(v);
    let a = 9, b = 9, k = 0;
    for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
      const o = ((q & 127) * 128 + (p & 127)) * 3, ex = p + t[o]! - u, ey = q + t[o + 1]! - v, d = ex * ex + ey * ey;
      if (d < a) { b = a; a = d; k = o; } else if (d < b) b = d;
    }
    this.id = t[k + 2]!;
    this.gap = (Math.sqrt(b) - Math.sqrt(a)) * c * 0.5;
    return this;
  }
}

/** 岩の無い所へ重ねる色と濃さ（0〜1）を out に足す */
type Water = (x: number, y: number, o: number) => void;

export class RockSheet {
  readonly w: number;
  readonly h: number;
  /** 高さ m・覆い 0〜1・色 */
  readonly ht: Float32Array;
  readonly cov: Float32Array;
  readonly rgb: Float32Array;
  readonly out: LandPixels;
  readonly fine: Noise2;
  readonly soft: Noise2;

  /** 左上 (x0, y0) m・広さ m・1 m あたりの px */
  constructor(readonly x0: number, readonly y0: number, wM: number, hM: number, readonly s: number, seed: number) {
    this.w = Math.ceil(wM * s);
    this.h = Math.ceil(hM * s);
    const n = this.w * this.h;
    this.ht = new Float32Array(n);
    this.cov = new Float32Array(n);
    this.rgb = new Float32Array(n * 3);
    this.out = landPixels(this.w, this.h);
    this.fine = new Noise2(seed + 1, 4096, 2.6);
    this.soft = new Noise2(seed + 2, 4096, 15);
  }

  /** 四角の中の画素ごとに f（世界の m と画素の番号）。何行かごとに yield */
  *each(ax: number, ay: number, bx: number, by: number, f: (x: number, y: number, o: number) => void): Generator<void> {
    const { s, w } = this;
    const i0 = Math.max(0, Math.floor((ax - this.x0) * s)), i1 = Math.min(w, Math.ceil((bx - this.x0) * s));
    const j0 = Math.max(0, Math.floor((ay - this.y0) * s)), j1 = Math.min(this.h, Math.ceil((by - this.y0) * s));
    let work = 0;
    for (let j = j0; j < j1; j++) {
      const y = this.y0 + (j + 0.5) / s;
      for (let i = i0; i < i1; i++) f(this.x0 + (i + 0.5) / s, y, j * w + i);
      if ((work += i1 - i0) > 4500) { work = 0; yield; }
    }
  }
  /** 岩を置く: 今より高ければ替える（縁は覆い a で混ざる） */
  put(o: number, z: number, a: number, r: number, g: number, b: number): void {
    if (a <= 0) return;
    const k = this.cov[o]! <= 0 ? 1 : z >= this.ht[o]! ? a : 0;
    if (k <= 0) return;
    const { rgb } = this, q = o * 3;
    rgb[q] = lerp(rgb[q]!, r, k); rgb[q + 1] = lerp(rgb[q + 1]!, g, k); rgb[q + 2] = lerp(rgb[q + 2]!, b, k);
    this.ht[o] = lerp(this.ht[o]!, z, k);
    this.cov[o] = Math.max(this.cov[o]!, a);
  }
  /** 出来上がりの 1 画素へ色を重ねる */
  over(o: number, c: LandRgb, a: number): void {
    if (a <= 0) return;
    const { px } = this.out, q = o * 4, da = px[q + 3]! / 255, k = a > 1 ? 1 : a, all = k + da * (1 - k);
    for (let e = 0; e < 3; e++) px[q + e] = (c[e]! * k + px[q + e]! * da * (1 - k)) / all;
    px[q + 3] = all * 255;
  }

  /** 岩から離れるほど 0 へ: 岩の縁からの距離 m（岩の中は 0・reach まで）。粗い格子の 2 回の掃き出し */
  *distance(reach: number): Generator<void, (x: number, y: number) => number> {
    const G = 2 / this.s, nx = Math.ceil(this.w / 2) + 1, ny = Math.ceil(this.h / 2) + 1, d = new Float32Array(nx * ny).fill(reach);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if ((this.cov[Math.min(this.h - 1, j * 2) * this.w + Math.min(this.w - 1, i * 2)] ?? 0) > 0.5) d[j * nx + i] = 0;
    yield;
    const D = G * Math.SQRT2;
    for (let j = 1; j < ny; j++) for (let i = 1; i < nx - 1; i++) { const o = j * nx + i; d[o] = Math.min(d[o]!, d[o - 1]! + G, d[o - nx]! + G, d[o - nx - 1]! + D, d[o - nx + 1]! + D); }
    yield;
    for (let j = ny - 2; j >= 0; j--) for (let i = nx - 2; i > 0; i--) { const o = j * nx + i; d[o] = Math.min(d[o]!, d[o + 1]! + G, d[o + nx]! + G, d[o + nx + 1]! + D, d[o + nx - 1]! + D); }
    yield;
    return (x, y) => {
      const u = (x - this.x0) / G, v = (y - this.y0) / G, i = Math.max(0, Math.min(nx - 2, Math.floor(u))), j = Math.max(0, Math.min(ny - 2, Math.floor(v))), a = u - i, b = v - j, o = j * nx + i;
      return lerp(lerp(d[o]!, d[o + 1]!, a), lerp(d[o + nx]!, d[o + nx + 1]!, a), b);
    };
  }

  /** 月（昼は日）の光を遮る物の濃さ 0〜1: 光の方へ歩いて、見上げる線より高い岩があるか */
  shadow(o: number, z: number): number {
    const { ht, w, h, s } = this, x = o % w, y = (o / w) | 0;
    let m = 0;
    for (let k = 1; k <= 14; k++) {
      const t = k * (1.4 + k * 0.16), i = Math.round(x + LX * t * s), j = Math.round(y + LY * t * s);
      if (i < 0 || j < 0 || i >= w || j >= h) break;
      const up = ht[j * w + i]! - z - t * RISE;
      if (up > 0) m = Math.max(m, Math.min(1, up / (0.6 + t * 0.12)));
    }
    return m;
  }

  /** 岩の画素に明暗を付けて出す: 斜面の向き・落ちる影・割れ目の暗がり */
  *light(): Generator<void> {
    const { w, h, s, ht, cov, rgb, out: { px } } = this;
    let j0 = 0, j1 = h;
    const empty = (y: number): boolean => { for (let o = y * w; o < (y + 1) * w; o++) if (cov[o]! > 0) return false; return true; };
    while (j0 < h && empty(j0)) j0++;
    while (j1 > j0 && empty(j1 - 1)) j1--;
    const near = yield* blurOf(ht, w, h, Math.max(2, Math.round(2.6 * s)), j0, j1);
    let work = 0;
    for (let y = j0; y < j1; y++) {
      for (let x = 0; x < w; x++) {
        const o = y * w + x, a = cov[o]!;
        if (a <= 0) continue;
        work++;
        const z = ht[o]!, l = x > 0 && cov[o - 1]! > 0 ? ht[o - 1]! : z * 0.4, r = x < w - 1 && cov[o + 1]! > 0 ? ht[o + 1]! : z * 0.4;
        const u = y > 0 && cov[o - w]! > 0 ? ht[o - w]! : z * 0.4, d = y < h - 1 && cov[o + w]! > 0 ? ht[o + w]! : z * 0.4;
        const gx = Math.max(-2, Math.min(2, (r - l) * 0.5 * s)), gy = Math.max(-2, Math.min(2, (d - u) * 0.5 * s));
        const nl = Math.max(0, (-gx * MOON_DIR[0] - gy * MOON_DIR[1] + MOON_DIR[2]) / Math.sqrt(1 + gx * gx + gy * gy));
        const ao = 1 - 0.55 * clamp01((near[o]! - z) / 3.4);
        const sun = 1.02 * nl * (1 - 0.82 * this.shadow(o, z + 0.3));
        const k = (0.34 + sun) * ao, q = o * 3, i = o * 4;
        px[i] = rgb[q]! * k * (0.96 + 0.08 * nl); px[i + 1] = rgb[q + 1]! * k; px[i + 2] = rgb[q + 2]! * k * (1.14 - 0.18 * Math.min(1, sun)); px[i + 3] = 255 * a;
      }
      if (work > 1800) { work = 0; yield; }
    }
  }
  /** 岩の無い所と縁の下へ: 水・影・泡（先に置いた岩の下へ重ねる） */
  *under(ax: number, ay: number, bx: number, by: number, f: Water): Generator<void> {
    const { px } = this.out, keep = [0, 0, 0, 0];
    yield* this.each(ax, ay, bx, by, (x, y, o) => {
      const i = o * 4, a = px[i + 3]!;
      if (a === 255) return;
      for (let e = 0; e < 4; e++) keep[e] = px[i + e]!;
      px[i + 3] = 0;
      f(x, y, o);
      if (a > 0) this.over(o, keep as unknown as LandRgb, a / 255);
    });
  }
}
const H = Math.hypot(MOON_DIR[0], MOON_DIR[1]);
const LX = MOON_DIR[0] / H, LY = MOON_DIR[1] / H;
/** 1 m 進むごとに光の線が上がる m */
const RISE = MOON_DIR[2] / H;

/** 岩のある行 [j0, j1) の四角の平均（横に 1 回・縦は行ごとの足し引き） */
function* blurOf(v: Float32Array, w: number, h: number, r: number, j0: number, j1: number): Generator<void, Float32Array> {
  const t = new Float32Array(w * h), out = new Float32Array(w * h), k = 1 / (2 * r + 1), sum = new Float32Array(w);
  const a = Math.max(0, j0 - r - 1), b = Math.min(h, j1 + r + 1);
  for (let y = a; y < b; y++) {
    let s = 0;
    for (let x = -r; x < w; x++) { s += (x + r < w ? v[y * w + x + r]! : 0) - (x - r - 1 >= 0 ? v[y * w + x - r - 1]! : 0); if (x >= 0) t[y * w + x] = s * k; }
    if (y % 64 === 63) yield;
  }
  for (let y = a - r; y < b; y++) {
    const p = y + r < b ? (y + r) * w : -1, q = y - r - 1 >= a ? (y - r - 1) * w : -1;
    for (let x = 0; x < w; x++) sum[x] = sum[x]! + (p >= 0 ? t[p + x]! : 0) - (q >= 0 ? t[q + x]! : 0);
    if (y >= a) for (let x = 0, o = y * w; x < w; x++) out[o + x] = sum[x]! * k;
    if (y % 64 === 63) yield;
  }
  return out;
}

/** 石灰岩の面の色: 塊ごとの濃淡・黒ずみ・苔。k は水際からの高さの割合（0 が水際＝黒くえぐれる） */
export function limestone(sh: RockSheet, x: number, y: number, id: number, k: number, c: { readonly pale: LandRgb; readonly grey: LandRgb; readonly dark: LandRgb; readonly moss: LandRgb }, out: Float32Array): void {
  const f = sh.fine.at(x, y), m = sh.soft.at(x, y);
  const t = clamp01(0.25 + 0.75 * id + 0.5 * (f - 0.5)), g = smooth(0.62, 0.8, m + 0.25 * (f - 0.5)) * 0.55, d = Math.max(0.75 * (1 - smooth(0, 0.32, k)), 0.5 * smooth(0.6, 0.78, 1 - m + 0.3 * (id - 0.5)));
  for (let e = 0; e < 3; e++) out[e] = lerp(lerp(lerp(c.grey[e]!, c.pale[e]!, t), c.dark[e]!, d), c.moss[e]!, g * k);
}
