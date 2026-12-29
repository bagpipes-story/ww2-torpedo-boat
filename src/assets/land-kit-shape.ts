// 陸の部品の形（v0.13.17。Phaser にも canvas にも依らない）: 樹冠（丸い葉の塊の集まり）・岩（角ばった塊）・椰子（葉を 1 枚ずつ）を、高さ・覆い・濃淡の配列に。明暗と影は assets/land-kit・land-sprite。
import type { PieceSpec } from '../config/land-kit-config';
import type { SeededRng } from '../core/rng';
import { clamp01, smooth } from './land-noise';

/** 葉の塊の集まり（岩は角ばった塊）: 高さ px と覆い */
export function* crown(spec: PieceSpec, R: number, n: number, rng: SeededRng, ht: Float32Array, cov: Float32Array, tone: Float32Array): Generator<void> {
  const c = n / 2, rock = spec.kind === 'rock';
  const N = spec.lobes, L = new Float32Array(N * 7);
  const ox = rng.nextRange(0, 6.28), sq = rng.nextRange(0.82, 1);
  for (let i = 0; i < spec.lobes; i++) {
    const a = ox + i * 2.399, q = Math.sqrt((i + 0.35) / spec.lobes) * (1 - spec.lobeR) * R * 1.04;
    const r = R * spec.lobeR * rng.nextRange(0.78, 1.16);
    L.set([c + Math.cos(a) * q + rng.nextRange(-1, 1) * R * 0.07, c + Math.sin(a) * q * sq + rng.nextRange(-1, 1) * R * 0.07, r, R * 0.62 * (1 - (q / R) ** 2) + rng.nextRange(0, 0.2) * R, rng.nextRange(0.9, 1.1), rng.nextRange(-0.6, 0.6), rng.nextRange(-0.6, 0.6)], i * 7);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (x === 0 && y % 32 === 31) yield;
    const o = y * n + x;
    let best = 0, cv = 0, tn = 1;
    for (let q = 0; q < N * 7; q += 7) {
      const dx = x + 0.5 - L[q]!, dy = y + 0.5 - L[q + 1]!, r = L[q + 2]!;
      if (dx > r + 1 || dy > r + 1 || dx < -r - 1 || dy < -r - 1) continue;
      const h0 = L[q + 3]!, t = L[q + 4]!, sx = L[q + 5]!, sy = L[q + 6]!;
      const d = rock ? 0.6 * Math.max(Math.abs(dx + dy * sx * 0.6), Math.abs(dy - dx * sy * 0.6)) + 0.45 * Math.sqrt(dx * dx + dy * dy) : Math.sqrt(dx * dx + dy * dy);
      if (d > r + 1) continue;
      cv = Math.max(cv, clamp01(r - d + 0.5));
      const h = h0 + (rock ? r * 0.7 * smooth(r, r * 0.45, d) + dx * 0.15 * sx : Math.sqrt(Math.max(0, r * r - d * d)) * 0.95);
      if (h > best) { best = h; tn = t; }
    }
    ht[o] = best + (rng.next() - 0.5) * spec.leaf * (rock ? 0.8 : 1.5);
    cov[o] = cv;
    tone[o] = tn * (0.58 + 0.42 * smooth(0.1 * R, 0.85 * R, best));
  }
}

/** 椰子: 細い葉を 1 枚ずつ（真ん中が高く、先で垂れる） */
export function fronds(spec: PieceSpec, R: number, n: number, rng: SeededRng, ht: Float32Array, cov: Float32Array, tone: Float32Array): void {
  const c = n / 2;
  const base = rng.nextRange(0, 6.28);
  const w0 = R * 0.15;
  for (let k = 0; k < spec.lobes; k++) {
    const a = base + (k / spec.lobes) * 6.283 + rng.nextRange(-0.2, 0.2), len = R * rng.nextRange(0.74, 1.08), bend = rng.nextRange(-0.5, 0.5);
    const t0 = rng.nextRange(0.86, 1.1);
    const steps = Math.ceil(len * 1.6);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, ang = a + bend * u * u, q = u * len;
      const px = c + Math.cos(ang) * q, py = c + Math.sin(ang) * q;
      const w = w0 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.86)), 0.7) + 0.3;
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      const z = R * (0.7 + 0.25 * u - 0.75 * u * u);
      const m = Math.ceil(w + 1);
      for (let yy = Math.floor(py - m); yy <= py + m; yy++) for (let xx = Math.floor(px - m); xx <= px + m; xx++) {
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const dx = xx + 0.5 - px, dy = yy + 0.5 - py, e = dx * nx + dy * ny, al = Math.abs(dx * Math.cos(ang) + dy * Math.sin(ang));
        if (al > 1.1) continue;
        const cv = clamp01(w - Math.abs(e) + 0.5);
        if (cv <= 0) continue;
        const o = yy * n + xx, h = z - Math.abs(e) * 0.7;
        cov[o] = Math.max(cov[o]!, cv);
        if (h > ht[o]!) { ht[o] = h; tone[o] = t0 * (0.72 + 0.4 * u) * (0.86 + 0.22 * Math.sin(q * 1.9 + Math.abs(e) * 1.4)); }
      }
    }
  }
}
