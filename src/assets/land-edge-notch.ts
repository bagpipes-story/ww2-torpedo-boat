// 岸の際: 沖縄の石灰岩（v0.13.17。屋我地島と本部半島）。灰色がかった白い岩棚が水際でえぐれて落ちる: 縁は明るく、そのすぐ下の水は暗い。棚の上は割れた岩の塊（部品 karst＝壕と崖の陰の絵と同じ岩）と、割れ目の低い草。広い所は小さな白い浜。
import type { LandEdge } from './land-edge';
import { paintSand } from './land-edge-sand';
import { lerp, smooth } from './land-noise';
import type { LandZones } from './land-zones';

/** 岩棚の幅 m [狭い所, 広い所] */
const SHELF_M: readonly [number, number] = [11, 21];
/** 岩棚か（0 は砂の浜）: 浜の広さの乱れ q から */
const shelf = (q: number): number => 1 - smooth(0.56, 0.68, q);
const onShelf = (z: LandZones, x: number, d: number): boolean => d < 60 && z.beachQ(x) < 0.6 && !z.blocked(x, d);
/** 崩れた岩の多さ 0〜1: 岸に沿ってまとまる（間は平らな棚が見える） */
const heap = (z: LandZones, x: number): number => 0.62 * smooth(0.5, 0.78, z.rag.at(x, 500));

export const NOTCH: LandEdge = {
  width: (q, b0, b1) => lerp(lerp(SHELF_M[1], SHELF_M[0], smooth(0.05, 0.5, q)), b0 + (b1 - b0) * smooth(0.6, 1, q), 1 - shelf(q)),
  inlandM: 3,
  blendM: 5,
  paint: (b) => {
    paintSand(b, b.sw);
    const k = shelf(b.q + 0.05 * b.e);
    if (k <= 0) return;
    const { r, g, b: bl, lit, pal: G, D } = b;
    b.set(G.rock);
    b.mix(G.rockB, 0.55 * smooth(0.45, 0.1, Math.abs(b.gr * 1.2 + b.e * 1.4)) + 0.3 * smooth(0.5, 0.85, b.T)); // 割れ目と黒ずみ
    b.mix(G.rockB, 0.85 * (1 - smooth(0.3, 2, D))); // 水際のえぐれ
    b.mix(G.scrub, 0.85 * smooth(b.sw * 0.45, b.sw, D + 6 * b.e));
    const rim = smooth(1.4, 2.6, D) * (1 - smooth(4, 7, D)); // 縁の明るい角
    const shade = 1 + b.bu * 0.36 + 0.26 * rim;
    b.r = lerp(r, b.r, k); b.g = lerp(g, b.g, k); b.b = lerp(bl, b.b, k); b.lit = lerp(lit, shade, k);
  },
  wet: (b) => { // 張り出しの影
    const k = shelf(b.q + 0.05 * b.e);
    if (k > 0) b.lit *= 1 - 0.55 * k * smooth(-5, -0.5, b.D);
  },
  pieces: ['karst', 'karstS', 'under'],
  passes: (z) => [
    { id: 'notch-block', layer: 0, cell: 10, jitter: 0.8, long: true, D: [0, 11], rule: (x, d, _D, r) => (onShelf(z, x, d) && r.next() < heap(z, x) ? 'karst' : null) },
    { id: 'notch-small', layer: 0, cell: 6, jitter: 1, long: true, D: [0, 16], rule: (x, d, _D, r) => (onShelf(z, x, d) && r.next() < 0.55 * heap(z, x) ? 'karstS' : null) },
    { id: 'notch-scrub', layer: 1, cell: 6, jitter: 1, long: true, D: [7, 24], rule: (x, d, D, r) => (onShelf(z, x, d) && r.next() < smooth(6, 20, D) * 0.6 ? 'under' : null) },
  ],
};
