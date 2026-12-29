// us_07 ユタ〜サン＝マルクフ（1944 年 6 月 6 日・昼）。記録: 広い平らな浜・ところどころに低い石の壁・草の砂丘・後ろの牧場は冠水し細い土手道・その奥は生け垣の畑。農家・村・川の置き場所は想定。
import { NORMANDY_BOCAGE } from './land-bocage-config';
import { LAND_SANDS } from './land-palette-config';
import type { LandPlace } from './land-place-types';

export const NORMANDY: LandPlace = {
  south: {
    look: { edge: 'dune', veg: 'bocage', relief: 'flat', beachM: [40, 74], wanderM: [0, 24], rocks: 0, open: 0, surf: 1, colors: { ...LAND_SANDS.normandy, river: [92, 114, 130], floodEdge: [112, 128, 74] }, avg: [84, 97, 58] },
    rivers: [{ x: 4300, wM: 10, mouthM: 16, lean: 0.1, spitM: 58 }],
    marks: [
      { id: 'farm', x: 2230, d: 430, rM: 46, rot: 12 }, { id: 'farm', x: 3790, d: 420, rM: 46, rot: -24 }, { id: 'farm', x: 470, d: 420, rM: 46, rot: 34 }, { id: 'farm', x: 5330, d: 470, rM: 46, rot: -8 },
      { id: 'farm', x: NORMANDY_BOCAGE.still.x, d: NORMANDY_BOCAGE.still.d, rM: 96, v: 1 },
    ],
    bocage: NORMANDY_BOCAGE,
  },
};
