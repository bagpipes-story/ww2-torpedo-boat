// us_03 フォン半島（1943 年・夜）の岸。記録: 狭い黒い砂の浜・両端のサンゴの岬・密林が水際まで・川が多い（docs は v0.13.17 の調べ）。クナイの草地は浜の近くに記録あり。入り江と岬と川の場所は想定。
import { LAND_SANDS } from './land-palette-config';
import type { LandPlace } from './land-place-types';

export const HUON: LandPlace = {
  south: {
    look: {
      edge: 'cove', veg: 'rainforest', relief: 'terraces', beachM: [9, 30], wanderM: [6, 24], rocks: 0, open: 0.5, surf: 1, leaf: [262, 254, 222], avg: [50, 65, 39],
      colors: { ...LAND_SANDS.huon, rock: [122, 122, 114], rockB: [66, 66, 64], river: [82, 100, 88], grass: [140, 144, 86], grassB: [118, 130, 74] },
    },
    coves: [620, 240, 90],
    points: [{ x: 640, halfM: 90, outM: 5 }, { x: 1190, halfM: 70, outM: 4 }, { x: 2360, halfM: 90, outM: 5 }, { x: 3290, halfM: 100, outM: 5 }, { x: 4180, halfM: 80, outM: 4 }, { x: 5400, halfM: 100, outM: 5 }, { x: 5900, halfM: 60, outM: 3 }],
    bays: [{ x: 910, halfM: 230, inM: 27 }, { x: 2060, halfM: 250, inM: 25 }, { x: 2840, halfM: 380, inM: 28 }, { x: 5010, halfM: 300, inM: 24 }],
    rivers: [{ x: 1620, wM: 18, mouthM: 34, lean: -0.14, spitM: 62 }, { x: 3860, wM: 17, mouthM: 40, lean: 0.18, spitM: -74 }],
  },
};
