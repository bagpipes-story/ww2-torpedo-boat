// jp_01 カミンボ（ガダルカナル島の北西。1942 年 12 月・夜）。記録: 細かい砂の浜・平野の椰子の林と岸の道・すぐ後ろの険しい尾根と谷（草から林まで。島の一般の記録。カミンボの椰子と川と、灰色の砂の色は想定）。
import { LAND_SANDS } from './land-palette-config';
import type { LandPlace } from './land-place-types';

export const GUADALCANAL: LandPlace = {
  south: {
    look: {
      edge: 'cove', veg: 'grassRidge', relief: 'ridges', beachM: [14, 40], wanderM: [2, 22], rocks: 0, open: 0, surf: 0.95, avg: [65, 77, 51],
      colors: { ...LAND_SANDS.volcanic, wetSand: [96, 94, 90], drySand: [156, 150, 140], drySandB: [136, 130, 120], rock: [112, 110, 104], rockB: [66, 66, 64], grass: [148, 146, 92], grassB: [120, 128, 74], dirt: [150, 138, 112], river: [66, 86, 94] },
    },
    coves: [900, 380, 130],
    points: [{ x: 500, halfM: 110, outM: 5 }, { x: 5420, halfM: 110, outM: 5 }],
    bays: [{ x: 1200, halfM: 430, inM: 26 }, { x: 2900, halfM: 900, inM: 20 }, { x: 4700, halfM: 460, inM: 27 }],
    rivers: [{ x: 1900, wM: 20, mouthM: 28, lean: 0.14, spitM: 50 }, { x: 5080, wM: 16, mouthM: 24, lean: 0.1, spitM: -40 }],
    marks: [{ id: 'coconutRows', x: 1420, d: 156, rM: 176, rot: 9 }, { id: 'coconutRows', x: 2470, d: 158, rM: 146, rot: -17 }, { id: 'coconutRows', x: 4350, d: 166, rM: 184, rot: 13 }], // 農園の区画は 3 つだけ（場所と形は想定）
  },
};
