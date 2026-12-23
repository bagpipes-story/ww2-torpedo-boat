// 礁の絵のサンゴの塊（v0.13.2。Phaser に依らない。config/shoal-art-config）: 塊 1 つは小さな丸の群れ。高さと、周りの白い砂の輪の地図を作る（色と光は assets/shoal-shape）。
import { SHOAL_HALO_M, SHOAL_HEADS_PER_HA, SHOAL_HEAD_LOBES, SHOAL_HEAD_R_M } from '../config/shoal-art-config';
import type { SeededRng } from '../core/rng';
import type { ShoalPlan } from './shoal-shape';
import { TAU, type NoiseField } from './shoal-noise';

/** サンゴの塊の高さ（0〜1）と、周りの白い砂の輪（0〜1）の地図 */
export interface HeadMap {
  readonly top: Float32Array;
  readonly halo: Float32Array;
}

/** サンゴの塊を並べて押す。塊 1 つは小さな丸の群れ（真ん中の大きい丸の周りに小さい丸＝上から見た株）。座礁の長方形の中だけ・x は周期で折り返す */
export function headMap(p: ShoalPlan, W: number, H: number, k: number, rng: SeededRng, big: NoiseField): HeadMap {
  const top = new Float32Array(W * H);
  const halo = new Float32Array(W * H);
  const n = Math.round((p.w * p.h * SHOAL_HEADS_PER_HA[p.kind]) / 10000);
  const wrap = p.padL === 0 && p.padR === 0;
  const stamp = (cx: number, cy: number, r: number, lift: number): void => {
    const out = r + SHOAL_HALO_M;
    const R = Math.ceil(out * k);
    const px = Math.round(cx * k);
    const py = Math.round(cy * k);
    for (let dy = -R; dy <= R; dy++) {
      const yy = py + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -R; dx <= R; dx++) {
        let xx = px + dx;
        if (wrap) xx = ((xx % W) + W) % W;
        else if (xx < 0 || xx >= W) continue;
        const d = Math.sqrt(dx * dx + dy * dy) / k;
        if (d >= out) continue;
        const i = yy * W + xx;
        const ha = 1 - Math.max(0, d - r) / SHOAL_HALO_M;
        if (ha > halo[i]!) halo[i] = ha;
        if (d >= r) continue;
        const q = d / r;
        const v = Math.sqrt(1 - q * q) * lift;
        if (v > top[i]!) top[i] = v;
      }
    }
  };
  for (let c = 0; c < n; c++) {
    // 塊は群れる: 大きい乱れの濃い所を 3 つの候補から選ぶ
    let x = 0;
    let y = 0;
    let best = -1;
    for (let t = 0; t < 3; t++) {
      const cx = p.padL + rng.next() * p.w;
      const cy = p.padT + rng.nextRange(0.05, p.kind === 'shore' ? 0.66 : 0.95) * p.h;
      const s = big.at(cx, cy);
      if (s > best) { best = s; x = cx; y = cy; }
    }
    const r = SHOAL_HEAD_R_M[0] + (SHOAL_HEAD_R_M[1] - SHOAL_HEAD_R_M[0]) * rng.next() ** 2.4;
    stamp(x, y, r * 0.52, 1);
    const lobes = Math.round(SHOAL_HEAD_LOBES[0] + (SHOAL_HEAD_LOBES[1] - SHOAL_HEAD_LOBES[0]) * Math.min(1, r / SHOAL_HEAD_R_M[1]));
    const stretch = rng.nextRange(0.7, 1.3);
    for (let i = 0; i < lobes; i++) {
      const a = rng.next() * TAU;
      const d = r * rng.nextRange(0.3, 0.86);
      stamp(x + Math.cos(a) * d * stretch, y + (Math.sin(a) * d) / stretch, r * rng.nextRange(0.16, 0.36), rng.nextRange(0.6, 0.95));
    }
  }
  return { top, halo };
}
