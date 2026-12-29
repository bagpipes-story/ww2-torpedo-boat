// ノルマンディーの生け垣の畑と冠水した牧場（v0.13.17。us_07）の値。形は assets/land-parcels（区画の割り方）・land-bocage（色と水）・land-veg-bocage（生け垣と木）。何も import しない（型だけ）。
// 記録（WebSearch の抜粋）: 砂丘のすぐ後ろの牧場は冠水し、数本の細い土手道だけが渡る・湿地の区画は岸に直角の細長い帯・その奥は生け垣に囲まれた牧場。畑の大きさ・果樹園・農家・道の場所は想定。
import type { LandRgb } from './land-palette-config';

/** 区画の境の種類: 生け垣・両側が生け垣の小道・水路・冠水地を渡る土手道・垣の無い踏み分け */
export type ParcelEdge = 'hedge' | 'lane' | 'ditch' | 'causeway' | 'soft';
/** 畑 1 種: 色 A・色 B・縞の間隔 m（0 はまだらだけ）と強さ・出やすさ */
export interface ParcelKind { readonly a: LandRgb; readonly b: LandRgb; readonly rowM: number; readonly rows: number; readonly share: number; readonly crop?: 'orchard' | 'wood' }
/** 岸から奥へ走る大きな境: 湿地の奥の端（d ＝ BLOCK_D）での x・奥へ 1 m ごとに横へ何 m・種類 [湿地, 奥] */
export interface BlockCut { readonly x: number; readonly lean: number; readonly edge: readonly [ParcelEdge, ParcelEdge] }
export interface BocageSpec {
  readonly cuts: readonly BlockCut[];
  /** 境と境の間ごと: 湿地の奥の端の d [左の端, 右の端]・その線の種類・畑の向き 度（0 は岸に平行） */
  readonly blocks: readonly { readonly d: readonly [number, number]; readonly edge: ParcelEdge; readonly deg: number }[];
  /** 湿地の帯の幅 m・畑の広さ m²（小さい方・大きい方） */
  readonly stripM: readonly [number, number];
  readonly areaM2: readonly [number, number];
  readonly kinds: readonly ParcelKind[];
  /** 曲がりを止める所（村の十字路。道が絵の村とそろう）: x・d・半径 */
  readonly still: { readonly x: number; readonly d: number; readonly r: number };
}
export const BLOCK_D = 400;
/** 村の十字路 */
const VILLAGE = { x: 4960, d: 402 } as const;

export const NORMANDY_BOCAGE: BocageSpec = {
  cuts: [
    { x: 180, lean: 0.14, edge: ['causeway', 'lane'] },
    { x: 860, lean: -0.16, edge: ['ditch', 'hedge'] },
    { x: 2050, lean: -0.1, edge: ['causeway', 'lane'] },
    { x: 2500, lean: 0.2, edge: ['ditch', 'hedge'] },
    { x: 3620, lean: -0.12, edge: ['causeway', 'lane'] },
    { x: 4250, lean: 0.1, edge: ['ditch', 'hedge'] },
    { x: VILLAGE.x, lean: -0.16, edge: ['causeway', 'lane'] },
    { x: 5580, lean: 0.12, edge: ['ditch', 'hedge'] },
  ],
  blocks: [
    { d: [372, 300], edge: 'lane', deg: 12 },
    { d: [330, 286], edge: 'hedge', deg: -24 },
    { d: [318, 398], edge: 'lane', deg: 20 },
    { d: [404, 388], edge: 'hedge', deg: -9 },
    { d: [348, 270], edge: 'lane', deg: 31 },
    { d: [296, VILLAGE.d], edge: 'lane', deg: -16 },
    { d: [VILLAGE.d, 330], edge: 'lane', deg: 27 },
    { d: [276, 356], edge: 'hedge', deg: -30 },
  ],
  stripM: [46, 118], areaM2: [5200, 24000],
  kinds: [
    { a: [128, 148, 80], b: [112, 134, 70], rowM: 0, rows: 0, share: 5 },
    { a: [142, 158, 90], b: [128, 146, 80], rowM: 17, rows: 0.35, share: 4 },
    { a: [114, 136, 74], b: [100, 122, 64], rowM: 0, rows: 0, share: 4 },
    { a: [158, 162, 100], b: [142, 148, 88], rowM: 11, rows: 0.45, share: 2 },
    { a: [170, 164, 108], b: [156, 150, 96], rowM: 8, rows: 0.4, share: 1.3 },
    { a: [142, 122, 92], b: [128, 108, 80], rowM: 7, rows: 0.5, share: 0.5 },
    { a: [124, 146, 82], b: [112, 134, 72], rowM: 0, rows: 0, share: 0.4, crop: 'orchard' },
    { a: [78, 92, 54], b: [66, 80, 46], rowM: 0, rows: 0, share: 1.1, crop: 'wood' },
  ],
  still: { ...VILLAGE, r: 110 },
};

/** 境のうねり: 大きな曲がり・細かい曲がりの [振れ m, 山の間隔 m] */
export const PARCEL_WARP: readonly [readonly [number, number], readonly [number, number]] = [[66, 430], [17, 120]];
/** 道の半分の幅 m（小道・土手道）・水路の半分の幅 m・踏み分け道の半分の幅 m */
export const LANE_M = 3.2;
export const CAUSEWAY_M = 4.4;
export const DITCH_M = 1.5;
export const TRACK_M = 2.2;
/** 湿地の色: 乾いた牧場 2 色・湿った所・空を映す水（明るい・暗い・深い）・水の下の草・岸の濡れた草・水から出る草・杭 */
export const MARSH_RGB = {
  dry: [134, 148, 90], dryB: [118, 134, 80], damp: [108, 122, 74], water: [142, 160, 172], waterB: [106, 127, 143], deep: [86, 108, 126], drowned: [104, 120, 100], soak: [82, 96, 58], bank: [116, 130, 76], post: [58, 56, 46],
} as const satisfies Record<string, LandRgb>;
/** 冠水: 始まりの奥行き m（乱れでずれる）・区画の低さによる水面の差の元 m・名の字のまわりの乾いた幅 m */
export const FLOOD_FROM_M = 128;
export const FLOOD_LOW_M = 36;
export const NAME_DRY_M = 40;

/** 爆撃の穴（重い砲台のまわり。記録: 前の夜に約 598 トンの爆弾・「穴だらけ」）: 並んで落ちた列の数・1 列の数・間隔 m・半径 m・砲台からの列の中心の距離 m・砲台に近すぎない m */
export const BOMBS = { sticks: 7, each: 6, gapM: [26, 58], r: [5.5, 12.5], outM: [110, 330], keepM: 90 } as const;
export const CRATER_RGB = { soil: [150, 130, 96], deep: [114, 96, 70], scorch: [122, 122, 78] } as const satisfies Record<string, LandRgb>;
/** 砲台のまわりの、垣がまばらになる幅 m（よける半径の外）と、畑の色が草地へ寄る幅 m */
export const GUN_BROKEN_M = 110;
export const GUN_COMMON_M: readonly [number, number] = [-36, 70];
