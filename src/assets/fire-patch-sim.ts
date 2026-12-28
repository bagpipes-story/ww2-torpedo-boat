// 海の上で燃える油の面のコマ送り（v0.13.16。Phaser に依らない。初めと終わりがつながる輪）: 真上から見た、低く平たい炎の群れ。火元が不揃いに散らばり、舌がどれも風下（絵の右）へなびく。
// 前は立った炎の絵を海に並べていて、誕生日の蝋燭に見えた。油の膜（assets/fire-bits-shape の oilPixels）の上に大小を重ねて置く（systems/sink-fx）。
import { PATCH_H, PATCH_N, PATCH_W } from '../config/fire-art-config';
import { SeededRng } from '../core/rng';
import { BillowCanvas, PUFF_STRIDE, P_DENS, P_ERODE, P_HEAT, P_R, P_ROT, P_U, P_V, P_X, P_Y, P_Z, billowAge, type BillowLook } from './fire-billow';

const LOOK: BillowLook = { smoke: [46, 34, 32], ambient: 0.4, key: 0.5, bump: 1.15, grain: 1.7, opacity: 1.5, crack: 0.25, relief: 0.22, bleed: 1.1, glow: 0.15, halo: 0.5 };

export function* simulatePatch(seed: number, draw: (f: number, px: Uint8ClampedArray) => void): Generator<void> {
  const rng = new SeededRng(seed);
  const W = PATCH_W;
  const H = PATCH_H;
  const cv = new BillowCanvas(W, H);
  const seats = 13;
  const sx = new Float32Array(seats);
  const sy = new Float32Array(seats);
  const sp = new Float32Array(seats); // 火元の強さ
  for (let k = 0; k < seats; k++) {
    // 楕円の中に散らばす（真ん中ほど強く・縁は小さな火）。黄金角で偏りなく
    const u = Math.sqrt((k + 0.5) / seats);
    const a = k * 2.39996 + rng.nextRange(-0.35, 0.35);
    sx[k] = W * (0.43 + 0.33 * u * Math.cos(a));
    sy[k] = H * (0.5 + 0.33 * u * Math.sin(a));
    sp[k] = (1.12 - 0.72 * u) * rng.nextRange(0.72, 1.18);
  }
  const n = 150;
  const x0 = new Float32Array(n);
  const y0 = new Float32Array(n);
  const ph = new Float32Array(n);
  const len = new Float32Array(n);
  const r0 = new Float32Array(n);
  const sway = new Float32Array(n);
  const hot = new Float32Array(n);
  const puffs = new Float32Array(n * PUFF_STRIDE);
  for (let i = 0; i < n; i++) {
    const k = i % seats;
    const s = sp[k]!;
    const g = rng.nextRange(-1, 1) * rng.nextRange(0.2, 1);
    x0[i] = sx[k]! + rng.nextRange(-0.05, 0.05) * W * s;
    y0[i] = sy[k]! + g * H * 0.13 * s;
    ph[i] = rng.next();
    len[i] = W * 0.21 * s * (1 - 0.5 * Math.abs(g)) * rng.nextRange(0.65, 1.15);
    r0[i] = H * 0.108 * (0.55 + 0.6 * s) * rng.nextRange(0.7, 1.2);
    sway[i] = rng.nextRange(-1, 1);
    hot[i] = (0.84 + 0.24 * Math.min(1, s)) * rng.nextRange(0.94, 1.06) - Math.abs(g) * 0.12;
    puffs[i * PUFF_STRIDE + P_U] = rng.nextRange(0, 256);
    puffs[i * PUFF_STRIDE + P_V] = rng.nextRange(0, 256);
  }
  const age = billowAge();
  age.swirl = 3.4;
  age.fine = 2.6;
  for (let f = 0; f < PATCH_N; f++) {
    age.cx = (f / PATCH_N) * (256 / age.fine); // 渦は風下へ流れる（1 周で表の 1 周分＝継ぎ目なし）
    for (let i = 0; i < n; i++) {
      const o = i * PUFF_STRIDE;
      const a = (f / PATCH_N + ph[i]!) % 1;
      const rise = Math.pow(a, 1.1);
      const r = r0[i]! * Math.min(1, a * 5) * (1 - 0.66 * a);
      puffs[o + P_X] = Math.min(W - 2 - r * 1.4, x0[i]! + len[i]! * rise);
      puffs[o + P_Y] = Math.max(2 + r * 1.4, Math.min(H - 2 - r * 1.4, y0[i]! + Math.sin(a * 5 + sway[i]! * 3) * H * 0.05 * a - H * 0.05 * rise));
      puffs[o + P_R] = r;
      puffs[o + P_Z] = W * 0.02 * (1 - a);
      puffs[o + P_HEAT] = hot[i]! * (1 - 0.66 * a);
      puffs[o + P_DENS] = Math.min(1, a * 6) * (1 - a * a * 0.7);
      puffs[o + P_ERODE] = 0.12 + 0.75 * a * a;
      puffs[o + P_ROT] = sway[i]! * a * 1.4;
    }
    draw(f, cv.render(puffs, n, LOOK, age));
    yield;
  }
}
