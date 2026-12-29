// 目印: ウェーク島のサンゴの滑走路（v0.13.17）。まっすぐな白い帯・縁の誘導路・サンゴを積んだ掩体の土手・爆弾の穴（数と場所は想定）。rM は半分の長さ。機も人も旗も描かない。
import type { LandRgb } from '../config/land-palette-config';
import type { LandMarkArt } from './land-mark';

const CORAL: LandRgb = [250, 236, 198];
const EDGE: LandRgb = [206, 192, 158];
const WORN: LandRgb = [176, 160, 126];
/** 帯の両脇の低い草 */
const VERGE: LandRgb = [134, 134, 92];
const BANK: LandRgb = [216, 202, 168];
const PIT: LandRgb = [122, 108, 82];
const HALF_M = 26;

export const AIRSTRIP: LandMarkArt = {
  reach: (m) => [m.rM + 40, m.rM * Math.abs(Math.sin(((m.rot ?? 0) * Math.PI) / 180)) + 128],
  clear: (m, dx, dd) => {
    const a = ((m.rot ?? 0) * Math.PI) / 180;
    const u = dx * Math.cos(a) + dd * Math.sin(a), v = dd * Math.cos(a) - dx * Math.sin(a);
    return Math.abs(u) < m.rM + 12 && v > -HALF_M - 12 && v < HALF_M + 10;
  },
  draw: (s, m, sign) => {
    const a = ((m.rot ?? 0) * Math.PI) / 180, { rng } = s;
    const at = (u: number, v: number): [number, number] => [u * Math.cos(a) - v * Math.sin(a), sign * (u * Math.sin(a) + v * Math.cos(a))];
    s.path([at(-m.rM + HALF_M, 0), at(m.rM - HALF_M, 0)], HALF_M + 20, 0, VERGE, 24, 0.7);
    s.path([at(-m.rM + HALF_M * 0.4, 0), at(m.rM - HALF_M * 0.4, 0)], HALF_M - 2, 0, CORAL, 5, 0.9);
    for (let k = 0; k < 30; k++) { // 転圧した帯の濃淡（帯の向き）と、草と砂が入り込んで欠けた縁
      const u = rng.nextRange(-0.97, 0.9) * m.rM, rim = k % 2 === 0, v = rim ? HALF_M * (k % 4 ? 1 : -1) * rng.nextRange(0.86, 1.08) : rng.nextRange(-17, 17), L = rim ? rng.nextRange(16, 60) : rng.nextRange(60, 210);
      s.path([at(u, v), at(u + L, v + rng.nextRange(-2, 2))], rim ? rng.nextRange(2, 6) : rng.nextRange(2, 5), 0, rim ? VERGE : k % 3 ? EDGE : WORN, rim ? 4 : 5, rim ? 0.75 : 0.38);
    }
    s.path([at(-m.rM * 0.8, 20), at(-m.rM * 0.7, 62), at(m.rM * 0.55, 66), at(m.rM * 0.65, 22)], 7, 0, EDGE, 3, 0.75);
    for (let k = 0; k < 5; k++) { // 掩体: コの字の土手
      const u = -m.rM * 0.55 + k * m.rM * 0.27, w = 17, v = 78;
      s.path([at(u - w, v), at(u - w, v + 30), at(u + w, v + 30), at(u + w, v)], 4, 3.4, BANK, 1.5);
    }
    for (let k = 0; k < 5; k++) {
      const [x, y] = at(rng.nextRange(-m.rM, m.rM), rng.nextRange(-44, 100));
      s.bowl(x, y, rng.nextRange(8, 14), 1.8, CORAL, PIT);
    }
  },
};
