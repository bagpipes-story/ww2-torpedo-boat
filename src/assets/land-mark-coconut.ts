// 目印: 椰子の農園（v0.13.17）。斜めの列に互い違いに植えた椰子（抜けた木・倒れた木の間は草が茂る）と、縁のぼけた明るい下草。区画ごとに向き rot がちがう。rM は長い方の半分（奥行きはその DEPTH 倍）。
import type { LandMarkSpot } from '../config/land-place-types';
import type { LandMarkArt } from './land-mark';
import { smooth } from './land-noise';
import type { LandRgb } from '../config/land-palette-config';

const GRASS: LandRgb = [116, 128, 74], WORN: LandRgb = [150, 142, 94], LUSH: LandRgb = [82, 104, 56];
const DEPTH = 0.46;
/** 列の間・列の中の間 m・抜けた木の割合・置く点を探す升 m */
const ROW_M = 24, STEP_M = 19, GONE = 0.2, CELL_M = 5;
/** 農園の中の座標（向きを戻す）と、縁までの割合 0（真ん中）〜1（ふぞろいな縁） */
const local = (m: LandMarkSpot, dx: number, dd: number): readonly [number, number] => { const a = ((m.rot ?? 0) * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)]; return [dx * c + dd * s, dd * c - dx * s]; };
function edge(m: LandMarkSpot, dx: number, dd: number): number {
  const [u, v] = local(m, dx, dd), [p, q] = [u / m.rM, v / (m.rM * DEPTH)], a = Math.atan2(q, p), ph = m.x * 0.013;
  return (p ** 4 + q ** 4) ** 0.25 * (1 + 0.08 * Math.sin(3 * a + ph) + 0.06 * Math.sin(5 * a + 2.3 * ph) + 0.04 * Math.sin(9 * a + 5 * ph));
}
/** 農園の木の番号: 升の真ん中が植えた点に一番近い時だけ（1 つの点に 1 本） */
function planted(m: LandMarkSpot, x: number, d: number): boolean {
  const [u, v] = local(m, x - m.x, d - m.d), j = Math.round(v / ROW_M), o = (j & 1) * 0.5, i = Math.round(u / STEP_M - o);
  const h = Math.imul(i + 91, 0x9e3779b1) ^ Math.imul(j + 57, 0x85ebca6b) ^ Math.imul(Math.round(m.x), 0xc2b2ae35), n = (k: number): number => ((Math.imul(h ^ (h >>> 13), 0x5bd1e995 + k * 2) >>> 9) % 1000) / 1000;
  if (n(1) < GONE) return false;
  const du = u - (i + o + 0.3 * (n(2) - 0.5)) * STEP_M, dv = v - (j + 0.26 * (n(3) - 0.5)) * ROW_M, a = ((m.rot ?? 0) * Math.PI) / 180;
  return Math.abs(du * Math.cos(a) - dv * Math.sin(a)) < CELL_M / 2 && Math.abs(du * Math.sin(a) + dv * Math.cos(a)) < CELL_M / 2;
}

export const COCONUT_ROWS: LandMarkArt = {
  reach: (m) => { const a = (Math.abs(m.rot ?? 0) * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)], R = m.rM * 1.16; return [R * c + R * DEPTH * s + 14, R * s + R * DEPTH * c + 14]; },
  clear: (m, dx, dd) => edge(m, dx, dd) < 0.97,
  pieces: ['cocoPalm', 'under'],
  draw: (s, m, sign) => {
    const { rng } = s, a = ((m.rot ?? 0) * Math.PI) / 180, at = (u: number, v: number): [number, number] => [u * Math.cos(a) - v * Math.sin(a), sign * (u * Math.sin(a) + v * Math.cos(a))], D = m.rM * DEPTH;
    s.path([at(-m.rM + D * 0.8, 0), at(m.rM - D * 0.8, 0)], D * 0.94, 0, GRASS, 16, 0.92);
    for (let k = 0; k < 11; k++) { // 踏まれた所と、茂った所
      const [x, y] = at(rng.nextRange(-0.85, 0.85) * m.rM, rng.nextRange(-0.75, 0.75) * D), r = rng.nextRange(12, 34);
      s.yard(x, y, r * 1.5, r, k % 3 ? LUSH : WORN, r * 0.9, 0.6);
    }
    const v = rng.nextRange(-0.4, 0.4);
    s.path([at(-m.rM, D * v), at(-m.rM * 0.4, D * (v + 0.16)), at(m.rM * 0.3, D * (v - 0.1)), at(m.rM, D * (v + 0.2))], 1.4, 0, [142, 126, 92], 1.8, 0.75); // 車の通う道
  },
  passes: (m, z) => { const [rx, rd] = COCONUT_ROWS.reach(m), box = [m.x, m.d, rx, rd] as const; return [
    { id: `coco-under-${Math.round(m.x)}`, layer: 1, cell: 8, jitter: 1, long: true, D: [6, 5000], box, rule: (x, d, _D, r) => { const q = edge(m, x - m.x, d - m.d); return q < 1.02 && r.next() < Math.max(0.75 * smooth(0.8, 1, q), 0.6 * smooth(0.6, 0.72, z.rag.at(x * 2, d * 2))) ? 'under' : null; } },
    { id: `coco-palm-${Math.round(m.x)}`, layer: 3, cell: CELL_M, jitter: 0, long: true, D: [8, 5000], box, rule: (x, d) => (edge(m, x - m.x, d - m.d) < 1 && planted(m, x, d) ? 'cocoPalm' : null) },
  ]; },
};
