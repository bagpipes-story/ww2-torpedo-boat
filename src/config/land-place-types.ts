// 陸の場所の表の形（v0.13.17）。中身は land-place-<土地>-config.ts（土地ごとに 1 つのファイル）、任務との対応は land-place-config.ts。型だけ。
import type { BocageSpec } from './land-bocage-config';
import type { LandFieldSpec } from './land-field-config';
import type { GroundColorId, LandRgb } from './land-palette-config';
import type { LandReliefId } from './land-relief-config';

/** 岸の際の種類（描き方は assets/land-edge-<名>.ts・登録は assets/land-edge.ts） */
export type LandEdgeId = 'dune' | 'cove' | 'karst' | 'swamp' | 'mudflat' | 'coral' | 'notch' | 'tidal';
/** 植生の組（assets/land-veg-<名>.ts・登録は assets/land-veg.ts） */
export type LandVegId = 'rainforest' | 'palmForest' | 'atollScrub' | 'ryukyu' | 'bocage' | 'coneForest' | 'swampForest' | 'mudForest' | 'grassRidge' | 'palmCove' | 'palmIslet';
/** 目印（assets/land-mark-<名>.ts・登録は assets/land-mark.ts） */
export type LandMarkId = 'hamlet' | 'coconutRows' | 'airstrip' | 'farm' | 'craters' | 'fukugi';

/** 岸のある区間の見せ方。長さは m・岸の線（海域の縁）から陸の奥へ */
export interface LandLook {
  readonly edge: LandEdgeId;
  readonly veg: LandVegId;
  readonly relief: LandReliefId;
  /** 浜の幅 [狭い所, 広い所]（砂丘は砂の部分だけ・マングローブは砂の見える所の幅） */
  readonly beachM: readonly [number, number];
  /** 波打ち際の揺れ [縁に近い所, 奥まった所]（0〜30） */
  readonly wanderM: readonly [number, number];
  /** 0〜1: 岬の岩の多さ・林の中の草の開けた所の多さ・寄せ波の強さ */
  readonly rocks: number;
  readonly open: number;
  readonly surf: number;
  /** 地の色の差し替え（既定は land-palette-config の LAND_GROUND） */
  readonly colors?: Partial<Record<GroundColorId, LandRgb>>;
  /** 部品（樹冠など）に掛ける色 */
  readonly leaf?: LandRgb;
  /** 林か畑を遠くから見た平均の色（焼けるまでの塗り。tests/land-bake が本当の平均と比べる） */
  readonly avg: LandRgb;
}
/** 一部の区間だけ違う見せ方（x0〜x1。境は blendM の幅で混ざる。区間どうしは重ねない） */
export interface LandPart {
  readonly x0: number;
  readonly x1: number;
  readonly blendM?: number;
  readonly look: Partial<LandLook>;
}
/** 川: 河口の x・幅（岸の近く）・河口で広がる分・奥へ行くほどずれる割合。避ける物（assets/land-avoid）に触れない所だけ（tests/land-place） */
export interface LandRiver {
  readonly x: number;
  readonly wM: number;
  readonly mouthM: number;
  readonly lean: number;
  /** 河口の砂州: 波打ち際の手前で川が横へ曲がる m（東が正） */
  readonly spitM?: number;
}
/** 入り江: 中心の x・半分の幅・陸の側へ引く m（30 まで）。真ん中ほど浜が広い。これがある岸の浜の広さは、入り江で 1・ほかで狭く・岬で負（岩棚）になる */
export interface LandBay { readonly x: number; readonly halfM: number; readonly inM: number }
/** 岩の岬: 中心の x・半分の幅・海へ出る m（5 まで） */
export interface LandPoint { readonly x: number; readonly halfM: number; readonly outM: number }
/** 小島（海域の縁の外の水道の中だけ）: 中心・半径 */
export interface LandIslet { readonly x: number; readonly d: number; readonly rM: number }
/** 目印 1 つ: 中心 x・d、大きさ rM（意味は目印ごと）、向き 度（0 は岸に平行）、形違い v */
export interface LandMarkSpot { readonly id: LandMarkId; readonly x: number; readonly d: number; readonly rM: number; readonly rot?: number; readonly v?: number }

/** 岸 1 本の表 */
export interface LandShorePlace {
  readonly look: LandLook;
  readonly parts?: readonly LandPart[];
  /** 波打ち際の揺れの山の間隔 m（長い入り江 → 細かい揺れ。既定は LAND_COVES_M） */
  readonly coves?: readonly number[];
  readonly points?: readonly LandPoint[];
  readonly bays?: readonly LandBay[];
  readonly rivers?: readonly LandRiver[];
  readonly islets?: readonly LandIslet[];
  readonly marks?: readonly LandMarkSpot[];
  /** 畑の地割り（畑のある ryukyu だけ） */
  readonly fields?: LandFieldSpec;
  /** 生け垣の畑と冠水した牧場（植生が bocage だけ） */
  readonly bocage?: BocageSpec;
}
export interface LandPlace {
  readonly south?: LandShorePlace;
  readonly north?: LandShorePlace;
  /** 絵に掛ける色の差し替え [夜, 昼と夜明けの後]（既定は LAND_TINT） */
  readonly tint?: { readonly night?: number; readonly day?: number };
}
