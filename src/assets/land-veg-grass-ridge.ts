// 植生: ガダルカナル島の北西（v0.13.17）。浜の裏の平地は椰子の混ざる林と岸の道（椰子の農園は目印 land-mark-coconut）、その後ろは草の禿げた尾根と、谷を埋める暗い林。島の一般の記録から（カミンボの農園と道の場所は想定）。
import { lerp, smooth } from './land-noise';
import type { LandVeg } from './land-veg';
import { FOREST_PIECES, forestPasses, paintForestFloor } from './land-veg-forest';
import type { LandZones } from './land-zones';

/** 岸の道の奥行き m。ゆるく出入りする */
const roadAt = (z: LandZones, x: number): number => 118 + 70 * z.open.at(x + 260, 300) + 8 * z.rag.at(x, 20);
/** 尾根の草 0〜1 */
const bald = (z: LandZones, x: number, d: number, D: number): number => smooth(0.6, 0.68, z.plan.crest.at(x, d) + 0.16 * (z.edge.at(x, d) - 0.5) + 0.2 * (z.tint.at(x, d) - 0.5)) * smooth(190, 250, D);

const wild = forestPasses('ridge', { line: 0.5, inner: 0, giant: 0.18 }, (z, x, d, D) => bald(z, x, d, D) > 0.45 || (d < 240 && Math.abs(z.inland(x, d) - roadAt(z, x)) < 8));
export const GRASS_RIDGE: LandVeg = {
  pieces: FOREST_PIECES,
  floor: (b, z) => {
    paintForestFloor(b, z);
    const { pal: G, D, bu, gr, T, x, d } = b;
    const g = bald(z, x, d, D);
    if (g > 0) {
      b.mix(G.grass, 0.95 * g);
      b.mix(G.grassB, 0.6 * g * smooth(0.35, 0.7, T + 0.3 * gr));
      b.lit = lerp(b.lit, 1 + bu * 0.3, g);
    }
    if (d > 240) return;
    const road = smooth(4.6, 3, Math.abs(z.inland(x, d) - roadAt(z, x))) * smooth(6, 12, b.river);
    if (road > 0) { b.mix(G.dirt, 0.9 * road); b.lit = lerp(b.lit, 1, road); }
  },
  passes: wild,
};
