// 岸の際: 環礁の白い広い浜（v0.13.17。ウェーク島）。浅い礁の棚（緑がかった明るい水に、暗いサンゴのまだらと砂の溝）→ 濡れた礁の縁 → 暖かい白のサンゴの砂 → 波が打ち上げた礫の土手（低い盛り上がり。1 本につながる）。大きな岩は表の岬だけ。
import type { LandRgb } from '../config/land-palette-config';
import type { LandEdge } from './land-edge';
import { smooth } from './land-noise';
import { cragPasses, paintShelf } from './land-rocks';

/** サンゴの塊の色・砂の溝の数（岸の 1 周 6,000 m で割り切れる） */
const HEAD: LandRgb = [70, 96, 86];
const GROOVES = 200;

export const CORAL: LandEdge = {
  width: (q, b0, b1) => (q < 0 ? b0 : b0 + (b1 - b0) * smooth(0, 0.9, q)),
  inlandM: 3,
  blendM: 14,
  reefM: 24,
  paint: (b) => {
    const { D, e, T, gr, bu, sw, pal: G } = b;
    b.set(G.wetSand);
    b.mix(G.drySand, smooth(3, 13 + 6 * e, D));
    b.mix(G.drySandB, 0.75 * smooth(0.4, 0.8, T + gr * 0.16));
    const t = D - sw * 0.74 - 8 * (T - 0.5) - 5 * e; // 礫の土手: 海の側が月に明るい
    const bank = smooth(12, 0, Math.abs(t));
    b.mix(G.rock, 0.55 * bank * smooth(-0.5, 0.4, gr));
    b.lit = 1 + bu * (0.07 + 0.3 * bank) + 0.16 * smooth(-9, -3, t) * smooth(2, -2, t) - 0.2 * smooth(0, 4, t) * smooth(12, 6, t);
    paintShelf(b, 0.8 * smooth(0.12, 0.5, -b.q + 0.12 * e) * smooth(18, 10, D));
  },
  wet: (b) => {
    const { D, e, gr, T, pal: G } = b, groove = Math.sin((b.x * GROOVES * 6.2832) / 6000 + 4 * T + 5 * e); // 海へ向かう砂の溝
    b.set(G.shallow);
    b.mix(G.shallowSand, 0.7 * smooth(0.3, 0.9, groove) + 0.75 * smooth(-7, -1, D));
    b.mix(HEAD, 0.75 * smooth(0.12, 0.45, gr + 0.7 * e) * smooth(0.5, -0.2, groove) * smooth(-2, -6, D));
    b.mix(G.wetSand, 0.6 * smooth(-3, -0.5, D));
  },
  pieces: ['coralBlock'],
  passes: (z) => cragPasses(z, 'coral', 'coralBlock', 'coralBlock'),
};
