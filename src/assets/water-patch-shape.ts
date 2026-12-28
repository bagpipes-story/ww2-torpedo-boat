// 水面のこま送りの画素: 泡の輪（柱の崩れた水が広がって網目にほどける）・水面の衝撃のうねり・縁の溶ける光（煙と命中の火は火の絵＝assets/fire-*）。
// 真上から見た絵。書くのは「α を掛け終えた色」。Phaser に依らない。
import type { PutPx } from './water-spray-field';
import { clamp01, sstep, tap, type WaterNoise } from './water-noise';

/** 雑音の山の稜線（細くつながって枝分かれする筋） */
const ridge = (f: number): number => 1 - Math.min(1, Math.abs(f - 0.5) * 4.6);

/**
 * 泡の輪: 始めは外へ走る指のついた白い円、すぐ真ん中が抜けて幅の広い輪になり、輪は枝分かれした網目（航跡のほどけた泡と同じ見え方）に裂けて、切れ端から消える。
 * 塗りつぶした白い塊を残さない（海に雲が寝ているように見えた）
 */
export function foamFrames(n: number, w: number, noise: WaterNoise, put: (f: number) => PutPx): (() => void)[] {
  const c = w / 2;
  const paint = (f: number): void => {
    const t = f / (n - 1);
    const out = put(f);
    const grow = 0.3 + 0.58 * (1 - (1 - t) ** 2.2);
    const scale = 0.62 / grow; // 泡の模様も一緒に広がる
    const hole = sstep(0.06, 0.5, t) * (0.5 + 0.14 * t); // 真ん中の抜けた所の半径（輪の半径の割合）
    const web = sstep(0.12, 0.42, t);
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5 - c) / c;
        const v = (y + 0.5 - c) / c;
        const r0 = Math.sqrt(u * u + v * v);
        if (r0 >= 1) continue;
        const inv = 1 / (r0 + 0.42); // 中心の近くでは向きを詰めない（星形の筋を作らない）
        const wob = tap(noise.fbm, 0.5 + u * 0.4, 0.5 + v * 0.4) - 0.5;
        const spike = tap(noise.fbm, 0.3 + u * inv * 0.42, 0.7 + v * inv * 0.42) - 0.5; // 向きごとの凸凹（跳ねた水の指）
        const r = (r0 + 0.3 * wob) / (grow * (1 + 0.6 * spike));
        if (r >= 1.1) continue;
        const pu = 0.5 + u * scale * 0.5;
        const pv = 0.5 + v * scale * 0.5;
        const wx = 0.16 * (tap(noise.fbm, pu + 0.2, pv + 0.6) - 0.5);
        const wy = 0.16 * (tap(noise.fbm, pu + 0.7, pv + 0.1) - 0.5);
        const lump = tap(noise.fbm, pu * 1.4 + wx, pv * 1.4 + wy);
        const vein = Math.max(ridge(tap(noise.fbm, pu * 1.7 + wx, pv * 1.7 + wy)), 0.85 * ridge(tap(noise.fbm, pu * 2.6 + 0.4 + wx, pv * 2.6 + 0.3 + wy)));
        const disc = sstep(1.06, 0.72, r) * (1 - 0.92 * sstep(hole + 0.26, hole - 0.16, r) * sstep(0.04, 0.4, t));
        const full = 0.45 + 0.7 * lump;
        const lace = vein * (0.3 + 1.0 * sstep(0.3, 0.6, lump)) + 0.55 * sstep(0.5, 0.78, lump);
        const cut = sstep(0.62 * t - 0.2, 0.62 * t + 0.16, lump + 0.22 * vein); // 薄い所から切れていく
        const a = clamp01(disc * (full + (lace - full) * web) * cut) * (1 - t) ** 0.55 * sstep(1, 0.88, r0);
        if (a < 0.008) continue;
        const L = clamp01(0.3 + 0.75 * (lump - 0.25) * (1 - 0.4 * web) + 0.35 * vein * web + 0.25 * (1 - t));
        out(x, y, (96 + 146 * L) * a, (132 + 116 * L) * a, (170 + 84 * L) * a, 255 * a);
      }
    }
  };
  return Array.from({ length: n }, (_, f) => () => paint(f));
}

/** 衝撃のうねり: 水面を走る幅の広い波（明るい前と暗い後ろ。切れ切れ＝画面の部品の輪に見えない） */
export function ripplePixels(w: number, noise: WaterNoise, out: PutPx): void {
  const c = w / 2;
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - c) / c;
      const v = (y + 0.5 - c) / c;
      const r0 = Math.sqrt(u * u + v * v);
      const r = r0 + 0.14 * (tap(noise.fbm, 0.5 + u * 0.3, 0.5 + v * 0.3) - 0.5);
      const br = 0.2 + 0.8 * sstep(0.36, 0.7, tap(noise.fbm, 0.1 + u * 0.9, 0.8 + v * 0.9));
      const front = Math.exp(-(((r - 0.8) / 0.11) ** 2)) * br;
      const tail = Math.exp(-(((r - 0.56) / 0.13) ** 2)) * 0.4 * br;
      const dark = Math.exp(-(((r - 0.7) / 0.07) ** 2)) * 0.22 * br;
      const a = clamp01(front * 0.75 + tail + dark) * sstep(1, 0.95, r0);
      if (a < 0.006) continue;
      const b = clamp01((front * 0.75 + tail) / (front * 0.75 + tail + dark + 1e-4));
      out(x, y, (14 + 176 * b) * a, (22 + 190 * b) * a, (38 + 196 * b) * a, 255 * a);
    }
  }
}

/** 縁の溶ける丸い光（足し算の光。照明弾の芯・探照灯の光源・海の照り返し） */
export function glowPixels(w: number, out: PutPx): void {
  const c = w / 2;
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const r = Math.sqrt((x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2) / c;
      if (r >= 1) continue;
      const g = (1 - r) ** 2 * 0.55 + Math.exp(-((r / 0.16) ** 2)) * 0.45;
      const k = 255 * g * sstep(1, 0.8, r);
      out(x, y, k, k, k, k * 0.2);
    }
  }
}
