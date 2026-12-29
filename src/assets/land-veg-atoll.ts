// 植生: 環礁の低い茂み（v0.13.17。ウェーク島）。3 つの明るさを分ける: 白い浜 → 岸に平行な古い浜の高まりと、暖かい色の礫の地 → 灰緑の草と低い木。岸の道の白い轍・潮だまり。高い木・椰子・丘なし（道と潮だまりの場所は想定）。
import type { LandRgb } from '../config/land-palette-config';
import type { PieceId } from '../config/land-kit-config';
import type { LandBrush } from './land-brush';
import { lerp, Noise2, smooth, TILE, wholeTiles } from './land-noise';
import type { LandVeg } from './land-veg';
import type { LandZones } from './land-zones';

/** 茂みの濃さ 0〜1（縁は広くまばら・まとまりの中にも抜けた所） */
const thick = (z: LandZones, x: number, d: number, D: number, patch = z.patch.at(x, d), e = z.edge.at(x, d) - 0.5): number => {
  if (patch < 0.31 || D < 38) return 0;
  const n = patch + 0.2 * (z.rag.at(x + 0.8 * d, d) - 0.5) + 0.12 * e;
  return smooth(0.47, 0.68, n) * smooth(38, 84, D);
};
/** 礫の広がりの乱れ（斜めに引く＝格子の向きが見えない）・大きな広がり */
const P = 6000;
const DUST = new Noise2(4211, P, 46), WIDE = new Noise2(4212, P, 190, 130), POOL = new Noise2(4213, P, 150, 74);
/** 斜めの割合と、礫の表を回す割合: ウェーク島の岸の 1 周 P で、どちらの表もちょうど元へ戻る */
const SLANT = (64 * 46) / P, TURN = [wholeTiles(-0.55, P), wholeTiles(0.8, P)] as const;
/** 色: 白い礫・赤みのある土・潮だまりの水と縁 */
const PALE: LandRgb = [234, 222, 190], WARM: LandRgb = [196, 174, 134], WATER: LandRgb = [104, 128, 128], SILT: LandRgb = [132, 122, 94];
/** 岸の道の奥行き m（4 m ごとに 1 回だけ求める） */
const roads = new WeakMap<LandZones, Float32Array>();
function roadAt(z: LandZones, x: number): number {
  let v = roads.get(z);
  if (!v) roads.set(z, (v = Float32Array.from({ length: P / 4 }, (_, i) => 112 + 62 * z.open.at(i * 4 + 260, 300))));
  const u = x / 4, i = Math.floor(u), n = v.length;
  return lerp(v[((i % n) + n) % n]!, v[(((i + 1) % n) + n) % n]!, u - i);
}
/** 道の真ん中から m（切れ切れ） */
const road = (z: LandZones, x: number, d: number): number => (d > 230 ? 99 : Math.abs(z.inland(x, d) - roadAt(z, x)));
/** 潮だまりの深さ（0 より大きければ水） */
const pool = (z: LandZones, x: number, d: number, D: number): number => {
  if (D < 230) return -1;
  if (POOL.at(x, d) < 0.6) return -1;
  const p = POOL.at(x + 40 * (z.rag.at(x, d) - 0.5), d + 34 * (z.rag.at(x + 700, d) - 0.5)) + 0.16 * (z.edge.at(x, d) - 0.5) - 0.9;
  return p > -0.06 && (z.blocked(x, d) || z.calm(x, d)) ? -1 : p;
};

function floor(b: LandBrush, z: LandZones): void {
  const { pal: G, T, gr, e, x, d, D } = b;
  const u = DUST.at(x + 0.6 * d, d - SLANT * x), w = WIDE.at(x, d);
  const chip = z.grain.bump[(Math.floor(0.8 * d + TURN[0] * x + 0.317) & 255) * TILE + (Math.floor(TURN[1] * x + 0.55 * d + 0.183) & 255)]!; // 細かい礫（粒の表を回して引く）
  b.set(G.floor);
  b.mix(WARM, 0.5 * smooth(0.35, 0.75, 0.6 * w + 0.4 * T + 0.1 * e));
  b.mix(PALE, 0.85 * smooth(0.44, 0.7, 0.55 * u + 0.45 * (1 - w) + 0.07 * gr)); // 白い礫
  // 古い浜の高まり: 岸に平行な低い筋が奥へ 4〜5 本、間は草の低み
  const f = z.inland(x, d) + 34 * (T - 0.5) + 16 * e, k = smooth(300, 190, f) * smooth(40, 56, D), ph = f / 6.6, ridge = Math.sin(ph);
  if (k > 0) { b.mix(PALE, 0.5 * k * smooth(0.1, 0.9, ridge)); b.mix(G.grass, 0.55 * k * smooth(-0.1, -0.9, ridge) * smooth(0.3, 0.6, T + e)); }
  const t = thick(z, x, d, D, b.P, e), g = smooth(0.4, 0.62, b.P + 0.4 * (u - 0.5) + 0.12 * e) * smooth(34, 66, D);
  b.mix(G.grass, 0.72 * g);
  b.mix(G.grassB, 0.6 * g * smooth(0.45, 0.75, u + 0.2 * gr));
  b.mix(G.scrub, 0.85 * smooth(0.15, 0.6, t));
  b.lit = 1 + (0.1 + 0.08 * g) * chip - 0.1 * k * Math.cos(ph);
  const m = road(z, x, d);
  if (m < 9) { // 白い岸の道と轍
    const on = smooth(6.4, 4, m + gr) * smooth(0.12, 0.3, DUST.at(x * 0.5 + 900, 40));
    b.mix(PALE, 0.95 * on);
    b.lit = lerp(b.lit, 1.08 - 0.15 * smooth(1.4, 0.4, Math.abs(m - 2.1)), on);
  }
  const p = pool(z, x, d, D);
  if (p > -0.05) {
    b.mix(SILT, 0.8 * smooth(-0.05, 0, p));
    b.mix(WATER, smooth(0, 0.02, p));
    b.lit = lerp(b.lit, 1, smooth(-0.01, 0.02, p));
  }
}
/** 茂みの種類: 濃い所ほど高い木（ヘリオトロープの仲間の銀緑）、縁は低い灰緑 */
const kind = (k: number, q: number): PieceId => (q < 0.2 + 0.4 * k ? 'heliotrope' : q < 0.74 ? 'shrub' : 'saltbush');

export const ATOLL_SCRUB: LandVeg = {
  pieces: ['shrub', 'heliotrope', 'saltbush'],
  floor,
  passes: (z) => {
    const ok = (x: number, d: number, D: number): boolean => !z.blocked(x, d) && road(z, x, d) > 7 && pool(z, x, d, D) < -0.03;
    return [
      { id: 'atoll-low', layer: 1, cell: 9, jitter: 1, long: true, D: [40, 5000], rule: (x, d, D, r) => { // まばらな縁と、離れた株（草のある所だけ）
        const k = thick(z, x, d, D), q = r.next();
        return q < 0.55 * smooth(0.02, 0.5, k) + 0.05 * smooth(0.42, 0.6, z.patch.at(x, d)) && ok(x, d, D) ? (r.next() < 0.5 ? 'saltbush' : 'shrub') : null;
      } },
      { id: 'atoll-shrub', layer: 2, cell: 7.5, jitter: 1, long: true, D: [44, 5000], rule: (x, d, D, r) => { const k = thick(z, x, d, D); return k > 0.3 && r.next() < 1.1 * k - 0.24 && ok(x, d, D) ? kind(k, r.next()) : null; } },
    ];
  },
};
