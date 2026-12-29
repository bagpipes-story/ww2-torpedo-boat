// us_06・jp_04 レイテ島の西岸 パロンポン（1944 年 12 月・夜）。記録: 岸はマングローブと泥の礁原・後ろは険しい暗い尾根。浜の色と幅・椰子の林・桟橋は確かめられていない（揚陸地点の短い浜は想定）。川の場所と幅も想定（この岸の川の記録は見つかっていない）。
import { LAND_SANDS } from './land-palette-config';
import type { LandLook, LandPlace } from './land-place-types';

const LOOK: LandLook = {
  edge: 'mudflat', veg: 'mudForest', relief: 'ranges', beachM: [7, 34], wanderM: [0, 21], rocks: 0, open: 0, surf: 0.2, leaf: [222, 218, 192], avg: [32, 46, 31],
  colors: { ...LAND_SANDS.volcanic, mud: [104, 95, 80], wetSand: [132, 121, 104], flood: [118, 132, 144], river: [58, 78, 102], shallow: [58, 84, 110], shallowSand: [92, 98, 92] },
};
const COVES = [260, 110, 52];
const RIVERS = [{ x: 900, wM: 15, mouthM: 44, lean: 0.12 }, { x: 5150, wM: 15, mouthM: 46, lean: -0.12 }];
export const LEYTE_US06: LandPlace = { south: { look: LOOK, coves: COVES, rivers: RIVERS } };
/** 揚陸地点（輸送船の前）だけ砂の浜と椰子 */
export const LEYTE_JP04: LandPlace = {
  south: {
    look: LOOK, coves: COVES, rivers: RIVERS, bays: [{ x: 3200, halfM: 460, inM: 14 }],
    parts: [{ x0: 2780, x1: 3620, blendM: 120, look: { edge: 'cove', beachM: [10, 30], surf: 0.6 } }],
  },
};
