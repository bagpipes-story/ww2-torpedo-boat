// 暴風の海の絵の画素（v0.13.4。Phaser に依らない）: 風に押された大きな波のタイル（横も縦も繰り返す）。
// 波: うねり（大）× 波（中）の和を座標のゆがみで曲げ、風上の背は明るく・風下の崖は暗く。泡は波頭の線をたどって置く（散らした点にすると傷に見えた）。
import { STORM_SEA_H, STORM_SEA_M_PER_PX, STORM_SEA_W, STORM_WIND_SLOPE } from '../config/storm-art-config';
import type { SeededRng } from '../core/rng';
import { clamp1 } from './shoal-noise';
import { clamp01, lerp, periodicNoise, pickWaves, smearWind, smooth, waveSum, windThreads, type Steps } from './storm-noise';

/** 風の向き（画面の x から時計回り 度） */
const WIND_DEG = (Math.atan2(1, STORM_WIND_SLOPE) * 180) / Math.PI;
const M = STORM_SEA_M_PER_PX;
/** ゆがみの格子 px・高さの場の粗さ（2 px おきに求めて間を補う＝1/4 の計算） */
const WARP_GRID = 32;
const HALF = 2;

/** 波の高さ（約 −1〜1）を W × H px で。粗い格子で求めて間を直線で補う */
function* seaHeights(rng: SeededRng, W: number, H: number): Steps<Float32Array> {
  const px = (a: number, b: number): readonly [number, number] => [a / M, b / M];
  const big = pickWaves(rng, W, H, px(105, 215), 17, 6, WIND_DEG, 0.5);
  const mid = pickWaves(rng, W, H, px(40, 78), 24, 10, WIND_DEG, 0.7);
  const sml = pickWaves(rng, W, H, px(15, 31), 38, 9, WIND_DEG, 0.5);
  const wx = pickWaves(rng, W, H, px(260, 640), 180, 4, WIND_DEG, 0);
  const wy = pickWaves(rng, W, H, px(260, 640), 180, 4, WIND_DEG, 0);
  const gw = W / WARP_GRID;
  const gh = H / WARP_GRID;
  const ax = new Float32Array(gw * gh);
  const ay = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      ax[j * gw + i] = (30 / M) * waveSum(wx, i * WARP_GRID, j * WARP_GRID);
      ay[j * gw + i] = (30 / M) * waveSum(wy, i * WARP_GRID, j * WARP_GRID);
    }
  }
  const at = (A: Float32Array, x: number, y: number): number => {
    const u = x / WARP_GRID;
    const w = y / WARP_GRID;
    const i = u | 0;
    const j = w | 0;
    const f = u - i;
    const g = w - j;
    const i1 = (i + 1) % gw;
    const r0 = (j % gh) * gw;
    const r1 = ((j + 1) % gh) * gw;
    return (A[r0 + i]! * (1 - f) + A[r0 + i1]! * f) * (1 - g) + (A[r1 + i]! * (1 - f) + A[r1 + i1]! * f) * g;
  };
  yield;
  const hw = W / HALF;
  const hh = H / HALF;
  const h = new Float32Array(hw * hh);
  for (let j = 0; j < hh; j++) {
    for (let i = 0; i < hw; i++) {
      const x = i * HALF;
      const y = j * HALF;
      const qx = x + at(ax, x, y);
      const qy = y + at(ay, x, y);
      const b = waveSum(big, qx, qy);
      h[j * hw + i] = 0.8 * b + 1.05 * waveSum(mid, qx, qy) * (0.75 + 0.7 * b) + 0.2 * waveSum(sml, qx, qy); // 細かい波が大きい波の背に乗る
    }
    if (j % 32 === 31) yield;
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const j = y >> 1;
    const r0 = j * hw;
    const r1 = ((j + 1) % hh) * hw;
    const g = (y & 1) * 0.5;
    for (let i = 0, o = y * W; i < hw; i++, o += 2) {
      const i1 = i + 1 === hw ? 0 : i + 1;
      const p = h[r0 + i]! + (h[r1 + i]! - h[r0 + i]!) * g;
      const q = h[r0 + i1]! + (h[r1 + i1]! - h[r0 + i1]!) * g;
      out[o] = p;
      out[o + 1] = (p + q) * 0.5;
    }
  }
  yield;
  return out;
}

/**
 * 波頭をたどって泡を置く: 近くの一番高い所から左右へ 1 列ずつ、高い方へ寄る（1 列に 0.45 px まで＝急に曲がらない。曲がらせると小さな山の形に見えた）。先細り・乱れでちぎる
 */
function crestFoam(foam: Float32Array, h: Float32Array, W: number, H: number, x0: number, y0: number, a: number, b: number, k: number, torn: Float32Array, wide: Float32Array): void {
  const at = (x: number, y: number): number => h[(((y % H) + H) % H) * W + (((x % W) + W) % W)]!;
  let by = y0;
  for (let d = -34; d <= 34; d++) if (at(x0, y0 + d) > at(x0, by)) by = y0 + d;
  for (let side = -1; side <= 1; side += 2) {
    let y = by;
    let dir = -side * STORM_WIND_SLOPE; // 波頭は風に直角＝右上がり
    for (let s = side < 0 ? 0 : 1; s <= a; s++) {
      const x = x0 + side * s;
      const r = Math.round(y);
      const pull = clamp1(9 * (at(x, r + 3) - at(x, r - 3)));
      dir += (clamp1(-side * STORM_WIND_SLOPE + 0.6 * pull) - dir) * 0.12;
      y += dir < -0.45 ? -0.45 : dir > 0.45 ? 0.45 : dir;
      const u = s / a;
      const col = ((x % W) + W) % W;
      const depth = b * (1 - u * u) * (0.35 + 1.2 * wide[col]!);
      const lip = 1.2 + 1.1 * (1 - u);
      for (let t = -Math.ceil(depth * 1.6); t <= 3; t++) {
        const i = (((r + t) % H) + H) % H * W + col;
        // t > 0 ＝ 風下の崖（すぐ切れる）・t < 0 ＝ 風上へほどける泡
        const d = r + t - y; // 波頭の線（px の端数込み＝段々にならない）から何 px
        const body = d > 0 ? 1 - d / lip : 1 + d / (depth + 0.01);
        const f = k * (1 - 0.4 * u) * smooth(0.05, 0.8, body * 0.85 + 1.5 * (torn[i]! - 0.46));
        if (f > foam[i]!) foam[i] = f;
      }
    }
  }
}

/** 波のタイル RGBA（STORM_SEA_W × STORM_SEA_H px）。色は濃い青緑の水と白い泡。明るさは光ごとの tint が決める */
export function* stormSeaPixels(rng: SeededRng): Steps<Uint8ClampedArray> {
  const W = STORM_SEA_W;
  const H = STORM_SEA_H;
  const h = yield* seaHeights(rng, W, H);
  const rip = yield* periodicNoise(rng, W, H, 7, 4);
  const torn = yield* periodicNoise(rng, W, H, 6, 2.4);
  const lace = yield* periodicNoise(rng, W, H, 2.4, 2.4);
  for (let i = 0; i < torn.length; i++) torn[i] = 0.62 * torn[i]! + 0.38 * lace[i]!; // 波頭に沿って裂ける
  const gust = yield* periodicNoise(rng, W, H, 256, 171);
  const wide = yield* periodicNoise(rng, W, 1, 19, 1);
  const fine = yield* windThreads(rng, W, H, 2.4, 0.97, 0.9, 2.9);
  const foam = new Float32Array(W * H);
  const cols = 11;
  const rows = 7; // 揺らした格子に 1 つずつ＝偏らない（塊ができるとタイルの繰り返しが見える）
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = Math.floor(((i + 0.15 + 0.7 * rng.next()) * W) / cols);
      const y = Math.floor(((j + 0.15 + 0.7 * rng.next()) * H) / rows);
      const s = rng.next();
      if (s < 0.2) continue;
      const a = s > 0.78 ? rng.nextRange(24, 42) : rng.nextRange(8, 19);
      crestFoam(foam, h, W, H, x, y, a, 3 + a * 0.24, s > 0.78 ? 0.78 : rng.nextRange(0.36, 0.62), torn, wide);
    }
  }
  yield;
  const trail = yield* smearWind(foam, W, H, 0.96, -1, true);
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const d5 = ((y + 4) % H) * W;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const hh = h[i]!;
      const slope = hh - h[d5 + ((x + 1) & (W - 1))]!; // 風下へ下る傾き（崖は正）
      const back = smooth(0.1, 0.9, hh) * smooth(0.03, -0.1, slope);
      const L = clamp01(0.2 + 0.13 * hh - 0.66 * slope + 0.2 * back + 0.05 * (rip[i]! - 0.5) + 0.12 * (gust[i]! - 0.5));
      const mott = 0.3 + 0.7 * smooth(0.32, 0.68, 0.4 * lace[i]! + 0.6 * torn[i]!);
      const f0 = foam[i]! * (0.72 + 0.28 * mott);
      const old = (1 - Math.exp(-(trail[i]! - foam[i]!) * 0.15)) * mott; // 波が去った後に残る泡（風上へ尾を引く）
      const streak = fine[i]! * smooth(0.3, 0.75, gust[i]!) * (0.6 + 0.5 * hh);
      const f = clamp01(f0 + (1 - f0) * clamp01(0.52 * old + 0.34 * streak));
      const o = i * 4;
      px[o] = 255 * lerp(0.02 + L * 0.74, 0.93, f);
      px[o + 1] = 255 * lerp(0.036 + L * 0.88, 0.965, f);
      px[o + 2] = 255 * lerp(0.072 + L * 0.98, 0.99, f);
      px[o + 3] = 255 * lerp(0.92, 1, f);
    }
    if (y % 40 === 39) yield;
  }
  return px;
}
