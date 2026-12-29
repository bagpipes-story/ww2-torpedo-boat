// 陸の絵の切れの割り方（v0.13.17。Phaser に依らない）: 岸ごとに 2 段（config/land-art-config の LAND_BANDS・LAND_RES）× 幅いっぱい ＋ 寄せ波。水道だけの切れは作らない。1 枚は GPU へ 1 回で送っても軽い大きさ・合計は LAND_GPU_MAX まで。
import { LAND_BANDS, LAND_ONE_MAX_M, LAND_RES, LAND_SURF_M, LAND_SURF_PX, LAND_SURF_TILE_M } from '../config/land-art-config';
import type { LandScale } from '../config/land-art-config';
import type { LandShore } from './land-source';

/** 焼く広さ: 左の x・岸からの距離の範囲・大きさ m・1 m あたりの px・絵の大きさ px・陸の奥の向き */
export interface BakeRect { readonly x0: number; readonly d0: number; readonly wM: number; readonly dM: number; readonly s: number; readonly w: number; readonly h: number; readonly sign: 1 | -1 }
/** 段の番号（0 手前・1 奥）か寄せ波（2。1 枚の上半分が波打ち際・下半分が沖の波） */
export const LAND_SURF_BAND = 2;
export interface LandTile { readonly key: string; readonly band: 0 | 1 | 2; readonly q: BakeRect; /** 半分の大きさの写しも作るか（引いた画面が貼る。鍵は LAND_HALF を足した名） */ readonly half: boolean }
export const LAND_HALF = '-half';

export const LAND_KEY_PREFIX = 'tex-land-';

/** 任務の岸の全部で、陸の絵の長さ m（水道を除く） */
const lengthOf = (shores: readonly LandShore[]): number => shores.reduce((a, s) => a + s.period - s.gaps.reduce((q, g) => q + g.x1 - g.x0, 0), 0);
export const landScale = (shores: readonly LandShore[], lean = false): LandScale => (lengthOf(shores) > LAND_ONE_MAX_M ? 'two' : lean ? 'lean' : 'one');

/** 水道の中だけの切れか（奥へ広がる岬の曲がりより内側） */
const onlyGap = (sh: LandShore, x0: number, x1: number): boolean => !(sh.place.islets ?? []).some((q) => q.x + q.rM * 2 > x0 && q.x - q.rM * 2 < x1) && sh.gaps.some((g) => x0 >= g.x0 && x1 <= g.x1);

export function landTiles(shores: readonly LandShore[], lean = false): LandTile[][] {
  const kind = landScale(shores, lean);
  return shores.map((sh) => {
    const out: LandTile[] = [];
    const cut = (band: 0 | 1 | 2, s: number, d0: number, d1: number, step: number, rows: number): void => {
      const h = Math.round((d1 - d0) * s);
      for (let x0 = 0, i = 0; x0 < sh.period - 1; i++, x0 = i * step) {
        const w = Math.round(Math.min(step, sh.period - x0) * s);
        if (onlyGap(sh, x0, x0 + w / s)) continue;
        out.push({ key: `${LAND_KEY_PREFIX}${sh.key}-${band}-${i}`, band, q: { x0, d0, wM: w / s, dM: h / s, s, w, h: h * rows, sign: sh.sign }, half: band === 0 && kind === 'lean' });
      }
    };
    for (const k of [0, 1] as const) { const r = LAND_RES[kind][k]; cut(k, r.px, LAND_BANDS[k][0], LAND_BANDS[k][1], r.tilePx / r.px, 1); }
    if (sh.place.look.surf > 0) cut(LAND_SURF_BAND, LAND_SURF_PX[kind], -LAND_SURF_M[0], LAND_SURF_M[1], LAND_SURF_TILE_M, 2);
    return out;
  });
}
/** GPU の絵の合計 bytes */
export const landBytes = (sets: readonly (readonly LandTile[])[]): number => sets.flat().reduce((a, t) => a + t.q.w * t.q.h * (t.half ? 5 : 4), 0);

/** x の世界の点から切れまでの横の距離 m。縁の外に続けて置く写し（1 周ぶん左右）も数える（assets/land-art が近い順に焼く） */
export function tileGapX(t: LandTile, sh: LandShore, x: number, half: number): number {
  let m = Infinity;
  for (const k of [0, -sh.period, sh.period]) {
    if (k !== 0 && sh.period !== sh.width) continue;
    const a = t.q.x0 + k, b = a + t.q.wM;
    m = Math.min(m, Math.max(0, a - (x + half), x - half - b));
  }
  return m;
}
