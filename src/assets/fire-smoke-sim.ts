// 煙の玉のコマ送り（v0.13.16。Phaser に依らない）: 大きい丸いうねりに小さいうねりが乗った塊が、膨らみ、縁から柔らかく薄れて穴が空く 1 個分。渦は弱く・大きく（細かい渦で引き伸ばすと、煙が毛や羊毛に見えた）。
// 色は表示側の tint（火の近くの橙 → 茶 → 灰黒）で付けるので、ここは明るい灰で描く（わずかに青み＝月の夜の海の上で茶けて見えない）。
import { SeededRng } from '../core/rng';
import { BillowCanvas, PUFF_STRIDE, P_DENS, P_ERODE, P_HEAT, P_R, P_ROT, P_U, P_V, P_X, P_Y, P_Z, billowAge, type BillowLook } from './fire-billow';

const LOOK: BillowLook = { smoke: [205, 211, 222], ambient: 0.22, key: 1.02, bump: 0.7, grain: 0.5, opacity: 0.9, crack: 0, relief: 0.1, bleed: 0, glow: 0 };
/** 大きいうねりの数と、縁と面に乗る小さいうねりの数 */
const BIG = 7;
const SMALL = 17;

export function* simulateSmoke(seed: number, S: number, frames: number, draw: (f: number, px: Uint8ClampedArray) => void): Generator<void> {
  const rng = new SeededRng(seed);
  const cv = new BillowCanvas(S, S);
  const n = BIG + SMALL;
  const puffs = new Float32Array(n * PUFF_STRIDE);
  const ang = new Float32Array(n);
  const dist = new Float32Array(n);
  const r0 = new Float32Array(n);
  const spin = new Float32Array(n);
  const er = new Float32Array(n);
  const z0 = new Float32Array(n);
  const sq = rng.nextRange(0.78, 0.96);
  const turn = rng.nextRange(0, Math.PI * 2);
  for (let i = 0; i < n; i++) {
    const big = i < BIG;
    const u = big ? (i === 0 ? 0 : rng.nextRange(0.45, 0.62)) : rng.nextRange(0.35, 1);
    ang[i] = big ? turn + ((i - 1) / (BIG - 1)) * Math.PI * 2 + rng.nextRange(-0.35, 0.35) : rng.nextRange(0, Math.PI * 2);
    dist[i] = S * 0.315 * u;
    r0[i] = S * (big ? rng.nextRange(0.15, 0.19) : rng.nextRange(0.07, 0.115));
    spin[i] = rng.nextRange(-0.4, 0.4);
    er[i] = rng.nextRange(0.3, 1) * (0.55 + 0.6 * u);
    z0[i] = S * (0.1 * (1 - u) + (big ? 0 : 0.035) + rng.nextRange(-0.02, 0.02)); // 真ん中が盛り上がり、小さいうねりはその面に乗る
    puffs[i * PUFF_STRIDE + P_U] = rng.nextRange(0, 256);
    puffs[i * PUFF_STRIDE + P_V] = rng.nextRange(0, 256);
  }
  const age = billowAge();
  for (let f = 0; f < frames; f++) {
    const k = f / (frames - 1);
    age.opacity = 1 - 0.74 * k;
    age.soft = 1.05 + 1.35 * k;
    age.smooth = 4;
    age.swirl = 1.6 + 3.4 * k;
    age.fine = 0.5;
    age.cx = S / 2;
    age.cy = S / 2;
    age.spread = 1 + 0.25 * k;
    age.flow = seed * 29 + k * 3;
    for (let i = 0; i < n; i++) {
      const o = i * PUFF_STRIDE;
      const a = ang[i]! + spin[i]! * k * 0.6;
      const r = r0[i]! * (0.9 + 0.32 * k);
      const d = Math.min(dist[i]! * (0.88 + 0.26 * k), S * 0.485 - r * 1.2); // 枠の縁に掛からない
      puffs[o + P_X] = S / 2 + Math.cos(a) * d;
      puffs[o + P_Y] = S / 2 + Math.sin(a) * d * sq;
      puffs[o + P_Z] = z0[i]!;
      puffs[o + P_R] = r;
      puffs[o + P_HEAT] = 0;
      puffs[o + P_DENS] = i < BIG ? 1 : 0.52;
      puffs[o + P_ERODE] = er[i]! * k * 0.62;
      puffs[o + P_ROT] = spin[i]! * k * 1.2;
    }
    draw(f, cv.render(puffs, n, LOOK, age));
    yield;
  }
}
