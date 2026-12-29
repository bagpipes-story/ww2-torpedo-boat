// 目印: 南洋の小さな集落（v0.13.17）。踏まれた明るい土の道に沿って、椰子葺きの高床の家がふぞろいに 2 列並び、道は浜へ下りる（夜は暗いまま。場所と形は想定）。人も旗も描かない。沖縄の屋敷林は land-mark-fukugi。
import type { LandMarkSpot } from '../config/land-place-types';
import type { LandMarkArt } from './land-mark';
import type { LandRgb } from '../config/land-palette-config';

/** 椰子葺きの屋根（新しい・古い）・踏まれた土・庭の菜園 */
const ROOF: readonly LandRgb[] = [[248, 224, 164], [214, 190, 138], [232, 202, 142]];
const EARTH: LandRgb = [216, 194, 148], GARDEN: LandRgb = [104, 122, 66], POST: LandRgb = [92, 78, 58];
/** 道の真ん中の線の曲がり（u は −1〜1） */
const bend = (m: LandMarkSpot, u: number): number => m.rM * 0.16 * Math.sin(u * 2.6 + m.x);

export const HAMLET: LandMarkArt = {
  reach: (m) => [m.rM * 1.35, m.rM * 1.5],
  clear: (m, dx, dd) => Math.abs(dx) < m.rM * 1.08 && Math.abs(dd - bend(m, dx / m.rM)) < m.rM * (0.54 + 0.08 * Math.sin(dx * 0.11)),
  pieces: ['palm', 'under'],
  draw: (s, m, sign) => {
    const { rM: R } = m, { rng } = s, y = (u: number): number => sign * bend(m, u);
    const lane = Array.from({ length: 9 }, (_, k) => { const u = (k / 8) * 2.1 - 1.05; return [u * R, y(u)] as const; });
    for (let k = 0; k < 6; k++) { const u = (k / 5) * 1.6 - 0.8; s.yard(u * R, y(u), R * 0.34, R * rng.nextRange(0.28, 0.42), EARTH, 9, 0.7); }
    s.path(lane, 2.6, 0, EARTH, 1.8, 0.95);
    s.path([[R * 0.12, y(0.1)], [R * 0.2, -sign * R * 0.5], [R * 0.06, -sign * R * 0.8], [R * 0.12, -sign * R * 1.08]], 1.7, 0, EARTH, 1.4, 0.85); // 浜へ
    for (const side of [1, -1]) for (let u = -0.88 + (side > 0 ? 0 : 0.2); u < 0.9; u += rng.nextRange(0.3, 0.46)) {
      if (side < 0 && Math.abs(u - 0.14) < 0.12) continue; // 浜への道の口
      const L = rng.nextRange(10, 15), w = L * rng.nextRange(0.56, 0.66), off = side * (w * 0.5 + rng.nextRange(5, 11)), deg = rng.nextRange(-12, 12) + (rng.next() < 0.22 ? 90 : 0), [px, py] = [u * R, y(u) + off];
      if (rng.next() < 0.5) s.yard(px + rng.nextRange(-3, 3), py + side * (w * 0.5 + 5), 6, 4, GARDEN, 2, 0.7);
      s.slab(px, py, L * 0.8, w * 0.8, deg, 1.6, POST);
      s.gable(px, py, L, w, deg, 2.4, 2.4 + w * 0.62, ROOF[Math.floor(rng.next() * 3)]!);
    }
  },
  passes: (m, z) => [{
    id: `hamlet-${Math.round(m.x)}`, layer: 3, cell: 12, jitter: 1, long: true, D: [4, 5000], rule: (x, d, _D, r) => {
      const dx = x - m.x, v = Math.abs(d - m.d - bend(m, dx / m.rM)) / m.rM;
      return Math.abs(dx) < m.rM * 1.2 && v > 0.42 && v < 0.62 && r.next() < 0.6 && z.belt(x, d) < d ? 'palm' : null;
    },
  }],
};
