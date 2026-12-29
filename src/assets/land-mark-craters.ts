// 目印: 爆撃の穴の群れ（v0.13.17。ウェーク島）。掘り返された白い土が低く盛り上がり、底は暗い。大小の穴が並ぶ。数と場所は想定。rM は群れの半径。
import type { LandRgb } from '../config/land-palette-config';
import type { LandMarkArt } from './land-mark';

const THROWN: LandRgb = [224, 210, 176];
const DEEP: LandRgb = [118, 104, 80];

export const CRATERS: LandMarkArt = {
  reach: (m) => [m.rM * 1.2 + 30, m.rM * 0.7 + 34],
  clear: (m, dx, dd) => Math.hypot(dx / 1.25, dd / 0.75) < m.rM,
  draw: (s, m) => { // 投下の筋に沿って
    const { rng } = s, n = Math.round(m.rM / 14), a = rng.nextRange(-0.4, 0.4);
    const dug: [number, number, number][] = [];
    for (let k = 0; k < n; k++) {
      const u = ((k + rng.nextRange(-0.3, 0.3)) / (n - 1)) * 2 - 1, v = rng.nextRange(-0.5, 0.5) * m.rM * 0.8;
      const x = u * m.rM * Math.cos(a) - v * Math.sin(a), y = u * m.rM * 0.6 * Math.sin(a) + v * Math.cos(a), r = rng.nextRange(7, 17);
      if (dug.some(([px, py, pr]) => Math.hypot(px - x, py - y) < (pr + r) * 1.15)) continue; // 重ねると縁が食い違って見える
      dug.push([x, y, r]);
      s.bowl(x, y, r, 1.5, THROWN, DEEP);
    }
  },
};
