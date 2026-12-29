// 岸の際: 浜の無いマングローブの岸（v0.13.17）。SWAMP＝木が水の上まで張り出し、暗い水路が入り組む（アランデル島）。MUDFLAT＝潮の引いた泥の帯の奥から木が立つ（レイテ島の西岸。水は泥の上の澪だけ）。
import type { PieceId } from '../config/land-kit-config';
import { CREEK_WET, creekAt, creekHole } from './land-creeks';
import type { LandEdge } from './land-edge';
import { Noise2, smooth, type CellRng } from './land-noise';
import type { LandPass } from './land-pass';
import type { LandZones } from './land-zones';

/** 沼の木の帯の奥行き m（この奥は植生 land-veg-swamp が同じ木で続ける） */
const FRINGE_M = 34;
/** 奥の川べりの木の帯の幅 m（海の沼 LandZones.bySea のほか） */
const BANK_M = 5;
/** 前の列は明るい若い木、後ろは暗い */
const tree = (D: number, r: CellRng): PieceId => (r.next() < smooth(30, 8, D) * 0.75 ? 'bakau' : 'mangrove');
function fringe(z: LandZones, id: string, creeks: boolean): LandPass[] {
  const dry = (x: number, d: number, D: number): boolean => D > z.belt(x, d) - 3 && !z.blocked(x, d) && (!creeks || creekAt(z, x, d) < CREEK_WET);
  return [
    { id: `${id}-low`, layer: 1, cell: 7.5, jitter: 1, long: false, D: [-3, FRINGE_M + 24], rule: (x, d, D) => (dry(x, d, D) && (D < BANK_M || z.bySea(x, d)) ? 'mangrove' : null) },
    { id: `${id}-top`, layer: 2, cell: 11, jitter: 0.95, long: false, D: [-5, FRINGE_M + 24], rule: (x, d, D, r) => (dry(x, d, D) && (D < BANK_M || z.bySea(x, d)) && D > -5 + 6 * r.next() && r.next() < 0.94 ? tree(D - Math.max(0, z.belt(x, d)), r) : null) },
  ];
}
export const SWAMP: LandEdge = {
  width: () => -16,
  inlandM: -4,
  blendM: 6,
  paint: (b) => { b.set(b.pal.mud); b.lit = 1 + b.bu * 0.1; if (b.D < 10) b.hole = creekHole(b.d); },
  wet: (b) => { b.hole = 0.94 * creekHole(b.d); }, // 水は木の根元まで海と同じ色
  pieces: ['mangrove', 'bakau'],
  passes: (z) => fringe(z, 'swamp', true),
};

/** 泥の上の細い澪（水際へ下る筋） */
const RILL = new Noise2(3107, 6000, 15, 46), RILL_B = new Noise2(3108, 6000, 60, 40);
export const MUDFLAT: LandEdge = {
  width: (q, b0, b1) => b0 + (b1 - b0) * smooth(0.05, 0.6, q),
  inlandM: -2,
  blendM: 5,
  paint: (b) => {
    const { D, e, T, gr, bu, sw, pal: G } = b;
    b.set(G.mud);
    b.mix(G.wetSand, 0.7 * smooth(0.3, 0.7, T + 0.3 * e)); // 乾きかけた所
    b.mix(G.flood, 0.5 * smooth(0.55, 0.72, RILL_B.at(b.x, b.d) + 0.06 * gr)); // 月を映す薄い水
    const w = 0.042 * smooth(sw + 6, 0, D);
    b.mix(G.river, 0.8 * smooth(w, w * 0.4, Math.abs(RILL.at(b.x + 26 * RILL_B.at(b.x, b.d + 90), b.d) - 0.5)));
    b.lit = 1 + bu * 0.08;
  },
  wet: (b) => b.mix(b.pal.mud, 0.75 * smooth(-8, 0, b.D)),
  pieces: ['mangrove', 'bakau'],
  passes: (z) => fringe(z, 'mud', false),
};
