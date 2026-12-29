// 岬の岩（v0.13.17）: 場所の表の岬（points）の先にだけ、大きい暗い塊がまとまって水際に並ぶ。浜・川べり・入り江には 1 つも置かない（ばらばらの粒はゴミに見える）。岩棚の地の描き方も。
import type { PieceId } from '../config/land-kit-config';
import { lerp, smooth, wrapDx } from './land-noise';
import type { LandBrush } from './land-brush';
import type { LandPass } from './land-pass';
import type { LandZones } from './land-zones';

/** 岬の先への近さ 0〜1 */
export function headAt(z: LandZones, x: number): number {
  let v = 0;
  for (const p of z.plan.shape.points) v = Math.max(v, 1 - Math.abs(wrapDx(x - p.x, z.plan.shore.period)) / p.halfM);
  return v;
}
/** 岩の組: 先ほど大きく、波打ち際に沿って重なる */
export function cragPasses(z: LandZones, id: string, big: PieceId = 'crag', small: PieceId = 'stone'): LandPass[] {
  return [
    { id: `${id}-crag`, layer: 0, cell: 13, jitter: 0.8, long: true, D: [-7, 7], rule: (x, _d, _D, r) => (r.next() < 1.7 * (headAt(z, x) - 0.44) ? big : null) },
    { id: `${id}-stone`, layer: 0, cell: 9, jitter: 1, long: true, D: [-7, 11], rule: (x, _d, _D, r) => (r.next() < 1.5 * (headAt(z, x) - 0.44) ? small : null) },
  ];
}
/** 岩棚の地: いまの色へ k（0〜1）だけ重ねる。割れ目・水際の暗いえぐれ・奥の草 */
export function paintShelf(b: LandBrush, k: number): void {
  if (k <= 0) return;
  const { r, g, b: bl, lit, pal: G, D } = b;
  b.set(G.rock);
  b.mix(G.rockB, 0.7 * smooth(0.55, 0.1, Math.abs(b.gr * 1.2 + b.e * 1.5)) + 0.4 * smooth(0.5, 0.85, b.T));
  b.mix(G.rockB, 0.85 * smooth(4.5, 0.8, D));
  b.mix(G.scrub, 0.85 * smooth(b.sw - 7, b.sw + 1, D + 6 * b.e));
  const shade = 1 + b.bu * 0.38;
  b.r = lerp(r, b.r, k); b.g = lerp(g, b.g, k); b.b = lerp(bl, b.b, k); b.lit = lerp(lit, shade, k);
}
