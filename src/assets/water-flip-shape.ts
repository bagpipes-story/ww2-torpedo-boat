// こま送りの絵の集まり（1 枚に詰める）: 置き場所の割り付け（高い物から棚に並べる）と、それぞれの画素の式を呼んで書き込む。Phaser に依らない。
import { ART_SEED_WATER, COLUMN_BASE_SHARE, FLIP_SHEET, FLIP_TEX_H, FLIP_TEX_W, type FlipName } from '../config/water-art-config';
import { COLUMN_ART, columnFrames, surgeFrames } from './water-column-shape';
import type { WaterNoise } from './water-noise';
import { foamFrames, glowPixels, ripplePixels } from './water-patch-shape';
import type { PutPx } from './water-spray-field';

/** こまの間の空き px（縮めた絵で隣がにじまない） */
const GAP = 4;

/** 柱のこまの頂の高さ（枠の高さの割合。根元から）: 隣り合うこまを重ねる時、頂をそろえて伸び縮みさせる（頂が二重に見えない）。作り終えたら measureTops が埋める */
export const COLUMN_TOPS: Readonly<Record<'torp' | 'column' | 'spout', Float32Array>> = {
  torp: new Float32Array(FLIP_SHEET.torp.n).fill(0.5),
  column: new Float32Array(FLIP_SHEET.column.n).fill(0.5),
  spout: new Float32Array(FLIP_SHEET.spout.n).fill(0.5),
};

/** こまごとに、濃い画素が並ぶ一番上の行を探す */
export function measureTops(P: FlipPlaces, px: Uint8Array): void {
  for (const name of ['torp', 'column', 'spout'] as const) {
    const s = FLIP_SHEET[name];
    for (let f = 0; f < s.n; f++) {
      const x0 = P[name][f * 2]!;
      const y0 = P[name][f * 2 + 1]!;
      let y = 0;
      for (; y < s.h * (1 - COLUMN_BASE_SHARE) - 4; y++) {
        let sum = 0;
        for (let x = 0; x < s.w; x++) sum += px[((y0 + y) * FLIP_TEX_W + x0 + x) * 4 + 3]!;
        if (sum > s.w * 14) break; // はぐれた水滴は数えない
      }
      const top = 1 - COLUMN_BASE_SHARE - y / s.h;
      COLUMN_TOPS[name][f] = f > 2 && top < 0.1 ? COLUMN_TOPS[name][f - 1]! * 0.8 : top; // 薄れ切るこま（数えられる濃さが無い）は、前のこまから沈み続ける
    }
  }
}

/** 名前ごとのこまの左上 [x, y, x, y, …] */
export type FlipPlaces = Readonly<Record<FlipName, Int16Array>>;

export function flipPlaces(): FlipPlaces {
  const names = (Object.keys(FLIP_SHEET) as FlipName[]).sort((a, b) => FLIP_SHEET[b].h - FLIP_SHEET[a].h);
  const out = {} as Record<FlipName, Int16Array>;
  const shelves: { x: number; y: number; h: number }[] = [];
  let top = 0;
  for (const k of names) {
    const s = FLIP_SHEET[k];
    const at = new Int16Array(s.n * 2);
    for (let i = 0; i < s.n; i++) {
      let sh = shelves.find((q) => q.h >= s.h && q.x + s.w <= FLIP_TEX_W);
      if (!sh) {
        sh = { x: 0, y: top, h: s.h };
        shelves.push(sh);
        top += s.h + GAP;
      }
      at[i * 2] = sh.x;
      at[i * 2 + 1] = sh.y;
      sh.x += s.w + GAP;
    }
    out[k] = at;
  }
  if (top - GAP > FLIP_TEX_H) throw new Error(`flip atlas overflow (${top} px)`);
  return out;
}

/** 全部のこまの画素（RGBA・α を掛け終えた色）を px へ書く仕事の列 */
export function waterFlipJobs(noise: WaterNoise, places: FlipPlaces, px: Uint8Array): (() => void)[] {
  const at = (k: FlipName) => (f: number): PutPx => {
    const x0 = places[k][f * 2]!;
    const y0 = places[k][f * 2 + 1]!;
    return (x, y, r, g, b, a) => {
      const i = ((y0 + y) * FLIP_TEX_W + x0 + x) * 4;
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
      px[i + 3] = a;
    };
  };
  const S = FLIP_SHEET;
  return [
    ...columnFrames(COLUMN_ART.torp, S.torp.n, S.torp.w, S.torp.h, ART_SEED_WATER + 1, noise, at('torp')),
    ...columnFrames(COLUMN_ART.column, S.column.n, S.column.w, S.column.h, ART_SEED_WATER + 2, noise, at('column')),
    ...columnFrames(COLUMN_ART.spout, S.spout.n, S.spout.w, S.spout.h, ART_SEED_WATER + 3, noise, at('spout')),
    ...surgeFrames(S.surge.n, S.surge.w, S.surge.h, ART_SEED_WATER + 4, noise, at('surge')),
    ...foamFrames(S.foam.n, S.foam.w, noise, at('foam')),
    () => ripplePixels(S.ripple.w, noise, at('ripple')(0)),
    () => glowPixels(S.glow.w, at('glow')(0)),
  ];
}
