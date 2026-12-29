// us_04 ブラケット海峡（1943 年 8 月・夜）。北＝コロンバンガラ島（火山の円錐・80 本を超える川・雨林）、南東＝アランデル島（マングローブの沼地）、南西＝ギゾ島（確かめられていない＝礁の縁の岸は想定）。川・岬・入り江の 1 つずつの場所と幅は、どの岸も想定。
// ヴィラの椰子の農園は島の南東の角の記録だけ＝この岸には描かない。ファーガソン水道の小島は礁の上の椰子の小島の記録から。
import { LAND_SANDS } from './land-palette-config';
import type { LandPlace } from './land-place-types';

export const BLACKETT: LandPlace = {
  north: {
    look: {
      edge: 'cove', veg: 'coneForest', relief: 'volcano', beachM: [0, 17], wanderM: [2, 26], rocks: 0, open: 0, surf: 0.45, leaf: [200, 230, 238], avg: [29, 48, 35],
      colors: { ...LAND_SANDS.volcanic, rock: [92, 90, 86], rockB: [54, 54, 54], river: [58, 78, 92], scrub: [56, 70, 44] },
    },
    coves: [420, 170, 76],
    points: [{ x: 330, halfM: 70, outM: 4 }, { x: 1230, halfM: 80, outM: 4 }, { x: 2560, halfM: 90, outM: 5 }, { x: 3560, halfM: 70, outM: 4 }, { x: 4640, halfM: 80, outM: 5 }],
    bays: [{ x: 760, halfM: 130, inM: 22 }, { x: 2130, halfM: 120, inM: 20 }, { x: 3990, halfM: 150, inM: 24 }, { x: 5300, halfM: 190, inM: 22 }],
    rivers: [{ x: 560, wM: 13, mouthM: 20, lean: 0.06 }, { x: 1010, wM: 16, mouthM: 24, lean: -0.05 }, { x: 1720, wM: 14, mouthM: 22, lean: 0.08 }, { x: 2330, wM: 18, mouthM: 28, lean: -0.06 }, { x: 2790, wM: 8, mouthM: 16, lean: -0.1 }, { x: 3330, wM: 14, mouthM: 24, lean: 0.1 }, { x: 4260, wM: 17, mouthM: 28, lean: 0.05 }, { x: 4950, wM: 14, mouthM: 22, lean: -0.08 }],
  },
  south: {
    look: {
      edge: 'swamp', veg: 'swampForest', relief: 'low', beachM: [0, 0], wanderM: [0, 30], rocks: 0, open: 0, surf: 0.5, leaf: [250, 246, 226], avg: [42, 56, 36],
      colors: { mud: [70, 64, 48], river: [72, 88, 88], floor: [36, 44, 34], shallow: [54, 78, 108], shallowSand: [80, 94, 90] },
    },
    coves: [210, 96, 46],
    parts: [
      { x0: -260, x1: 640, blendM: 60, look: { edge: 'cove', veg: 'palmForest', beachM: [3, 20], relief: 'low', surf: 0.45, wanderM: [2, 26], colors: { ...LAND_SANDS.ryukyu, rock: [120, 118, 108], rockB: [72, 70, 66] } } },
      { x0: 820, x1: 1840, blendM: 40, look: { edge: 'cove', veg: 'palmIslet', beachM: [6, 10], colors: { ...LAND_SANDS.coral, shallow: [72, 116, 128], scrub: [110, 122, 74], floor: [70, 84, 50] } } },
    ],
    bays: [{ x: 180, halfM: 170, inM: 24 }],
    points: [{ x: 420, halfM: 70, outM: 4 }],
    rivers: [{ x: 2700, wM: 10, mouthM: 14, lean: 0.16 }, { x: 3420, wM: 11, mouthM: 16, lean: -0.14 }, { x: 4680, wM: 10, mouthM: 14, lean: 0.12 }, { x: 5420, wM: 11, mouthM: 16, lean: -0.12 }],
    islets: [{ x: 1010, d: 96, rM: 26 }, { x: 1690, d: 150, rM: 34 }, { x: 1560, d: 236, rM: 20 }],
  },
};
