// 陸の部品（assets/land-kit。樹冠・椰子・岩）の見せ方の定数（v0.13.17）。1 つの部品は形違いを variants 個持つ（回したり裏返したりしない＝月の向きがそろう）。何も import しない。
import type { LandRgb } from './land-palette-config';

export type PieceKind = 'crown' | 'palm' | 'rock';
export interface PieceSpec {
  readonly kind: PieceKind;
  /** 絵の半径 m（形違いごとに SIZE の間） */
  readonly r: number;
  readonly variants: number;
  /** 地の色（形違いごとに a〜b の間） */
  readonly a: LandRgb;
  readonly b: LandRgb;
  /** 樹冠の塊の数・塊の大きさの割合・葉の粒の強さ・椰子の葉の数 */
  readonly lobes: number;
  readonly lobeR: number;
  readonly leaf: number;
  /** 影の長さ（半径に対する割合。既定は PIECE_SHADOW_REACH。幹の高い椰子は葉の影が木から離れて落ちる） */
  readonly reach?: readonly [number, number];
}
export type PieceId = 'heliotrope' | 'saltbush' | 'cocoPalm' | 'under' | 'canopyA' | 'canopyB' | 'canopyC' | 'giant' | 'palm' | 'nipa' | 'mangrove' | 'shrub' | 'crag' | 'stone' | 'coralBlock' | 'coralStone' | 'bakau' | 'thorn' | 'orchardTree' | 'elm' | 'karst' | 'karstS' | 'fukugi' | 'ryuPine' | 'itajii';
export const LAND_PIECES: Readonly<Record<PieceId, PieceSpec>> = {
  under: { kind: 'crown', r: 7, variants: 12, a: [62, 88, 46], b: [84, 108, 52], lobes: 5, lobeR: 0.52, leaf: 0.5 },
  canopyA: { kind: 'crown', r: 13, variants: 19, a: [92, 132, 62], b: [112, 148, 72], lobes: 9, lobeR: 0.42, leaf: 0.42 },
  canopyB: { kind: 'crown', r: 14, variants: 19, a: [70, 118, 74], b: [88, 132, 84], lobes: 14, lobeR: 0.33, leaf: 0.38 },
  canopyC: { kind: 'crown', r: 12, variants: 16, a: [112, 148, 72], b: [132, 162, 84], lobes: 7, lobeR: 0.46, leaf: 0.5 },
  giant: { kind: 'crown', r: 18, variants: 14, a: [92, 130, 70], b: [112, 146, 82], lobes: 20, lobeR: 0.27, leaf: 0.34 },
  palm: { kind: 'palm', r: 11, variants: 14, a: [122, 150, 74], b: [150, 166, 86], lobes: 10, lobeR: 0, leaf: 0.6 },
  cocoPalm: { kind: 'palm', r: 9, variants: 18, a: [124, 148, 72], b: [160, 170, 88], lobes: 9, lobeR: 0, leaf: 0.6, reach: [0.5, 1.15] }, // 農園の椰子（間が空いて、1 本ずつ影が見える）
  nipa: { kind: 'palm', r: 9, variants: 12, a: [78, 122, 66], b: [98, 136, 70], lobes: 8, lobeR: 0, leaf: 0.6 },
  mangrove: { kind: 'crown', r: 9, variants: 14, a: [84, 112, 74], b: [104, 128, 82], lobes: 8, lobeR: 0.4, leaf: 0.5 },
  crag: { kind: 'rock', r: 15, variants: 12, a: [70, 70, 68], b: [94, 92, 86], lobes: 9, lobeR: 0.46, leaf: 0.3 }, // 岬の先の大きい暗い岩
  stone: { kind: 'rock', r: 8, variants: 12, a: [66, 66, 64], b: [88, 86, 80], lobes: 6, lobeR: 0.54, leaf: 0.25 },
  coralBlock: { kind: 'rock', r: 13, variants: 12, a: [98, 98, 92], b: [122, 120, 112], lobes: 9, lobeR: 0.46, leaf: 0.3 }, // 石灰岩とサンゴの岬の明るめの岩
  coralStone: { kind: 'rock', r: 7, variants: 12, a: [94, 94, 88], b: [118, 116, 108], lobes: 6, lobeR: 0.54, leaf: 0.25 },
  bakau: { kind: 'crown', r: 11, variants: 16, a: [104, 128, 72], b: [128, 144, 82], lobes: 12, lobeR: 0.34, leaf: 0.5 }, // 沼の前の列の明るいマングローブ
  shrub: { kind: 'crown', r: 6, variants: 14, a: [118, 132, 98], b: [150, 160, 120], lobes: 6, lobeR: 0.48, leaf: 0.5 },
  heliotrope: { kind: 'crown', r: 8, variants: 16, a: [104, 124, 88], b: [128, 144, 106], lobes: 9, lobeR: 0.4, leaf: 0.5 }, // 環礁の低い木（丸く広がる）
  saltbush: { kind: 'crown', r: 4.4, variants: 14, a: [132, 136, 98], b: [160, 158, 116], lobes: 5, lobeR: 0.54, leaf: 0.5 },
  // ノルマンディー（us_07）: 太い生け垣・果樹・垣と林の広葉樹（昼の光で黒くつぶれない明るさ）
  thorn: { kind: 'crown', r: 5.4, variants: 16, a: [88, 112, 54], b: [112, 132, 68], lobes: 5, lobeR: 0.54, leaf: 0.4 },
  orchardTree: { kind: 'crown', r: 6, variants: 12, a: [102, 126, 66], b: [118, 138, 76], lobes: 6, lobeR: 0.48, leaf: 0.4 },
  elm: { kind: 'crown', r: 11, variants: 19, a: [92, 118, 56], b: [118, 140, 72], lobes: 12, lobeR: 0.36, leaf: 0.4 },
  // 沖縄（jp_03）: 石灰岩の塊・福木の並木・琉球松・樫や椎の丸い樹冠
  karst: { kind: 'rock', r: 7, variants: 14, a: [112, 108, 96], b: [134, 129, 113], lobes: 7, lobeR: 0.5, leaf: 0.3 },
  karstS: { kind: 'rock', r: 3.2, variants: 10, a: [108, 105, 94], b: [130, 126, 111], lobes: 4, lobeR: 0.6, leaf: 0.2 },
  fukugi: { kind: 'crown', r: 4, variants: 12, a: [52, 80, 42], b: [72, 100, 50], lobes: 4, lobeR: 0.6, leaf: 0.5 },
  ryuPine: { kind: 'crown', r: 10, variants: 18, a: [66, 96, 56], b: [88, 114, 62], lobes: 20, lobeR: 0.26, leaf: 0.6 },
  itajii: { kind: 'crown', r: 11, variants: 18, a: [92, 122, 58], b: [120, 146, 72], lobes: 13, lobeR: 0.34, leaf: 0.5 },
};
/** 形違いごとの大きさの倍（置く時は拡大縮小しない＝整数の px へ写すだけで速い） */
export const PIECE_SIZE: readonly [number, number] = [0.68, 1.26];
/** 影: 濃さ・色・長さ（半径に対する割合。樹冠どうし・開けた地面） */
export const PIECE_SHADOW_ALPHA = 0.62;
export const PIECE_SHADOW_RGB: LandRgb = [6, 12, 20];
export const PIECE_SHADOW_REACH: readonly [number, number] = [0.3, 0.62];
/** 部品の光: 空の光・月の光 */
export const PIECE_AMBIENT = 0.3;
export const PIECE_DIRECT = 1.12;
