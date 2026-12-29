// us_05 スリガオ海峡の入口（1944 年 10 月・半月の夜）。北＝ボホール島の南東（白いサンゴの砂の浜・石灰岩の崖・椰子。今の記録）、南東の角＝カミギン島（火山・暗い砂と岩・椰子が岸まで。1948 年からの溶岩は描かない）。
import { LAND_SANDS } from './land-palette-config';
import type { LandPlace } from './land-place-types';

export const SURIGAO: LandPlace = {
  north: {
    look: {
      edge: 'karst', veg: 'palmCove', relief: 'karst', beachM: [8, 34], wanderM: [0, 9], rocks: 0, open: 0, surf: 0.7, avg: [38, 52, 38],
      colors: { ...LAND_SANDS.coral, rock: [146, 146, 138], rockB: [78, 80, 80], grass: [142, 148, 92], grassB: [116, 130, 78], river: [66, 90, 102] },
    },
    coves: [300, 110, 50],
    points: [{ x: 330, halfM: 90, outM: 5 }, { x: 1080, halfM: 120, outM: 5 }, { x: 2140, halfM: 110, outM: 5 }, { x: 3010, halfM: 80, outM: 4 }, { x: 3960, halfM: 120, outM: 5 }, { x: 5060, halfM: 110, outM: 5 }, { x: 6050, halfM: 120, outM: 5 }],
    bays: [{ x: 720, halfM: 180, inM: 28 }, { x: 1620, halfM: 260, inM: 30 }, { x: 2590, halfM: 150, inM: 27 }, { x: 3480, halfM: 220, inM: 30 }, { x: 4560, halfM: 240, inM: 28 }, { x: 5560, halfM: 210, inM: 30 }],
    rivers: [{ x: 4740, wM: 13, mouthM: 22, lean: 0.12, spitM: 30 }],
    marks: [{ id: 'hamlet', x: 1690, d: 112, rM: 62 }],
  },
  south: {
    look: {
      edge: 'cove', veg: 'palmForest', relief: 'volcano', beachM: [8, 24], wanderM: [0, 24], rocks: 0, open: 0, surf: 0.8, leaf: [236, 246, 232], avg: [40, 56, 37],
      colors: { ...LAND_SANDS.volcanic, wetSand: [58, 56, 58], drySand: [92, 88, 86], drySandB: [78, 74, 74], rock: [74, 72, 72], rockB: [44, 44, 48], shallow: [58, 88, 102] },
    },
    points: [{ x: 5330, halfM: 110, outM: 5 }, { x: 5960, halfM: 90, outM: 5 }],
    bays: [{ x: 5640, halfM: 170, inM: 26 }, { x: 6260, halfM: 160, inM: 24 }],
  },
};
