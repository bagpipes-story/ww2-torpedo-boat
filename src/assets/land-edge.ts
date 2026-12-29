// 岸の際の種類の登録（v0.13.17）。足し方: LandEdge を満たす assets/land-edge-<名>.ts を作り、land-place-types の LandEdgeId とここの表に 1 行ずつ足す。
import type { PieceId } from '../config/land-kit-config';
import type { LandEdgeId } from '../config/land-place-types';
import type { LandBrush } from './land-brush';
import { CORAL } from './land-edge-coral';
import { COVE } from './land-edge-cove';
import { DUNE } from './land-edge-dune';
import { KARST } from './land-edge-karst';
import { MUDFLAT, SWAMP } from './land-edge-swamp';
import { NOTCH } from './land-edge-notch';
import { TIDAL } from './land-edge-tidal';
import type { LandPass } from './land-pass';
import type { LandZones } from './land-zones';

export interface LandEdge {
  /** 岸の際の幅 m: q は場所のゆるい乱れ 0〜1（入り江の表のある岸の岬は −1 まで）・b0 と b1 は表の beachM。負は「水の上まで木の沼」（部品の組が木を置く） */
  width(q: number, b0: number, b1: number): number;
  /** 川べりと奥での幅 m（岸の際が川に沿って細くなる先） */
  readonly inlandM: number;
  /** 岸の際から林や畑へ混ざる幅 m */
  readonly blendM: number;
  /** 奥行きを海の波打ち際からだけ測る（川は浜と砂丘を切るだけ＝川へ向かって砂丘が漏斗に折れない） */
  readonly straight?: boolean;
  /** 波打ち際から縁の線まで見える浅い礁の幅 m（既定は 10） */
  readonly reefM?: number;
  /** 0 < D < sw の画素 */
  paint(b: LandBrush, z: LandZones): void;
  /** 水の下に透ける色（D < 0。浅瀬の絵の無い岸だけ） */
  wet(b: LandBrush): void;
  readonly pieces: readonly PieceId[];
  passes(z: LandZones): readonly LandPass[];
}
export const LAND_EDGES: Readonly<Record<LandEdgeId, LandEdge>> = { dune: DUNE, cove: COVE, karst: KARST, swamp: SWAMP, mudflat: MUDFLAT, coral: CORAL, notch: NOTCH, tidal: TIDAL };
