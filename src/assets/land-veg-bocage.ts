// 植生: ノルマンディーの生け垣の畑（v0.13.17）。地割りと冠水は assets/land-bocage、値は config/land-bocage-config。太い生け垣と垣の木・小さな林・果樹園・水の中に立つ垣。名の字の下と砲台の広場には置かない。
import { CAUSEWAY_M, GUN_BROKEN_M, LANE_M, TRACK_M } from '../config/land-bocage-config';
import { avoidGap } from './land-avoid';
import type { BocageMap } from './land-bocage';
import { smooth } from './land-noise';
import { EDGE_NO } from './land-parcels';
import type { LandVeg } from './land-veg';
import type { LandZones } from './land-zones';

/** 果樹園の並び m [列の間, 列の中の間] */
const ROW = [14, 9] as const;

export const BOCAGE: LandVeg = {
  pieces: ['thorn', 'orchardTree', 'elm'],
  floor: (b, z) => z.bocage!.paint(b),
  passes: (z) => {
    const m = z.bocage!, { map } = m, { shore } = z.plan, guns = shore.avoid.filter((a) => a.kind === 'gun');
    const no = (x: number, d: number, D: number): boolean => D < z.belt(x, d) + 5 || m.calm(x, d) || z.blocked(x, d) || m.craters.hit(x, d) || m.trackAt(x, d) < TRACK_M + 3;
    /** 砲台のまわりの、爆撃でまばらになった垣の残り 0〜1 */
    const left = (x: number, d: number): number => {
      let k = 1;
      for (const g of guns) k = Math.min(k, smooth(-10, GUN_BROKEN_M, avoidGap(g, x, d, shore.period) + 60 * (z.edge.at(x * 0.4, d * 0.4) - 0.5)));
      return k;
    };
    const { ditch, hedge, lane, causeway } = EDGE_NO;
    return [
      { id: 'bocage-apple', layer: 1, cell: 5, jitter: 1, long: true, D: [10, 5000], rule: (x, d, D) => {
        const q = m.at(x, d);
        if (q.marsh || map.spec.kinds[q.kind]!.crop !== 'orchard' || map.border < 8 || map.lane < 11 || m.common > 0.3) return null;
        const u = x * q.nx + d * q.nd, v = x * -q.nd + d * q.nx, r = Math.round(u / ROW[0]);
        return Math.abs(u - r * ROW[0]) < 2.2 && Math.abs(v - (Math.round(v / ROW[1] + (r & 1) * 0.5) - (r & 1) * 0.5) * ROW[1]) < 2.6 && !no(x, d, D) ? 'orchardTree' : null;
      } },
      { id: 'bocage-hedge', layer: 1, cell: 3.6, jitter: 1, long: true, D: [8, 5000], rule: (x, d, D, r) => {
        const q = m.at(x, d), e = map.edgeOf[map.line]!, t = map.thick[map.line]!, w = m.wet;
        const road = map.lane < 12 && (e === lane || e === causeway), side = map.lane - (q.marsh ? CAUSEWAY_M : LANE_M);
        let p = 0;
        if (road) p = Math.abs(side - 2.4) < (q.marsh ? 1.2 : 1.9) ? (q.marsh ? 0.55 * smooth(0.35, 0.6, z.tint.at(x * 2, d * 2)) : 0.95) : 0;
        else if (e === hedge) p = map.border < 1.7 + 1.9 * t ? 0.95 : 0;
        else if (e === ditch && q.marsh && t > 0.42) p = map.border < 1.6 + t && map.border > 0.4 ? 0.92 * smooth(0.4, 0.5, z.tint.at(x * 3 + t * 900, d * 3)) * (w > 0 ? 0.75 : 1) : 0; // 水の中の垣は切れ切れ
        if (p <= 0 || map.lane < LANE_M + 0.4) return null;
        const g = z.tint.at(x * 3 + 500, d * 3); // 垣の門と薄い所
        return r.next() < p * left(x, d) * (g < 0.2 ? 0.15 : 1) && !no(x, d, D) ? 'thorn' : null;
      } },
      { id: 'bocage-elm', layer: 2, cell: 11, jitter: 1, long: true, D: [14, 5000], rule: (x, d, D, r) => {
        const q = m.at(x, d), e = map.edgeOf[map.line]!, t = map.thick[map.line]!;
        if (map.lane < LANE_M + 3 || (e !== hedge && e !== lane && !q.marsh)) return null;
        const p = q.marsh ? (e === ditch && map.border < 4 && t > 0.42 ? 0.2 * smooth(0.5, 0.62, z.tint.at(x * 3 + t * 900, d * 3)) : 0) : (e === lane ? map.lane < 11 : map.border < 6) ? 0.12 + 0.5 * t * t : 0;
        return p > 0 && r.next() < p * left(x, d) && !no(x, d, D) ? 'elm' : null;
      } },
      { id: 'bocage-stream', layer: 2, cell: 7, jitter: 1, long: false, D: [-3, 5000], rule: (x, d, _D, r) => { // 川は奥で並木に隠れる
        const q = z.plan.shape.river(x, d);
        return q < 11 && d > 210 && r.next() < 0.85 * smooth(210, 330, d) && !m.calm(x, d) && !z.blocked(x, d) ? 'elm' : null;
      } },
      ...[0, 1].map((k) => ({ id: `bocage-wood-${k}`, layer: 2 as const, cell: 8.6, jitter: 1, long: false, D: [14, 5000] as const, rule: (x: number, d: number, D: number): 'elm' | null => (wood(m, z, x, d) && !no(x, d, D) ? 'elm' : null) })),
    ];
  },
};
/** 林: 林の区画と、湿地の奥の小さな茂み。縁は乱れで丸く欠ける */
function wood(m: BocageMap, z: LandZones, x: number, d: number): boolean {
  const q = m.at(x, d), { map } = m;
  if (q.marsh || m.common > 0.05 || map.lane < 10) return false;
  const e = 26 * (z.rag.at(x, d) - 0.5);
  if (map.spec.kinds[q.kind]!.crop === 'wood') return map.border > 3 + e;
  return z.patch.at(x, d) > 0.74 && map.border > 2;
}
