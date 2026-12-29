// 畑の地割り（v0.13.17。assets/land-fields）の値。表 1 つが 1 つの土地の畑。何も import しない（型だけ）。冠水した牧場と果樹園のある畑は land-bocage-config。
import type { LandRgb } from './land-palette-config';

/** 畑 1 種: 色 A・色 B（畝の縞）・縞の間隔 m（0 は縞なし）・出やすさ */
export interface LandFieldKind { readonly a: LandRgb; readonly b: LandRgb; readonly rowM: number; readonly share: number }
export interface LandFieldSpec {
  readonly kinds: readonly LandFieldKind[];
  /** 区画の奥行き・幅 m（最小・最大） */
  readonly rowM: readonly [number, number];
  readonly colM: readonly [number, number];
  /** 区画の線の曲がり m [横, 奥へ] */
  readonly bendM: readonly [number, number];
  /** 小道の通る行の間隔（何行ごと）と、縦の小道の割合 */
  readonly laneEvery: number;
  readonly laneShare: number;
}
/** 屋我地島の小さな畑（1944 年の土地の使い方は確かめていない＝想定） */
export const YAGAJI_FIELDS: LandFieldSpec = {
  kinds: [
    { a: [132, 146, 78], b: [120, 134, 70], rowM: 6, share: 4 },
    { a: [150, 128, 88], b: [138, 116, 80], rowM: 7, share: 2.4 },
    { a: [112, 136, 72], b: [102, 124, 64], rowM: 5, share: 3 },
    { a: [158, 158, 96], b: [148, 148, 88], rowM: 0, share: 1.6 },
  ],
  rowM: [30, 58], colM: [34, 88], bendM: [60, 90], laneEvery: 4, laneShare: 0.12,
};
