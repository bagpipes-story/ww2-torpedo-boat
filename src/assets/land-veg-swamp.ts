// 植生: 岸の広いマングローブの沼と、その奥の林（v0.13.17）。SWAMP_FOREST＝沼が 150 m ほど続き暗い水路が入り組む（アランデル島）・MUD_FOREST＝細い沼のすぐ後ろが暗い尾根の林（レイテ島の西岸）。
import type { PieceId } from '../config/land-kit-config';
import { CREEK_WET, creekAt, creekHole } from './land-creeks';
import { smooth } from './land-noise';
import type { LandPass } from './land-pass';
import type { LandVeg } from './land-veg';
import { FOREST_PIECES, forestPasses, paintForestFloor } from './land-veg-forest';
import type { LandZones } from './land-zones';

/** 沼の奥の端 m（ゆるく出入りする） */
const reach = (z: LandZones, m: number, x: number, d: number): number => m * (0.1 + 0.55 * z.open.at(x + 500 + 0.7 * d, 700 + d) + 0.95 * z.rag.at(x + 0.6 * d, d * 0.7 + 300));

function swamp(name: string, creeks: boolean, beltM: number, giant: number): LandVeg {
  const inSwamp = (z: LandZones, x: number, d: number, D: number): boolean => D < beltM * 1.6 && z.inland(x, d) < beltM * 2 && !z.landing(x) && D < Math.max(46, reach(z, beltM, x, d)) + 70 * (z.edge.at(x + 0.4 * d, d) - 0.5);
  const dry = (z: LandZones, x: number, d: number): boolean => !creeks || creekAt(z, x, d) < CREEK_WET;
  /** 沼の木を置く所（水際から 58 m までは岸の際 land-edge-swamp が置く。奥の川べりはここが続ける） */
  const here = (z: LandZones, x: number, d: number, D: number): boolean => (D > 58 || !z.bySea(x, d)) && inSwamp(z, x, d, D) && !z.blocked(x, d) && dry(z, x, d);
  const trees = (z: LandZones): readonly LandPass[] => [
    { id: `${name}-low`, layer: 1, cell: 8, jitter: 1, long: false, D: [5, beltM * 1.6], rule: (x, d, D) => (here(z, x, d, D) ? 'mangrove' : null) },
    { id: `${name}-top`, layer: 2, cell: 11, jitter: 0.95, long: false, D: [5, beltM * 1.6], rule: (x, d, D, r): PieceId | null => (here(z, x, d, D) && r.next() < 0.94 ? (z.tint.at(x, d) + 0.3 * r.next() > 0.74 ? 'bakau' : 'mangrove') : null) },
  ];
  const forest = forestPasses(name, { line: 1, inner: 0, giant, cove: true }, (z, x, d, D) => (D < 58 && !z.landing(x) && z.bySea(x, d)) || inSwamp(z, x, d, D) || !dry(z, x, d));
  return {
    pieces: [...FOREST_PIECES, 'mangrove', 'bakau'],
    floor: (b, z) => {
      paintForestFloor(b, z);
      if (b.D < beltM * 1.6 && b.d < beltM * 2 + 30 && !z.landing(b.x)) b.mix(b.pal.mud, 0.75 * smooth(6, -10, b.D - Math.max(46, reach(z, beltM, b.x, b.d)) + 16 * b.e));
      if (b.sw < -4 && b.D < 10) b.hole = smooth(10, 4, b.D) * creekHole(b.d); // 前の列の木は水に立つ（泥の切れ端が残らない）
      const c = creeks ? creekAt(z, b.x, b.d) : 0;
      if (c <= 0) return;
      const root = 0.5 + 0.5 * b.gr + b.e; // 泥の岸 → 底の泥が透ける浅い水。気根のまだら
      b.mix(b.pal.mud, smooth(0.05, 0.3, c));
      b.mix(b.pal.shallowSand, 0.85 * smooth(0.35, 0.8, c));
      b.mix(b.pal.mud, 0.6 * smooth(0.62, 0.9, root) * smooth(0.3, 0.6, c));
      b.lit += (1 - b.lit) * c;
      b.hole = Math.max(b.hole, c * creekHole(b.d));
    },
    passes: (z) => [...trees(z), ...forest(z)],
  };
}
export const SWAMP_FOREST: LandVeg = swamp('swampf', true, 170, 0.1);
export const MUD_FOREST: LandVeg = swamp('mudf', false, 74, 0.16);
