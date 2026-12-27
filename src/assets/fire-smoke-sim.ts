// 煙の玉のコマ送り（v0.13.16。Phaser に依らない）: 小さな玉の塊が膨らみ、縁からちぎれて薄れる 1 個分。色は表示側の tint（火の近くの橙 → 茶 → 灰黒）で付けるので、ここは明るい灰で描く（わずかに青み＝月の夜の海の上で茶けて見えない）。
import { SeededRng } from '../core/rng';
import { BillowCanvas, PUFF_STRIDE, P_DENS, P_ERODE, P_HEAT, P_R, P_ROT, P_U, P_V, P_X, P_Y, P_Z, billowAge, type BillowLook } from './fire-billow';

const LOOK: BillowLook = { smoke: [205, 211, 222], ambient: 0.46, key: 0.66, bump: 0.8, grain: 0.8, opacity: 0.72, crack: 0, relief: 0.16, bleed: 0, glow: 0 };

export function* simulateSmoke(seed: number, S: number, frames: number, draw: (f: number, px: Uint8ClampedArray) => void): Generator<void> {
  const rng = new SeededRng(seed);
  const cv = new BillowCanvas(S, S);
  const n = 40;
  const puffs = new Float32Array(n * PUFF_STRIDE);
  const ang = new Float32Array(n);
  const dist = new Float32Array(n);
  const r0 = new Float32Array(n);
  const spin = new Float32Array(n);
  const er = new Float32Array(n);
  const z0 = new Float32Array(n);
  const sq = rng.nextRange(0.7, 0.95);
  for (let i = 0; i < n; i++) {
    const u = Math.sqrt(rng.next());
    ang[i] = rng.nextRange(0, Math.PI * 2);
    dist[i] = S * 0.31 * u;
    r0[i] = S * (0.17 - 0.09 * u) * rng.nextRange(0.7, 1.25);
    spin[i] = rng.nextRange(-0.6, 0.6);
    er[i] = rng.nextRange(0.35, 1) * (0.6 + 0.5 * u);
    z0[i] = S * (0.08 * (1 - u) + rng.nextRange(-0.03, 0.03));
    puffs[i * PUFF_STRIDE + P_U] = rng.nextRange(0, 256);
    puffs[i * PUFF_STRIDE + P_V] = rng.nextRange(0, 256);
  }
  const age = billowAge();
  for (let f = 0; f < frames; f++) {
    const k = f / (frames - 1);
    age.opacity = 1 - 0.78 * k;
    age.soft = 1.2 + 1.4 * k;
    age.smooth = 5;
    age.swirl = 2.6 + 6 * k;
    age.fine = 1.25;
    age.cx = S / 2;
    age.cy = S / 2;
    age.spread = 1 + 0.25 * k;
    age.flow = seed * 29 + k * 6;
    for (let i = 0; i < n; i++) {
      const o = i * PUFF_STRIDE;
      const a = ang[i]! + spin[i]! * k * 0.7;
      const r = r0[i]! * (0.86 + 0.34 * k);
      const d = Math.min(dist[i]! * (0.86 + 0.3 * k), S * 0.485 - r * 1.2); // 枠の縁に掛からない
      puffs[o + P_X] = S / 2 + Math.cos(a) * d;
      puffs[o + P_Y] = S / 2 + Math.sin(a) * d * sq;
      puffs[o + P_Z] = z0[i]!;
      puffs[o + P_R] = r;
      puffs[o + P_HEAT] = 0;
      puffs[o + P_DENS] = 0.9;
      puffs[o + P_ERODE] = er[i]! * k * 0.85;
      puffs[o + P_ROT] = spin[i]! * k * 1.6;
    }
    draw(f, cv.render(puffs, n, LOOK, age));
    yield;
  }
}
