// 目印: 福木の屋敷林の集落（v0.13.17。沖縄の北部。記録: 茅葺きの小さな家・石垣か竹の囲い・家を囲む福木の並木。1944 年の屋我地と運天にあったかは想定）。四角い屋敷が道で並び、どの屋敷も濃い木の壁に囲まれて白い砂の庭と屋根が見える。人も旗も描かない。
import type { LandRgb } from '../config/land-palette-config';
import type { LandMarkSpot } from '../config/land-place-types';
import type { LandMarkArt } from './land-mark';

const THATCH: readonly LandRgb[] = [[172, 146, 98], [150, 126, 84], [162, 140, 104]];
const YARD: LandRgb = [196, 182, 146];
const LANE: LandRgb = [186, 170, 132];
const STONE: LandRgb = [176, 170, 152];
/** 屋敷 1 つの広さ m と道の幅 m */
const LOT: readonly [number, number] = [29, 25];
const LANE_M = 5;

/** 集落の広さ（屋敷の数）: 大きさ rM から [横, 縦] */
const lots = (m: LandMarkSpot): readonly [number, number] => [Math.max(1, Math.round((m.rM * 2) / (LOT[0] + LANE_M))), Math.max(1, Math.round((m.rM * 1.25) / (LOT[1] + LANE_M)))];
const span = (m: LandMarkSpot): readonly [number, number] => { const [a, b] = lots(m); return [(a * (LOT[0] + LANE_M)) / 2, (b * (LOT[1] + LANE_M)) / 2]; };
/** 集落の中の座標（向き rot を戻す） */
const local = (m: LandMarkSpot, x: number, y: number): readonly [number, number] => { const a = ((m.rot ?? 0) * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)]; return [x * c + y * s, y * c - x * s]; };
/** 屋敷の境の、木の列までの距離 m と、出入り口（奥の辺の真ん中）か */
function wall(m: LandMarkSpot, u: number, v: number): number {
  const [U, V] = span(m), [w, h] = [LOT[0] + LANE_M, LOT[1] + LANE_M];
  if (Math.abs(u) > U || Math.abs(v) > V) return 99;
  const p = ((u + U) % w) - w / 2, q = ((v + V) % h) - h / 2;
  if (Math.abs(p) < 4 && q > 0) return 99;
  return Math.min(Math.abs(Math.abs(p) - (LOT[0] / 2 - 2.4)) + (Math.abs(q) > LOT[1] / 2 ? 9 : 0), Math.abs(Math.abs(q) - (LOT[1] / 2 - 2.4)) + (Math.abs(p) > LOT[0] / 2 ? 9 : 0));
}

export const FUKUGI: LandMarkArt = {
  reach: (m) => { const r = Math.hypot(...span(m)) + 8; return [r, r]; },
  clear: (m, dx, dd) => { const [u, v] = local(m, dx, dd), [U, V] = span(m); return Math.abs(u) < U + 3 && Math.abs(v) < V + 3; },
  pieces: ['fukugi'],
  draw: (s, m, sign) => {
    const { rng } = s, [U, V] = span(m), [nu, nv] = lots(m), [w, h] = [LOT[0] + LANE_M, LOT[1] + LANE_M], deg = (m.rot ?? 0) * sign;
    const a = (deg * Math.PI) / 180, [c, sn] = [Math.cos(a), Math.sin(a)], at = (u: number, v: number): [number, number] => [u * c - v * sn, u * sn + v * c];
    for (let i = 0; i <= nu; i++) s.path([at(-U + i * w, -V - 4), at(-U + i * w, V + 4)], 1.5, 0, LANE, 1.2, 0.9);
    for (let j = 0; j <= nv; j++) s.path([at(-U - 4, -V + j * h), at(U + 4, -V + j * h)], 1.5, 0, LANE, 1.2, 0.9);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = -U + (i + 0.5) * w, v = (-V + (j + 0.5) * h) * sign, [x, y] = at(u, v);
      s.slab(x, y, LOT[0] - 5, LOT[1] - 5, deg, 0, YARD);
      if (rng.next() < 0.1) continue; // 空いた屋敷
      const L = rng.nextRange(11.5, 14), [hx, hy] = at(u + rng.nextRange(-2, 1), v - 1.5 + rng.nextRange(-1, 1)), k = Math.floor(rng.next() * 3);
      s.path([at(u - 4.5, v + 7.2 * sign), at(u + 4.5, v + 7.2 * sign)], 0.6, 1.5, STONE, 0.4); // 門の内の目隠しの石垣
      s.gable(hx, hy, L, L * 0.72, deg, 2, 6.2, THATCH[k]!);
      const [kx, ky] = at(u + (rng.next() < 0.5 ? -9 : 9), v + 2);
      s.gable(kx, ky, 5.5, 4.6, deg + 90, 1.6, 4, THATCH[(k + 1) % 3]!);
    }
  },
  passes: (m) => [{
    id: `fukugi-${Math.round(m.x)}`, layer: 3, cell: 4.2, jitter: 0.5, long: true, D: [4, 5000], rule: (x, d, _D, r) => {
      const [u, v] = local(m, x - m.x, d - m.d);
      return wall(m, u, v) < 2.3 && r.next() < 0.9 ? 'fukugi' : null;
    },
  }],
};
