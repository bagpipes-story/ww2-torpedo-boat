// 燃え続ける炎のコマ送り（v0.13.16。Phaser に依らない。初めと終わりがつながる輪）: 甲板の火元から湧いた玉が風下（絵の上）へ走りながら細り、先で赤い舌になってちぎれる。
// 玉ごとの年を輪の長さで回すので、どのコマから始めても継ぎ目がない（艦ごとに始めのコマをずらして使う）。
import { FLAME_BASE_Y } from '../config/fire-art-config';
import { SeededRng } from '../core/rng';
import { BillowCanvas, PUFF_STRIDE, P_DENS, P_ERODE, P_HEAT, P_R, P_ROT, P_U, P_V, P_X, P_Y, P_Z, billowAge, type BillowLook } from './fire-billow';

const LOOK: BillowLook = { smoke: [70, 44, 34], ambient: 0.4, key: 0.6, bump: 1.05, grain: 1.45, opacity: 1.7, crack: 0.3, relief: 0.24, bleed: 0.8, glow: 0.3, halo: 0.42 };

export function* simulateFlame(seed: number, w: number, h: number, frames: number, draw: (f: number, px: Uint8ClampedArray) => void): Generator<void> {
  const rng = new SeededRng(seed);
  const cv = new BillowCanvas(w, h);
  const n = 78;
  const x0 = new Float32Array(n);
  const y0 = new Float32Array(n);
  const ph = new Float32Array(n);
  const len = new Float32Array(n);
  const r0 = new Float32Array(n);
  const sway = new Float32Array(n);
  const hot = new Float32Array(n);
  const puffs = new Float32Array(n * PUFF_STRIDE);
  // 火元は 3 つの塊（太い舌が 3 本。1 つの塊では蝋燭に見える）
  const seat = 3;
  const sx = [rng.nextRange(-0.02, 0.05), rng.nextRange(-0.2, -0.13), rng.nextRange(0.13, 0.2)];
  const sl = [1, rng.nextRange(0.55, 0.8), rng.nextRange(0.5, 0.75)];
  for (let i = 0; i < n; i++) {
    const k = i % 5 < 2 ? 0 : (i % 5) - 1 === 1 ? 1 : i % 5 === 3 ? 2 : i % seat;
    const g = rng.nextRange(-1, 1) * rng.nextRange(0.3, 1);
    x0[i] = w * (0.5 + sx[k]! + g * 0.1);
    y0[i] = h * (FLAME_BASE_Y + rng.nextRange(-0.05, 0.07));
    ph[i] = rng.next();
    len[i] = h * 0.66 * sl[k]! * (1 - 0.55 * Math.abs(g)) * rng.nextRange(0.7, 1.1);
    r0[i] = w * 0.115 * (0.8 + 0.3 * sl[k]!) * rng.nextRange(0.7, 1.2);
    sway[i] = rng.nextRange(-1, 1);
    hot[i] = rng.nextRange(0.92, 1.12) - Math.abs(g) * 0.16;
    puffs[i * PUFF_STRIDE + P_U] = rng.nextRange(0, 256);
    puffs[i * PUFF_STRIDE + P_V] = rng.nextRange(0, 256);
  }
  const age = billowAge();
  age.smooth = 0;
  // 渦は炎と一緒に上（風下）へ流れる＝舌の先がゆらめいてちぎれる。1 周で表の 1 周分だけ流す（輪の継ぎ目が出ない）
  age.swirl = 3.2;
  age.fine = 2.4;
  for (let f = 0; f < frames; f++) {
    age.cy = -(f / frames) * (256 / age.fine);
    for (let i = 0; i < n; i++) {
      const o = i * PUFF_STRIDE;
      const a = (f / frames + ph[i]!) % 1;
      const rise = Math.pow(a, 1.08);
      puffs[o + P_X] = x0[i]! + (w * 0.5 - x0[i]!) * 0.35 * rise + Math.sin(a * 5 + sway[i]! * 3) * w * 0.045 * a;
      puffs[o + P_Y] = y0[i]! - len[i]! * rise;
      puffs[o + P_R] = r0[i]! * Math.min(1, a * 5) * (1 - 0.56 * a);
      puffs[o + P_Z] = w * 0.05 * (1 - a);
      puffs[o + P_HEAT] = hot[i]! * (1 - 0.62 * a);
      puffs[o + P_DENS] = Math.min(1, a * 6) * (1 - a * a * 0.45);
      puffs[o + P_ERODE] = 0.52 * a * a;
      puffs[o + P_ROT] = sway[i]! * a * 1.4;
    }
    draw(f, cv.render(puffs, n, LOOK, age));
    yield;
  }
}
