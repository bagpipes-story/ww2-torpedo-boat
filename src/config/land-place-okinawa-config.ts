// jp_03 運天港（1944 年 10 月 10 日・昼）。南＝本部半島（港の後ろの崖と、松と樫の茂る丘）、北＝屋我地島（低く平ら・石灰岩の岸・内海の側の干潟とマングローブ・小さな畑と福木の屋敷林〔記録は北部の一般。1944 年の屋我地の様子は想定〕）。
// 壕・斜路・崖の陰の絵は systems/evac-terrain（assets/evac-terrain-art。同じ石灰岩）。
import { YAGAJI_FIELDS } from './land-field-config';
import { LAND_SANDS } from './land-palette-config';
import type { LandPlace } from './land-place-types';

/** 石灰岩の棚・明るい砂・日に焼けた草・黄緑がかった干潟の泥 */
const COLORS = { ...LAND_SANDS.ryukyu, rock: [186, 180, 160], rockB: [104, 101, 92], scrub: [92, 106, 56], floor: [36, 50, 30], grass: [128, 130, 78], grassB: [104, 116, 62], mud: [140, 132, 94], dirt: [156, 132, 94] } as const;
export const OKINAWA: LandPlace = {
  south: {
    look: { edge: 'notch', veg: 'ryukyu', relief: 'motobu', beachM: [4, 20], wanderM: [0, 26], rocks: 0.4, open: 0.5, surf: 0.4, colors: COLORS, avg: [44, 58, 36] },
    marks: [{ id: 'fukugi', x: 330, d: 140, rM: 50, rot: 6 }, { id: 'fukugi', x: 1205, d: 225, rM: 44, rot: -8 }, { id: 'fukugi', x: 2785, d: 190, rM: 34, rot: 5 }],
    fields: YAGAJI_FIELDS,
  },
  north: {
    look: { edge: 'notch', veg: 'ryukyu', relief: 'low', beachM: [4, 18], wanderM: [0, 28], rocks: 0.4, open: 1.15, surf: 0.4, colors: COLORS, avg: [72, 84, 50] },
    parts: [{ x0: 70, x1: 780, blendM: 90, look: { edge: 'tidal', beachM: [24, 44], wanderM: [0, 7], rocks: 0, surf: 0.12 } }],
    marks: [{ id: 'fukugi', x: 1330, d: 130, rM: 62, rot: -7 }, { id: 'fukugi', x: 470, d: 200, rM: 56, rot: 9 }, { id: 'fukugi', x: 2960, d: 170, rM: 50, rot: 4 }, { id: 'fukugi', x: 2200, d: 420, rM: 56, rot: -5 }],
    fields: YAGAJI_FIELDS,
  },
  tint: { day: 0xe2e4dc }, // 晴れた朝
};
