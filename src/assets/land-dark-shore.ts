// 「暗い岸を背に」の合図の明るさの格子（v0.13.17。us_06 の南の岸だけ＝背に岸の規則のある任務。Phaser に依らない）: 岸に沿う 3 本の黒い尾根。背に月の細い縁、陸の側に陰。川の谷で切れる。
// 1 より暗い所は影の絵 1 枚（darkPixels）にして systems/land-dark が陸の絵の上に重ねる（夜明けに薄れる）。帯の後ろの林の明るさだけは陸の絵に焼く（assets/land-bake の finish）。
import { LAND_GRID_M } from '../config/land-art-config';
import { DARK_SHORE_BACK, DARK_SHORE_FLANK_M, DARK_SHORE_LEE_M, DARK_SHORE_LIGHT, DARK_SHORE_M, DARK_SHORE_RGB, DARK_SHORE_RIDGES, DARK_SHORE_RIM, DARK_SHORE_RUN_M, DARK_SHORE_SHADE, DARK_SHORE_WAVE, DARK_SHORE_WAVE_M } from '../config/land-dark-shore-config';
import { LandGrid } from './land-grid';
import { lerp, Noise2, smooth } from './land-noise';
import type { LandShape } from './land-shape';
import type { LandShore } from './land-source';
import { landPixels, type LandPixels } from './land-sprite';
import { LAND_KEY_PREFIX, type LandTile } from './land-tiles';

/** 岸の際から奥へ t m の、帯の濃さ 0〜1（1 が一番暗い） */
export const darkBand = (t: number): number => smooth(DARK_SHORE_M[0], DARK_SHORE_M[1], t) * (1 - smooth(DARK_SHORE_M[2], DARK_SHORE_M[3], t));

export function* darkShore(shape: LandShape, dist: LandGrid): Generator<void, LandGrid> {
  const { period: P, seed } = shape.shore, S = LAND_GRID_M, nx = Math.round(P / S), nd = Math.ceil((DARK_SHORE_M[3] + 224) / S);
  const out = new LandGrid(nx, nd, S, 0), [a, b] = DARK_SHORE_WAVE, [la, lb] = DARK_SHORE_WAVE_M;
  const big = new Noise2(seed + 91, P, la), small = new Noise2(seed + 92, P, lb), high = new Noise2(seed + 93, P, DARK_SHORE_RUN_M), n = DARK_SHORE_RIDGES.length;
  const crest = DARK_SHORE_RIDGES.map((r, k) => Float32Array.from({ length: nx }, (_, i) => r + a * (big.at(i * S, 7.3 * k) - 0.5) + b * (small.at(i * S, 5.1 * k) - 0.5)));
  const tall = DARK_SHORE_RIDGES.map((_, k) => Float32Array.from({ length: nx }, (_v, i) => smooth(0.3, 0.62, high.at(i * S, 3.7 * k))));
  yield;
  for (let j = 0; j < nd; j++) {
    const d = j * S;
    for (let i = 0; i < nx; i++) {
      const x = i * S, t = d - 0.7 * shape.wanderAt(x), river = shape.river(x, d);
      const k = darkBand(t) * smooth(6, 20, dist.at(x, d)) * (0.45 + 0.55 * smooth(4, 40, river)); // 水際の木と川べりは元の明るさへ
      let l = DARK_SHORE_LIGHT;
      for (let q = 0; q < n; q++) {
        const u = t - crest[q]![i]!, h = tall[q]![i]! * smooth(10, 60, river);
        if (u < -DARK_SHORE_FLANK_M || u > DARK_SHORE_LEE_M) continue;
        const rim = lerp(DARK_SHORE_LIGHT, DARK_SHORE_RIM, h);
        l = u <= 0 ? Math.max(l, lerp(l, rim, smooth(-DARK_SHORE_FLANK_M, -1, u) ** 1.6)) : lerp(lerp(rim, l, smooth(0, 7, u)), DARK_SHORE_SHADE, h * smooth(1, 9, u) * (1 - smooth(DARK_SHORE_LEE_M * 0.4, DARK_SHORE_LEE_M, u)));
      }
      const back = smooth(DARK_SHORE_M[2] + 30, DARK_SHORE_M[3], t) * (1 - smooth(DARK_SHORE_M[3] + 40, DARK_SHORE_M[3] + 190, t));
      out.v[j * nx + i] = lerp(1 + (DARK_SHORE_BACK - 1) * back, l, k);
    }
    if (j % 5 === 4) yield;
  }
  return out;
}

/** 影の絵の割り方: 岸の 1 周 × 帯の奥行きを LAND_GRID_M m に 1 画素で（並べ方は assets/land-quads） */
export function darkTile(sh: LandShore): LandTile {
  const S = LAND_GRID_M, w = Math.round(sh.period / S), h = Math.ceil((DARK_SHORE_M[3] + 32) / S);
  return { key: `${LAND_KEY_PREFIX}${sh.key}-dark`, band: 0, q: { x0: 0, d0: 0, wM: w * S, dM: h * S, s: 1 / S, w, h, sign: sh.sign }, half: false };
}
/** 影の絵の画素（色は 1 つ・濃さが暗さ） */
export function* darkPixels(sh: LandShore, dark: LandGrid): Generator<void, LandPixels> {
  const { q } = darkTile(sh), o = landPixels(q.w, q.h), [r, g, b] = DARK_SHORE_RGB;
  for (let j = 0; j < q.h; j++) {
    const d = ((q.sign > 0 ? j : q.h - 1 - j) + 0.5) / q.s;
    for (let i = 0; i < q.w; i++) {
      const p = (j * q.w + i) * 4;
      o.px[p] = r; o.px[p + 1] = g; o.px[p + 2] = b; o.px[p + 3] = 255 * Math.max(0, 1 - dark.at((i + 0.5) / q.s, d));
    }
    if (j % 8 === 7) yield;
  }
  return o;
}
