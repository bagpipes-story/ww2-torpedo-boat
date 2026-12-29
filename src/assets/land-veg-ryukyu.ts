// 植生: 沖縄の松と樫の林（v0.13.17。本部半島と屋我地島）。丘は松と樫が混ざって茂り、場所の表に fields のある岸（屋我地島）は開けた平地が小さな畑になる。
import type { PieceId } from '../config/land-kit-config';
import { LANE_HALF_M } from './land-fields';
import { lerp, smooth } from './land-noise';
import type { LandVeg } from './land-veg';
import { paintForestFloor } from './land-veg-forest';
import type { LandZones } from './land-zones';

/** 畑の所か 0〜1（草の開けた所と同じ広がり。畑の表の無い岸は 0） */
const farm = (z: LandZones, x: number, d: number, D: number): number => (z.fields ? z.grassAt(x, d, D) : 0);

export const RYUKYU: LandVeg = {
  pieces: ['under', 'ryuPine', 'itajii', 'fukugi'],
  floor: (b, z) => {
    paintForestFloor(b, z);
    if (!z.fields) return;
    const g = z.grass(b.P, b.e, b.D, b.look.open);
    if (g <= 0) return;
    const { r, g: gg, b: bl, lit } = b;
    z.fields.paint(b);
    b.r = lerp(r, b.r, g); b.g = lerp(gg, b.g, g); b.b = lerp(bl, b.b, g); b.lit = lerp(lit, b.lit, g);
  },
  passes: (z) => [
    { id: 'ryukyu-under', layer: 1, cell: 7.5, jitter: 1, long: true, D: [1, 5000], rule: (x, d, D, r) => {
      const v = Math.max(0, z.belt(x, d));
      if (D < v + 1 || z.blocked(x, d) || (D < 26 && z.belt(x, d) < 1)) return null;
      return r.next() < 1 - 1.04 * z.grassAt(x, d, D) ? 'under' : null;
    } },
    { id: 'ryukyu-canopy', layer: 2, cell: 10, jitter: 0.9, long: false, D: [6, 5000], rule: (x, d, D, r): PieceId | null => {
      const v = Math.max(0, z.belt(x, d));
      if (D < v + 6 || z.blocked(x, d) || (D < 26 && z.belt(x, d) < 1) || r.next() < z.grassAt(x, d, D)) return null;
      return z.tint.at(x, d) + (r.next() - 0.5) * 0.3 < 0.56 ? 'ryuPine' : 'itajii'; // 群れごとに
    } },
    { id: 'ryukyu-hedge', layer: 1, cell: 4, jitter: 1, long: true, D: [20, 5000], rule: (x, d, D, r) => {
      if (farm(z, x, d, D) < 0.8 || z.blocked(x, d)) return null;
      const h = z.fields!.at(x, d);
      return h.border < 1.8 && h.lane > LANE_HALF_M && r.next() < 0.7 * smooth(0.45, 0.6, z.tint.at(x * 2, d * 2)) ? 'fukugi' : null;
    } },
  ],
};
