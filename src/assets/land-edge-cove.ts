// 岸の際: 入り江と岬の岸（v0.13.17。フォン半島・コロンバンガラ島・ギゾ島・ガダルカナル島・カミギン島）。場所の表の入り江（bays）だけ砂の浜が三日月に広がり、間は林が水際まで来て、岬は岩棚。砂と岩の色は場所の表の colors。
import type { LandEdge } from './land-edge';
import { smooth } from './land-noise';
import type { LandBrush } from './land-brush';
import { cragPasses, paintShelf } from './land-rocks';

/** 岬の岩棚の幅 m */
const SHELF_M = 15;

/** 砂: 濡れて暗い水際 → 締まった砂（ゆるい縞）→ 奥の草の根元 */
export function paintCoveSand(b: LandBrush): void {
  const { D, e, T, gr, bu, sw, pal: G } = b;
  b.set(G.wetSand);
  b.mix(G.drySand, smooth(2.5, 9 + 3 * e, D));
  b.mix(G.drySandB, 0.8 * smooth(0.3, 0.75, T + gr * 0.14) * smooth(3, 9, D));
  b.mix(G.weed, 0.26 * smooth(2.8, 0.5, Math.abs(D - sw * 0.56 - 5 * (T - 0.5))) * smooth(10, 18, sw)); // 満潮の線はつながった 1 本
  b.mix(G.scrub, 0.7 * smooth(sw - 5, sw + 2, D + 7 * e));
  b.lit = 1 + bu * 0.07;
}
export const COVE: LandEdge = {
  width: (q, b0, b1) => (q < 0 ? b0 + (SHELF_M - b0) * smooth(0.1, 0.8, -q) : b0 + (b1 - b0) * (q < 0.5 ? 0.6 * q * q : 0.15 + 0.85 * smooth(0.5, 1, q))),
  inlandM: 2,
  blendM: 6,
  paint: (b) => { paintCoveSand(b); paintShelf(b, smooth(0.12, 0.4, -b.q + 0.12 * b.e)); },
  wet: (b) => { if (b.q < 0) b.mix(b.pal.rockB, 0.7 * smooth(0.2, 0.6, -b.q) * smooth(-7, -1, b.D)); },
  pieces: ['crag', 'stone'],
  passes: (z) => cragPasses(z, 'cove'),
};
