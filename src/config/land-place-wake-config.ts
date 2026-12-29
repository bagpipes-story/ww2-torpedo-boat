// jp_02 ウェーク島（1944 年 1 月・夜）。記録: とても低い（高い所で 6.4 m）・白いサンゴの砂と岩・低い木と草がまだらに・椰子の林も丘も川も無い・広い礁の棚・まっすぐな滑走路・サンゴを積んだ土手。爆弾の穴の数は分からない（想定）。
import { LAND_SANDS } from './land-palette-config';
import type { LandPlace } from './land-place-types';

export const WAKE: LandPlace = {
  south: {
    look: {
      edge: 'coral', veg: 'atollScrub', relief: 'flat', beachM: [20, 45], wanderM: [12, 30], rocks: 0, open: 0.6, surf: 1, leaf: [330, 326, 306], avg: [127, 126, 103],
      colors: { ...LAND_SANDS.coral, drySand: [242, 230, 200], drySandB: [226, 210, 174], wetSand: [178, 164, 134], shallow: [122, 188, 180], shallowSand: [204, 214, 186], rock: [196, 184, 156], rockB: [128, 116, 94], floor: [214, 200, 168], scrub: [98, 106, 70], grass: [142, 142, 96], grassB: [118, 124, 80], dirt: [214, 200, 168] },
    },
    coves: [700, 260, 110],
    points: [{ x: 1000, halfM: 130, outM: 5 }, { x: 2320, halfM: 110, outM: 5 }, { x: 4460, halfM: 140, outM: 5 }, { x: 5560, halfM: 100, outM: 4 }],
    marks: [{ id: 'airstrip', x: 3900, d: 300, rM: 760, rot: 8 }, { id: 'craters', x: 2860, d: 190, rM: 80 }, { id: 'craters', x: 4520, d: 210, rM: 90 }, { id: 'craters', x: 1500, d: 260, rM: 70 }],
  },
  tint: { night: 0x727880 },
};
