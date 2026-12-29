// 岸 1 本の設計（v0.13.17。Phaser に依らない）: 場所の表を列に（land-looks）→ 形の式（land-shape）→ 水からの距離の格子（land-grid）→ 丘の明暗（land-relief）。行ごとに yield＝呼ぶ側が時間で切る。
// 座標は x（世界の m）と d（論理の縁から陸の奥へ m。南の岸は y − 高さ・北の岸は −y）。x は周期で続く（縁の外は反対の端の続き＝同じ絵を使い回しても継ぎ目が無い）。
import { LAND_BANDS, LAND_GRID_M } from '../config/land-art-config';
import { darkShore } from './land-dark-shore';
import { LandGrid, solveDistance } from './land-grid';
import { LandLooks } from './land-looks';
import { hillLight } from './land-relief';
import { LandShape } from './land-shape';
import type { LandShore } from './land-source';

export interface LandPlan {
  readonly shore: LandShore;
  readonly looks: LandLooks;
  readonly shape: LandShape;
  /** 水からの距離 m（陸が正・水が負） */
  readonly dist: LandGrid;
  /** 丘の明るさ */
  readonly light: LandGrid;
  /** 尾根のどこか 0（谷）〜1（頂）。尾根の無い丘は 0.5 */
  readonly crest: LandGrid;
  /** 「暗い岸を背に」の黒い尾根の明るさ（背に岸の規則のある任務の岸だけ） */
  readonly dark: LandGrid | null;
}
const D0 = -40;

export function* planLand(sh: LandShore): Generator<void, LandPlan> {
  const looks = new LandLooks(sh.place, sh.period);
  yield;
  const shape = new LandShape(sh, looks);
  yield;
  const deep = LAND_BANDS[1][1] + 40;
  const nx = Math.round(sh.period / LAND_GRID_M), nd = Math.ceil((deep - D0) / LAND_GRID_M);
  const dist = new LandGrid(nx, nd, LAND_GRID_M, D0);
  for (let j = 0; j < nd; j++) {
    shape.row(D0 + j * LAND_GRID_M, dist.v, j * nx);
    if (j % 4 === 3) yield;
  }
  yield* solveDistance(dist);
  const { light, crest } = yield* hillLight(shape, looks, dist);
  const dark = sh.dark ? yield* darkShore(shape, dist) : null;
  return { shore: sh, looks, shape, dist, light, crest, dark };
}
