// 林の中のクナイの草地（v0.13.17。フォン半島）: 丸い入り江のような縁の、明るい背の高い草の開けた所。形は斜めに引いた 2 つのゆるい乱れの和＝格子の向きが見えない。
import type { LandBrush } from './land-brush';
import { lerp, Noise2, smooth } from './land-noise';
import type { LandZones } from './land-zones';

const made = new WeakMap<LandZones, readonly [Noise2, Noise2, Noise2]>();
const noises = (z: LandZones): readonly [Noise2, Noise2, Noise2] => {
  const { seed, period: P } = z.plan.shore;
  let n = made.get(z);
  if (!n) made.set(z, (n = [new Noise2(seed + 97, P, 260, 210), new Noise2(seed + 98, P, 230, 240), new Noise2(seed + 99, P, 70)]));
  return n;
};
/** 草地 0〜1（open は表の多さ） */
export function kunaiAt(z: LandZones, x: number, d: number, open: number): number {
  const f = z.inland(x, d);
  if (open <= 0 || f < 70) return 0;
  const [a, b, c] = noises(z);
  const t = lerp(0.76, 0.58, open), v0 = 0.42 * a.at(x + 0.75 * d, d);
  if (v0 < t - 0.61) return 0; // 残りが一番高くても届かない
  const v1 = v0 + 0.42 * b.at(x - 0.6 * d + 1300, d + 700);
  if (v1 < t - 0.19) return 0;
  const v = v1 + 0.16 * c.at(x + 0.3 * d, d);
  return v < t - 0.03 || z.closedAt(x, d) ? 0 : smooth(t, t + 0.022, v) * smooth(70, 110, f);
}
/** 草の画素: 風になびいた筋と、湿った濃い所 */
export function paintKunai(b: LandBrush, g: number): void {
  if (g <= 0) return;
  const { pal: G, T, gr, bu, e } = b;
  b.mix(G.grass, 0.96 * g);
  b.mix(G.grassB, 0.75 * g * smooth(0.4, 0.68, T + gr * 0.14 + e * 0.2));
  b.lit = lerp(b.lit, 1 + bu * 0.15 + gr * 0.05, g);
}
