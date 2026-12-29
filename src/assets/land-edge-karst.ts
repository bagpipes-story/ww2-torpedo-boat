// 岸の際: 石灰岩の低い崖と、その間の小さな白い入り江（v0.13.17。ボホール島の南東）。崖は水際の暗いえぐれ・明るい縁・割れ目の入った灰色の棚、入り江は明るいサンゴの砂の三日月。
import type { LandEdge } from './land-edge';
import { paintCoveSand } from './land-edge-cove';
import { lerp, smooth } from './land-noise';
import { cragPasses } from './land-rocks';

const CLIFF_M: readonly [number, number] = [9, 18];

export const KARST: LandEdge = {
  width: (q, b0, b1) => (q < 0.45 ? CLIFF_M[0] + (CLIFF_M[1] - CLIFF_M[0]) * smooth(0.3, -0.6, q) : lerp(CLIFF_M[0], b0 + (b1 - b0) * smooth(0.5, 1, q), smooth(0.45, 0.62, q))),
  inlandM: 3,
  blendM: 4,
  paint: (b) => {
    paintCoveSand(b);
    const k = smooth(0.6, 0.5, b.q + 0.1 * b.e);
    if (k <= 0) return;
    const { r, g, b: bl, lit, pal: G, sw } = b, D = b.D + 2.4 * b.gr + 5 * b.e;
    b.set(G.rock);
    b.mix(G.rockB, 0.6 * smooth(0.4, 0.05, Math.abs(b.gr * 1.1 + b.e * 1.7)) + 0.3 * smooth(0.5, 0.85, b.T));
    b.mix(G.rockB, 0.95 * smooth(3.6, 1.6, D)); // えぐれ
    b.mix(G.scrub, 0.9 * smooth(sw - 5, sw + 1, D));
    const lip = smooth(2.4, 4.2, D) * smooth(8, 5, D);
    b.r = lerp(r, b.r, k); b.g = lerp(g, b.g, k); b.b = lerp(bl, b.b, k); b.lit = lerp(lit, 1 + 0.26 * b.bu + 0.3 * lip, k);
  },
  wet: (b) => { b.mix(b.pal.rockB, 0.8 * smooth(0.6, 0.4, b.q) * smooth(-6, -0.5, b.D)); },
  pieces: ['coralBlock', 'coralStone'],
  passes: (z) => cragPasses(z, 'karst', 'coralBlock', 'coralStone'),
};
