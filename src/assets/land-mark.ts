// 目印の登録（v0.13.17）。足し方: LandMarkArt を満たす assets/land-mark-<名>.ts を作り（描くのは LandSheet へ世界の m で）、land-place-types の LandMarkId とここの表に 1 行ずつ足し、場所の表（land-place-*-config）の marks に置く。
// 描く順: 地 → 目印の絵 → 部品（木。目印の clear の中には生えない）→ 丘の明暗。光と影は LandSheet が部品と同じ月の向きで付ける。
import type { PieceId } from '../config/land-kit-config';
import type { LandMarkId, LandMarkSpot } from '../config/land-place-types';
import { AIRSTRIP } from './land-mark-airstrip';
import { COCONUT_ROWS } from './land-mark-coconut';
import { CRATERS } from './land-mark-craters';
import { FARM } from './land-mark-farm';
import { FUKUGI } from './land-mark-fukugi';
import { HAMLET } from './land-mark-hamlet';
import type { LandPass } from './land-pass';
import type { LandSheet } from './land-sheet';
import type { LandZones } from './land-zones';

export interface LandMarkArt {
  /** 絵の届く半分の広さ m [岸に沿って, 奥へ]（影も。draw の無い目印は [0, 0]） */
  reach(m: LandMarkSpot): readonly [number, number];
  /** 木と垣を置かない所か（dx, dd は中心から m。dd は陸の奥が正） */
  clear(m: LandMarkSpot, dx: number, dd: number): boolean;
  /** 絵: 紙の真ん中が (m.x, m.d)。座標は m・x は東・y は画面の下。sign は陸の奥の向き（南の岸 1・北の岸 −1） */
  draw?(s: LandSheet, m: LandMarkSpot, sign: 1 | -1): void;
  /** 並木など、部品で置く物 */
  passes?(m: LandMarkSpot, z: LandZones): readonly LandPass[];
  readonly pieces?: readonly PieceId[];
}
export const LAND_MARKS: Readonly<Record<LandMarkId, LandMarkArt>> = { hamlet: HAMLET, coconutRows: COCONUT_ROWS, airstrip: AIRSTRIP, farm: FARM, craters: CRATERS, fukugi: FUKUGI };
