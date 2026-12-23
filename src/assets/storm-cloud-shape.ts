// 暴風の先頭の雲（棚雲。海の上に低くかぶさる巻いた雲を真上から見た姿）の画素（v0.13.4。Phaser に依らない）。横に繰り返す・下（南）が先頭。
// ガッシュ画のように柔らかい玉を「大きく暗い体 → 中くらいの起伏 → 先頭に集まる小さく明るい頭」の順に約 1,000 個重ね、乱れでちぎり、後ろ（北）は風に沿って梳く。
import { STORM_CLOUD_H, STORM_CLOUD_M_PER_PX, STORM_CLOUD_W, STORM_WIND_SLOPE } from '../config/storm-art-config';
import type { SeededRng } from '../core/rng';
import { clamp01, lerp, periodicNoise, smooth, type Steps } from './storm-noise';

const M = STORM_CLOUD_M_PER_PX;
/** 光の来る向き（画面の左下＝月）。玉ごとの明暗に使う */
const LIGHT_X = -0.55;
const LIGHT_Y = 0.83;
const PUFFS_PER_STEP = 80;

export function* stormCloudPixels(rng: SeededRng): Steps<Uint8ClampedArray> {
  const W = STORM_CLOUD_W;
  const H = STORM_CLOUD_H;
  const C = new Float32Array(W * H);
  const A = new Float32Array(W * H);
  const l1 = yield* periodicNoise(rng, W, 1, 292 / M, 1);
  const l2 = yield* periodicNoise(rng, W, 1, 100 / M, 1);
  const mass = yield* periodicNoise(rng, W, 1, 186 / M, 1);
  /** 先頭の線（行 px）: 大きい湾曲と小さい湾曲 */
  const edge = new Float32Array(W);
  for (let x = 0; x < W; x++) edge[x] = H - (16 + 34 * l1[x]! + 26 * l2[x]!) / M;
  const puff = (cx: number, cy: number, r: number, base: number, gain: number, dens: number, flat: number): void => {
    const rx = r * flat;
    const y1 = Math.min(H - 1, Math.floor(cy + r));
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= y1; y++) {
      const v = (y - cy) / r;
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const u = (x - cx) / rx;
        const q = u * u + v * v;
        if (q >= 1) continue;
        const p = 1 - q;
        const a = dens * p * (2 - p) * (p > 0.5 ? 1 : p * 2);
        const l = clamp01(base + gain * (0.42 + 0.62 * (u * LIGHT_X + v * LIGHT_Y) + 0.16 * p));
        const i = y * W + (x & (W - 1));
        C[i] = C[i]! + (l - C[i]!) * a;
        A[i] = A[i]! + (1 - A[i]!) * a;
      }
    }
  };
  const layers = [
    { n: 180, r: [28, 62], pow: 1, back: 140, spread: 0.45, in: 0.75, base: 0.05, gain: 0.2, dens: 0.55, flat: 1.7 },
    { n: 300, r: [15, 36], pow: 1.1, back: 118, spread: 0.35, in: 0.72, base: 0.07, gain: 0.52, dens: 0.4, flat: 1.45 },
    { n: 460, r: [8, 21], pow: 1.8, back: 74, spread: 0.3, in: 0.6, base: 0.12, gain: 0.88, dens: 0.33, flat: 1.4 },
  ] as const;
  for (const L of layers) {
    for (let k = 0; k < L.n; k++) {
      const x = Math.floor(rng.next() * W);
      const u = Math.pow(rng.next(), L.pow);
      const r = (rng.nextRange(L.r[0], L.r[1]) * (1 - 0.3 * u)) / M;
      puff(x, edge[x]! - r * L.in - (u * L.back * (L.spread + mass[x]!)) / M, r, L.base, L.gain * (1 - 0.56 * u), L.dens, L.flat);
      if (k % PUFFS_PER_STEP === PUFFS_PER_STEP - 1) yield;
    }
  }
  const n1 = yield* periodicNoise(rng, W, H, 34 / M, 26 / M);
  const n2 = yield* periodicNoise(rng, W, H, 12 / M, 10 / M);
  const comb = yield* periodicNoise(rng, W, H, 11 / M, H);
  const comb2 = yield* periodicNoise(rng, W, H, 34 / M, H);
  const w1 = yield* periodicNoise(rng, W, H, 21 / M, 17 / M);
  const w2 = yield* periodicNoise(rng, W, H, 21 / M, 17 / M);
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const j = y * W + x;
      // 丸い玉の跡（石けんの泡に見える）をゆがみで消す。端数は間を補う（近い画素を取るだけだと割れ目ができて石畳に見えた）
      const yy = Math.min(H - 1.001, Math.max(0, y + 9 * (w2[j]! - 0.5)));
      const xx = x + W + 13 * (w1[j]! - 0.5);
      const xi = xx | 0;
      const yi = yy | 0;
      const fx = xx - xi;
      const fy = yy - yi;
      const i00 = yi * W + (xi & (W - 1));
      const i01 = yi * W + ((xi + 1) & (W - 1));
      const mixAt = (B: Float32Array): number => (B[i00]! * (1 - fx) + B[i01]! * fx) * (1 - fy) + (B[i00 + W]! * (1 - fx) + B[i01 + W]! * fx) * fy;
      const cover = mixAt(A);
      if (cover <= 0.02) continue;
      const e = (edge[x]! - y) * M; // 先頭から後ろへ何 m
      const sx = (x + ((((edge[x]! - y) * STORM_WIND_SLOPE) | 0))) & (W - 1);
      const n = 0.6 * n1[j]! + 0.4 * n2[j]!;
      const c = 0.55 * comb[sx]! + 0.45 * comb2[sx]!;
      let a = clamp01(cover * 1.14 - smooth(24, 178, e) * (0.12 + 0.98 * c));
      a = smooth(0.02, 0.78, a - 0.72 * (0.6 - n) * (1 - 0.55 * a)) * smooth(0, 34, y); // 絵の上の端で切れない
      if (a <= 0) continue;
      const lip = smooth(44, 5, e) * smooth(-8, 8, e);
      const v = clamp01(mixAt(C) * (0.84 + 0.56 * (n - 0.3)) * (1.1 + 0.55 * lip) + 0.06 * lip);
      const o = j * 4;
      px[o] = lerp(13, 232, v);
      px[o + 1] = lerp(21, 239, v);
      px[o + 2] = lerp(33, 248, v);
      px[o + 3] = 255 * a;
    }
    if (y % 40 === 39) yield;
  }
  return px;
}
