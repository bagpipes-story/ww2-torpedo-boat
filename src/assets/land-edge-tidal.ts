// 岸の際: 引き潮の干潟（v0.13.17。屋我地島の内海の側）。黄緑がかった泥の広く平らな面・くねって海へ下る細い水の筋・水の残る浅い所・奥の縁のマングローブ。波打ち際の揺れは小さく（場所の表の wanderM）、泥は論理の岸の線の陸の側だけ。
import type { LandRgb } from '../config/land-palette-config';
import type { LandEdge } from './land-edge';
import { clamp01, smooth } from './land-noise';
import type { LandZones } from './land-zones';

const WET: LandRgb = [96, 104, 88];
const ALGAE: LandRgb = [118, 128, 74];
const RILL: LandRgb = [86, 116, 122];
/** 干潟の奥の縁までの m（負は海の側） */
const inner = (z: LandZones, x: number, d: number, D: number): number => D - z.belt(x, d);

export const TIDAL: LandEdge = {
  width: (q, b0, b1) => b0 + (b1 - b0) * q,
  inlandM: 2,
  blendM: 7,
  paint: (b, z) => {
    const { D, e, gr, bu, T, pal: G, sw } = b, P = z.plan.shore.period, n = Math.round(P / 58), wave = (2 * Math.PI * Math.round(P / 295)) / P; // 岸の 1 周で筋の数がちょうど割り切れる
    b.set(G.mud);
    b.mix(WET, 0.85 * (1 - smooth(2, 16, D + 8 * e)));
    b.mix(ALGAE, 0.7 * smooth(0.52, 0.72, T + 0.5 * e + 0.006 * D));
    const at = (b.x * n) / P + (26 * Math.sin(D / 9 + b.x * wave) + 40 * e) / 58, rill = Math.abs(at - Math.floor(at) - 0.5) * 58; // 水の筋
    const k = clamp01((1 - smooth(0.7 + 1.6 * (1 - D / Math.max(8, sw)), 2.2 + 3 * (1 - D / Math.max(8, sw)), rill)) * (1 - smooth(sw * 0.55, sw * 0.85, D)));
    b.mix(RILL, 0.8 * k);
    b.lit = 1 + (0.1 * bu + 0.06 * gr) * (1 - k) + 0.05 * Math.sin((b.d + 5 * e) * 1.9) * (1 - k);
  },
  wet: (b) => { b.mix(b.pal.mud, 0.5 * smooth(-11, 0, b.D)); },
  pieces: ['mangrove', 'under'],
  passes: (z) => [
    { id: 'tidal-belt', layer: 2, cell: 9, jitter: 1, long: true, D: [9, 80], rule: (x, d, D, r) => { const q = inner(z, x, d, D); return d < 90 && q > -7 && q < 13 && !z.blocked(x, d) && r.next() < 0.85 ? 'mangrove' : null; } },
    { id: 'tidal-lone', layer: 1, cell: 17, jitter: 1, long: true, D: [8, 60], rule: (x, d, D, r) => { const q = inner(z, x, d, D); return d < 90 && q < -7 && !z.blocked(x, d) && r.next() < 0.75 * smooth(0.5, 0.75, z.tint.at(x * 2 + 300, 40)) ? 'mangrove' : null; } },
  ],
};
