// 暴風の南の縁（押し寄せる波の壁の足もと）と北の縁（疲れた泡の線）の画素（v0.13.4。Phaser に依らない）。どちらも横に繰り返す・1 px = 1 m・色は白＋α（色は光ごとの tint）。
// 約束: 白い線は規則の縁の線（STORM_FRONT_LINE・STORM_REAR_LINE の行）の上か外側にだけ出る。線の上に穴を開けない。
import { STORM_FRONT_H, STORM_FRONT_LINE, STORM_FRONT_W, STORM_LIP_OUT_M, STORM_REAR_H, STORM_REAR_LINE, STORM_REAR_OUT_M, STORM_WIND_SLOPE } from '../config/storm-art-config';
import type { SeededRng } from '../core/rng';
import { TAU } from './shoal-noise';
import { clamp01, periodicNoise, pickWaves, smearWind, smooth, waveSum, type Steps } from './storm-noise';

/** 縁の揺れ 0〜1（横に繰り返す）: |sin| の和＝丸い山が並び、谷は嵐の側へ尖る（砕けた波の先の形） */
function lobes(rng: SeededRng, W: number, bands: readonly (readonly [number, number])[]): Float32Array {
  const e = new Float32Array(W);
  for (const [lam, a] of bands) {
    for (let s = 0; s < 2; s++) {
      const k = Math.max(1, Math.round(W / lam)) + s;
      const amp = a * (s === 0 ? rng.nextRange(0.8, 1.1) : 0.7);
      const ph = rng.next();
      for (let x = 0; x < W; x++) e[x] = e[x]! + amp * Math.abs(Math.sin((TAU / 2) * ((k * x) / W + ph)));
    }
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (let x = 0; x < W; x++) {
    lo = Math.min(lo, e[x]!);
    hi = Math.max(hi, e[x]!);
  }
  for (let x = 0; x < W; x++) e[x] = (e[x]! - lo) / (hi - lo);
  return e;
}
const LOBES: readonly (readonly [number, number])[] = [[300, 0.8], [140, 0.9], [70, 0.7], [34, 0.5], [17, 0.3], [9, 0.16]];

/** 濃さ 0〜1 → 白い画素（色は光ごとの tint） */
function whitePixels(a: Float32Array): Uint8ClampedArray {
  const px = new Uint8ClampedArray(a.length * 4);
  for (let i = 0; i < a.length; i++) {
    const o = i * 4;
    px[o] = 240;
    px[o + 1] = 246;
    px[o + 2] = 252;
    px[o + 3] = 255 * clamp01(a[i]!);
  }
  return px;
}

/** 煮えた泡 0〜1（1＝泡の膜・0＝暗い穴）: 向きのそろわない正弦の和の |値|＝丸い穴の網。座標を warp px ゆがめて穴の大きさをばらばらに（そろうと海綿やれんがに見えた）。2 px おきに求めて間を補う */
function* bubbles(rng: SeededRng, W: number, H: number, lam: readonly [number, number], n: number, sharp: number, warp: number): Steps<Float32Array> {
  const w = pickWaves(rng, W, W, lam, 180, n, 0, 0.6);
  yield;
  const gw = W >> 1;
  const gh = (H >> 1) + 1;
  const wx = yield* periodicNoise(rng, gw, gh, 9, 8);
  const wy = yield* periodicNoise(rng, gw, gh, 9, 8);
  const g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const k = j * gw + i;
      g[k] = clamp01(1 - sharp * Math.abs(waveSum(w, i * 2 + warp * (wx[k]! - 0.5), j * 2 + warp * (wy[k]! - 0.5))));
    }
    if (j % 16 === 15) yield;
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const r0 = (y >> 1) * gw;
    const r1 = Math.min((y >> 1) + 1, gh - 1) * gw;
    const v = (y & 1) * 0.5;
    for (let i = 0, o = y * W; i < gw; i++, o += 2) {
      const i1 = i + 1 === gw ? 0 : i + 1;
      const p = g[r0 + i]! + (g[r1 + i]! - g[r0 + i]!) * v;
      const q = g[r0 + i1]! + (g[r1 + i1]! - g[r0 + i1]!) * v;
      out[o] = p;
      out[o + 1] = (p + q) * 0.5;
    }
  }
  yield;
  return out;
}

/** 南の縁: 硬い白い先 → 砕けて煮えた泡（約 30〜60 m）→ 風に沿って尾を引く筋。先は線から 2.4〜STORM_LIP_OUT_M m 南 */
export function* stormFrontPixels(rng: SeededRng): Steps<Uint8ClampedArray> {
  const W = STORM_FRONT_W;
  const H = STORM_FRONT_H;
  const e = lobes(rng, W, LOBES);
  const foam = yield* bubbles(rng, W, H, [9, 32], 14, 2.3, 22);
  const big = yield* bubbles(rng, W, H, [38, 120], 10, 2, 0);
  const n3 = yield* periodicNoise(rng, W, H, 3, 4);
  const deep = yield* periodicNoise(rng, W, 1, 57, 1);
  const th = yield* periodicNoise(rng, W, H, 5, H);
  const th2 = yield* periodicNoise(rng, W, H, 17, H);
  const src = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = STORM_FRONT_LINE + 2.4 + (STORM_LIP_OUT_M - 2.4) * e[x]! - (y + 0.5); // 先から嵐の側へ何 m
      if (u < 0) continue;
      const i = y * W + x;
      const sx = (x + (((STORM_FRONT_LINE - y) * STORM_WIND_SLOPE) | 0)) & (W - 1); // 風に沿って梳く
      const comb = 0.55 * th[sx]! + 0.45 * th2[sx]!;
      const f = foam[i]! * (0.75 + 0.25 * n3[i]!);
      const lump = 0.3 + 0.8 * big[i]!; // 大きな塊: 厚い所と海の透ける所
      const core = Math.exp(-u / (5 + 6 * deep[x]!));
      const body = Math.exp(-u / (13 + 24 * deep[x]!)) * lump * (0.2 + 0.95 * f);
      const tail = Math.exp(-u / 40) * smooth(0.4, 0.85, comb) * lump * (0.08 + 0.42 * f) * smooth(4, 40, y);
      src[i] = smooth(0, 1.8, u) * clamp01(core * (0.84 + 0.24 * f) + (1 - core) * (body + tail)) * smooth(0, 24, y);
    }
    if (y % 32 === 31) yield;
  }
  yield;
  const drag = yield* smearWind(src, W, H, 0.9, -1, false); // 泡はわずかに風上へ引かれる
  for (let i = 0; i < src.length; i++) src[i] = src[i]! + (1 - src[i]!) * 0.34 * (1 - Math.exp(-Math.max(0, drag[i]! - src[i]!) * 0.14));
  return whitePixels(src);
}

/** 北の縁: 細い疲れた泡の線（途切れても薄く必ず残る）と、南へ向かって消えるほどけた泡 */
export function* stormRearPixels(rng: SeededRng): Steps<Uint8ClampedArray> {
  const W = STORM_FRONT_W;
  const H = STORM_REAR_H;
  const e = lobes(rng, W, LOBES);
  const foam = yield* bubbles(rng, W, H, [8, 30], 14, 2.3, 22);
  const big = yield* bubbles(rng, W, H, [40, 130], 10, 1.9, 0);
  const n3 = yield* periodicNoise(rng, W, H, 3, 4);
  const thick = yield* periodicNoise(rng, W, 1, 47, 1);
  const lane = yield* periodicNoise(rng, W, H, 6, H);
  const lane2 = yield* periodicNoise(rng, W, H, 21, H);
  const src = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = y + 0.5 - (STORM_REAR_LINE - 2.4 - (STORM_REAR_OUT_M - 2.4) * e[x]!); // 先から嵐の側（南）へ何 m
      if (u < 0) continue;
      const i = y * W + x;
      const sx = (x + W - (((y - STORM_REAR_LINE) * STORM_WIND_SLOPE) | 0)) & (W - 1);
      const k = smooth(0.25, 0.8, thick[x]!); // 太い所と細い所
      const f = foam[i]! * (0.7 + 0.3 * n3[i]!);
      const line = Math.exp(-u / 2) * (0.5 + 0.5 * k);
      const lace = Math.exp(-u / (4 + 17 * k)) * f * (0.1 + 0.7 * k);
      const shaft = Math.exp(-u / 38) * smooth(0.45, 0.82, 0.5 * lane[sx]! + 0.5 * lane2[sx]!) * (0.14 + 0.4 * f * big[i]!);
      const floor = (0.36 + 0.28 * f) * smooth(STORM_REAR_LINE + 3 + 16 * big[i]! * k, STORM_REAR_LINE - 1, y); // 線の上に穴を開けない（下の端はふぞろい）
      src[i] = smooth(0, 1.6, u) * clamp01(Math.max(line, floor) + lace + shaft * smooth(H - 2, H - 40, y));
    }
    if (y % 32 === 31) yield;
  }
  yield;
  return whitePixels(src);
}
