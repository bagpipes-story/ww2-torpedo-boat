// 艦と艇の立体の絵の素材の番号と、立体 1 つの置き方の形（assets/relief-field が置く。色とつやは config/relief-art-config）。何も import しない。

/** 素材の番号（色とつやは config/relief-art-config の表） */
export const MAT = {
  none: 0, steelDeck: 1, wood: 2, lino: 3, hull: 4, boot: 5, house: 6, roof: 7, turret: 8, barrel: 9, bag: 10, funnel: 11, soot: 12, canvas: 13, boatWood: 14, glass: 15, plane: 16, mark: 17, dark: 18, bulge: 19, hatch: 20,
  tube: 21, window: 22, mount: 23,
} as const;

/** 角柱と円柱の置き方: z0 は底・h は高さ・bevel は縁の丸みの幅・drop は縁の下がり・facet は縁を平らな面取りに・dome は中央のふくらみ・slope は y（艦尾へ）1 単位ごとの屋根の傾き */
export interface Solid {
  readonly z0: number;
  readonly h: number;
  readonly mat: number;
  readonly v?: number;
  readonly bevel?: number;
  readonly drop?: number;
  readonly facet?: boolean;
  readonly dome?: number;
  readonly slope?: number;
  readonly slopeAt?: number;
  /** 傾きの頭打ちの高さ（前の傾いた面から平らな屋根へ） */
  readonly cap?: number;
  /** 縁の壁の厚さ（あれば中を floor の高さ・floorMat の素材に掘る＝銃座の枠・煙突の口） */
  readonly wall?: number;
  readonly floor?: number;
  readonly floorMat?: number;
  /** 稜線（丸みや面取りの内の端）の線を明るくする割合: 装甲の折れ目と段の縁が、光の向きに依らず 1 本の線で読める */
  readonly edge?: number;
}
