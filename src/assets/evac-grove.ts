// 岩の絵の上の部品（v0.13.17。jp_03。Phaser に依らない）: 木立ち（まわりの林より少し高い木を寄せた物。陸の部品 land-kit と同じ形と光）・海の岩と岸の岩（上が平らで根元がえぐれた石灰岩）。
import { GROVE_COLOR, ROCK_LIMESTONE, SHRUB_COLOR } from '../config/evac-art-config';
import { PIECE_SHADOW_RGB } from '../config/land-kit-config';
import type { LandRgb } from '../config/land-palette-config';
import { MOON_DIR } from '../config/relief-art-config';
import type { SeededRng } from '../core/rng';
import { limestone, type RockCells, type RockSheet } from './evac-rock';
import { lightRelief } from './land-kit';
import { clamp01, lerp, smooth } from './land-noise';
import { blit, spriteOf, type LandSprite } from './land-sprite';

/** 影の伸びる割合（半径に対して） */
const REACH = 0.42;
type Tone = readonly [LandRgb, LandRgb];

/** 樹冠の塊の絵 1 つ: 半径 m・葉の塊 1 つの大きさ m・色の幅。葉の塊を 1 つずつ重ねる（大きい木立ちでも塊の広さの分だけ計算する） */
function* crownOf(s: number, rng: SeededRng, rM: number, lobeM: number, [a, b]: Tone): Generator<void, LandSprite> {
  const R = rM * s, n = Math.ceil(R * (2.2 + 1.7 * REACH)) + 8, c = n / 2, lobes = Math.max(5, Math.round((rM / lobeM) ** 2 * 2.1)), size = Math.min(0.46, lobeM / rM);
  const [ht, cov, tone] = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n).fill(1)];
  const turn = rng.nextRange(0, 6.28), sq = rng.nextRange(0.84, 1);
  for (let i = 0; i < lobes; i++) {
    const an = turn + i * 2.399, q = Math.sqrt((i + 0.35) / lobes) * (1 - size) * R * 1.04, r = R * size * rng.nextRange(0.78, 1.16);
    const cx = c + Math.cos(an) * q + rng.nextRange(-1, 1) * R * 0.06, cy = c + Math.sin(an) * q * sq + rng.nextRange(-1, 1) * R * 0.06;
    const h0 = R * 0.6 * (1 - (q / R) ** 2) + rng.nextRange(0, 0.18) * R, t = rng.nextRange(0.9, 1.1), m = Math.ceil(r + 1);
    for (let y = Math.max(0, Math.floor(cy - m)); y <= Math.min(n - 1, cy + m); y++) for (let x = Math.max(0, Math.floor(cx - m)); x <= Math.min(n - 1, cx + m); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d > r + 0.5) continue;
      const o = y * n + x, h = h0 + Math.sqrt(Math.max(0, r * r - d * d)) * 0.95;
      cov[o] = Math.max(cov[o]!, clamp01(r - d + 0.5));
      if (h > ht[o]!) { ht[o] = h; tone[o] = t; }
    }
  }
  yield;
  for (let o = 0; o < ht.length; o++) if (cov[o]! > 0) { tone[o] = tone[o]! * (0.58 + 0.42 * smooth(0.1 * R, 0.85 * R, ht[o]!)); ht[o] = ht[o]! + (rng.next() - 0.5) * 1.05; }
  const m = rng.next(), px = new Uint8ClampedArray(n * n * 4);
  yield* lightRelief(px, n, n, ht, cov, (o) => tone[o]!, [lerp(a[0], b[0], m), lerp(a[1], b[1], m), lerp(a[2], b[2], m)]);
  return yield* spriteOf(n, n, px, cov, [R * REACH, R * REACH]);
}
/** 高い木の形違い（まわりの林の樹冠と同じくらいの大きさ 7〜11 m） */
export function* crowns(sh: RockSheet, rng: SeededRng): Generator<void, LandSprite[]> {
  const out: LandSprite[] = [];
  for (let k = 0; k < 9; k++) out.push(yield* crownOf(sh.s, rng, 7.2 + (k % 5) * 0.95, 4, GROVE_COLOR));
  return out;
}
/** 木立ち 1 つ: 中心 m・半径 m。高い木を寄せて植える（1 つの丸い塊に見えない）。奥から順に置く */
export function* grove(sh: RockSheet, rng: SeededRng, kit: readonly LandSprite[], x: number, y: number, rM: number): Generator<void> {
  // 林の上へ落ちる影（下の陸の絵は別の 1 枚なので、影の色をそのまま重ねる）
  const ox = x - (MOON_DIR[0] / MOON_DIR[2]) * 5, oy = y - (MOON_DIR[1] / MOON_DIR[2]) * 5;
  yield* sh.under(ox - rM * 1.2, oy - rM * 1.2, ox + rM * 1.2, oy + rM * 1.2, (px0, py0, o) => sh.over(o, PIECE_SHADOW_RGB, 0.36 * smooth(1.08, 0.6, Math.sqrt((px0 - ox) ** 2 + (py0 - oy) ** 2) / rM)));
  const n = Math.max(3, Math.round((rM / 8.2) ** 2)), turn = rng.nextRange(0, 6.28), at: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = turn + i * 2.399, q = Math.sqrt((i + 0.4) / n) * Math.max(3, rM - 8);
    at.push([x + Math.cos(a) * q + rng.nextRange(-2.4, 2.4), y + Math.sin(a) * q * 0.9 + rng.nextRange(-2.4, 2.4)]);
  }
  at.sort((p, q) => p[1] - q[1]);
  for (const [cx, cy] of at) blit(sh.out, kit[Math.floor(rng.next() * kit.length)]!, (cx - sh.x0) * sh.s, (cy - sh.y0) * sh.s, true);
  yield;
}
/** 低い木（岩の棚に生える）の形違い。大きさは 3〜7 m */
export function* shrubs(sh: RockSheet, rng: SeededRng): Generator<void, LandSprite[]> {
  const out: LandSprite[] = [];
  for (let k = 0; k < 8; k++) out.push(yield* crownOf(sh.s, rng, 3 + k * 0.6, 2.4, SHRUB_COLOR));
  return out;
}
export const plant = (sh: RockSheet, sp: LandSprite, x: number, y: number): void => blit(sh.out, sp, (x - sh.x0) * sh.s, (y - sh.y0) * sh.s, false);

const C = new Float32Array(3);
/** 岩 1 つ: 中心 m・半径 m・頭の草の濃さ。輪郭は角度の波、面は割れ目 */
export function* boulder(sh: RockSheet, cells: RockCells, rng: SeededRng, x: number, y: number, r: number, grass = 0): Generator<void> {
  const [p1, p2, p3] = [rng.nextRange(0, 6.28), rng.nextRange(0, 6.28), rng.nextRange(0, 6.28)], sq = rng.nextRange(0.78, 0.94), top = r * rng.nextRange(0.5, 0.66);
  yield* sh.each(x - r * 1.2, y - r * 1.2, x + r * 1.2, y + r * 1.2, (px, py, o) => {
    const dx = px - x, dy = (py - y) / sq, d = Math.sqrt(dx * dx + dy * dy), a = Math.atan2(dy, dx);
    const R = r * (0.95 + 0.09 * Math.sin(2 * a + p1) + 0.06 * Math.sin(3 * a + p2) + 0.045 * Math.sin(5 * a + p3)), e = R - d;
    if (e < -1) return;
    const c = cells.at(px + x * 3.1, py), f = sh.fine.at(px, py), q = d / R;
    const z = top * (0.5 * smooth(1.02, 0.86, q) + 0.36 * smooth(0.9, 0.42, q) + 0.26 * (c.id - 0.5)) - 0.09 * r * (1 - smooth(0, 1, c.gap)) + 0.5 * f;
    const k = 1 - q;
    limestone(sh, px, py, c.id, 1.4 * k, ROCK_LIMESTONE, C);
    if (grass > 0) { const g = grass * smooth(0.62, 0.4, q + 0.3 * (f - 0.5)); C[0] = lerp(C[0]!, 92, g); C[1] = lerp(C[1]!, 118, g); C[2] = lerp(C[2]!, 62, g); }
    sh.put(o, Math.max(0.6, z), Math.min(1, Math.max(0, e * sh.s + 0.5)), C[0]!, C[1]!, C[2]!);
  });
}
