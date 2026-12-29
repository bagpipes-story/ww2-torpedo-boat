// 岸の際の砂の地（v0.13.17）: 濡れた砂 → 乾いた砂（満潮の線の流れ藻）。石灰岩の岸（land-edge-notch）の小さな浜が使う。
import type { LandBrush } from './land-brush';
import { smooth } from './land-noise';

/** veg は砂の終わり m */
export function paintSand(b: LandBrush, veg: number): void {
  const { D, e, T, gr, bu, pal: G } = b;
  b.set(G.wetSand);
  b.mix(G.drySand, smooth(3, 10 + 4 * e, D));
  b.mix(G.drySandB, 0.75 * smooth(0.35, 0.8, T + gr * 0.12));
  b.mix(G.weed, 0.3 * (1 - smooth(0.4, 2.6, Math.abs(D - veg * 0.5 - 2 - 5 * (T - 0.5)))) * smooth(8, 14, veg));
  b.lit = 1 + bu * 0.09;
}
