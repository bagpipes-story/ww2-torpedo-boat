// 陸の地の色（v0.13.17）: 昼の光の平らな面の色（丘の明暗と、夜の色 land-art-config の LAND_TINT が掛かる）。土地ごとの違いは場所の表（land-place-*-config の look.colors）が差し替える。何も import しない。
export type LandRgb = readonly [number, number, number];
export type GroundColorId =
  | 'shallow' | 'shallowSand' | 'wetSand' | 'drySand' | 'drySandB' | 'weed' | 'scrub' | 'floor' | 'grass' | 'grassB' | 'dirt' | 'mud' | 'river'
  | 'rock' | 'rockB' | 'dune' | 'marram' | 'flood' | 'floodEdge' | 'lane';
export type LandPalette = Readonly<Record<GroundColorId, LandRgb>>;
/** 既定の色 */
export const LAND_GROUND: LandPalette = {
  shallow: [84, 144, 150], // 浅い水
  shallowSand: [166, 172, 148], // 底の砂が透ける水際
  wetSand: [132, 118, 92],
  drySand: [214, 198, 158],
  drySandB: [190, 170, 128],
  weed: [106, 94, 66], // 満潮の線の流れ藻
  scrub: [88, 104, 56], // 浜の裏の低い草
  floor: [34, 48, 32], // 林の床
  grass: [126, 136, 80],
  grassB: [102, 120, 66],
  dirt: [146, 124, 90],
  mud: [92, 84, 64],
  river: [84, 116, 124],
  rock: [150, 146, 134], // 石灰岩・サンゴの岩の面
  rockB: [106, 104, 98], // その割れ目
  dune: [206, 194, 152],
  marram: [146, 152, 98],
  flood: [122, 156, 176],
  floodEdge: [114, 124, 90],
  lane: [186, 170, 134],
};
/** 砂の色の組: 場所の表の colors に広げて使う（...LAND_SANDS.huon）。色は言葉の記録だけ（黒い・白い。docs の調べ）＝RGB は設計 */
export const LAND_SANDS = {
  /** フォン半島: 締まった黒い砂 */
  huon: { wetSand: [84, 82, 80], drySand: [134, 130, 124], drySandB: [116, 112, 106], shallowSand: [118, 128, 124], weed: [74, 70, 60] },
  /** 火山の島の暗い砂（カミギン島・カミンボ〔想定〕） */
  volcanic: { wetSand: [78, 74, 72], drySand: [128, 120, 112], drySandB: [108, 100, 92], shallowSand: [112, 122, 120], weed: [70, 64, 54] },
  /** サンゴの白い砂（ウェーク島・ボホール島の南東） */
  coral: { wetSand: [164, 158, 140], drySand: [226, 220, 200], drySandB: [206, 198, 174], shallowSand: [182, 196, 184], weed: [140, 132, 110], shallow: [96, 168, 172] },
  /** 沖縄の内海の明るい砂泥 */
  ryukyu: { wetSand: [140, 132, 108], drySand: [208, 198, 168], drySandB: [186, 174, 142], shallowSand: [170, 178, 154], mud: [118, 116, 92] },
  /** ノルマンディーの広く濡れた砂 */
  normandy: { wetSand: [142, 128, 100], drySand: [220, 206, 168], drySandB: [200, 182, 142] },
} as const satisfies Record<string, Partial<Record<GroundColorId, LandRgb>>>;
