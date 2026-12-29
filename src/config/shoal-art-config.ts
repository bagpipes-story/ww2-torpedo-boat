// 礁と浅瀬の絵の見せ方の定数（v0.13.2。ユーザーの要望 2026-12-23「礁や浅瀬のグラフィックを作って欲しい」）。ゲームの強さの値ではない（座礁の範囲＝data の shallows の長方形と安全速力は変えない）。何も import しない。
// 画素の式は assets/shoal-shape・テクスチャは assets/shoal-art・持ち主は systems/shoal-fx。
// 約束: 絵は座礁の長方形を必ず全部覆い、不揃いな縁は長方形の外側へだけ出る（安全に見えて座礁する所を作らない。tests/shoal-art が確かめる）。

/** 絵の種類: reef＝沖の礁（縁に直角の溝・枝サンゴの塊）・shoal＝砂の浅瀬・shore＝岸沿いの礁（沖の縁に礁・岸に砂地）・flat＝干潟（砂の紋と水の筋） */
export type ShoalKind = 'reef' | 'shoal' | 'shore' | 'flat';

/** data の浅瀬の名（label_ja）→ 絵の種類。表に無い名は SHOAL_KIND_DEFAULT */
export const SHOAL_KIND_BY_LABEL: Readonly<Record<string, ShoalKind>> = {
  サンゴ礁: 'reef',
  礁: 'reef',
  浅瀬: 'shoal',
  '浅瀬（岸沿い）': 'shore',
  '浅瀬（干潟）': 'flat',
};
export const SHOAL_KIND_DEFAULT: ShoalKind = 'reef';

/** 1 m あたりの px（任務の開始に 1 回で作る重さとの釣り合い。並べる周期 × これは整数）・長方形の外へ描く余白 m（不揃いな縁と寄せ波がここに出る）・海域の幅いっぱいの浅瀬を同じ絵で並べる周期 m（左右は継ぎ目なく続く） */
export const SHOAL_ART_PX_PER_M = 0.7;
export const SHOAL_PAD_M = 56;
export const SHOAL_BAND_PERIOD_M = 2000;

/** 縁の位置: 長方形の縁から外へ平均 m と揺れ m（揺れ < 平均＝縁は必ず外側）・縁から濃くなるまでの幅 m・底の絵の濃さの上限 */
export const SHOAL_EDGE_OUT_M = 27;
export const SHOAL_EDGE_WOBBLE_M = 24;
export const SHOAL_EDGE_FADE_M = 9;
export const SHOAL_ALPHA_MAX = 0.95;

/** 礁の縁の溝（縁に直角に並ぶ指の形）: 間隔 m・長さ m（最小・最大）・溝の濃さ。礁の外の稜（白く浅い帯）の位置と幅 m */
export const SHOAL_SPUR_STEP_M = 25;
export const SHOAL_SPUR_LEN_M: readonly [number, number] = [46, 112];
export const SHOAL_GROOVE_ALPHA = 0.85;
export const SHOAL_CREST_M: readonly [number, number] = [78, 34];

/** サンゴの塊: 種類ごとの 1 ヘクタール（1 万 m²）あたりの数と半径 m（最小・最大） */
export const SHOAL_HEADS_PER_HA: Readonly<Record<ShoalKind, number>> = { reef: 9, shoal: 1.6, shore: 7, flat: 0 };
export const SHOAL_HEAD_R_M: readonly [number, number] = [5, 20];
/** 塊 1 つは小さな丸の群れ（枝サンゴの株）: 丸の数（最小・最大）と、塊の周りの白い砂の輪の幅 m */
export const SHOAL_HEAD_LOBES: readonly [number, number] = [5, 13];
export const SHOAL_HALO_M = 5;
/** 濃淡の格子の跡を消すゆがみ m */
export const SHOAL_WARP_M = 120;
/** 干潟と砂の浅瀬: 砂の紋の間隔 m・水の筋（干潟）の間隔 m と太さ（間隔の割合） */
export const SHOAL_RIPPLE_M = 11;
export const SHOAL_RUNNEL_M = 210;
export const SHOAL_RUNNEL_WIDTH = 0.1;

/** 昼の色 [r, g, b]（夜は SHOAL_TINT を掛けて暗く青く）: 縁の深い水・浅い水・砂（2 色）・砂だまり・干潟（濡れた砂・乾いた砂・水の筋） */
export type Rgb = readonly [number, number, number];
export const SHOAL_COLORS: Readonly<Record<'deep' | 'water' | 'sandDark' | 'sandLight' | 'sandBank' | 'mudWet' | 'mudDry' | 'runnel', Rgb>> = {
  deep: [26, 84, 108],
  water: [64, 164, 164],
  sandDark: [150, 158, 128],
  sandLight: [220, 212, 168],
  sandBank: [212, 212, 178],
  mudWet: [112, 110, 98],
  mudDry: [176, 166, 140],
  runnel: [88, 112, 126],
};
/** 礁の平らな面（2 色）とサンゴの塊（影・面・光）の色・塊の濃さ・まわりの白い砂の輪の濃さ・砂だまり（淡い温かい灰）の濃さ */
export interface ShoalReefLook {
  readonly flatDark: Rgb;
  readonly flatLight: Rgb;
  readonly headDark: Rgb;
  readonly headMid: Rgb;
  readonly headLight: Rgb;
  readonly head: number;
  readonly halo: number;
  readonly bank: number;
}
const WARM_REEF: ShoalReefLook = { flatDark: [112, 116, 78], flatLight: [166, 160, 110], headDark: [66, 62, 44], headMid: [128, 104, 66], headLight: [204, 170, 112], head: 1, halo: 0.42, bank: 0 };
/**
 * 岸沿いの礁（us_03）は冷たいオリーブと青緑で、塊のまわりとの差も小さく（v0.13.17 IP1。ユーザーの言葉 2026-12-29「浅瀬の上の大発が暗色系統で見づらいですね」）:
 * 前の赤茶の塊は、そこを這う小さな赤い大発と同じ色・同じ大きさ・同じ暗さだった。赤い系統は敵だけに残す
 */
const COOL_REEF: ShoalReefLook = { flatDark: [72, 118, 114], flatLight: [130, 164, 138], headDark: [42, 78, 82], headMid: [74, 118, 108], headLight: [146, 184, 156], head: 0.8, halo: 0.26, bank: 0.65 };
export const SHOAL_REEF_LOOKS: Readonly<Record<ShoalKind, ShoalReefLook>> = { reef: WARM_REEF, shoal: WARM_REEF, shore: COOL_REEF, flat: WARM_REEF };

/**
 * 光（data の moon）ごとに絵へ掛ける色。夜明けの段で昼の色（SHOAL_DAY_TINT）へ寄せる。
 * 昼の色は種類ごと: 砂とサンゴは昼の海と同じくらいの明るさまで落とす（明るい砂の上では HUD の赤と青の字が読めない）。干潟はもともと暗い砂なので軽く。
 * 岸沿いの礁は青緑へ寄せる（v0.13.17 IP1。前は緑の塊が岸の茂みに見えた。明るさは同じ）
 */
export const SHOAL_TINT: Readonly<Record<'dark' | 'half' | 'full', number>> = { dark: 0x5c6c8a, half: 0x6e7e9c, full: 0x7a8aa8 };
export const SHOAL_DAY_TINT: Readonly<Record<ShoalKind, number>> = { reef: 0x8c9aa4, shoal: 0x808e98, shore: 0x6c9cb4, flat: 0xdce2e6 };
/** 寄せ波: 光ごとの濃さ・寄せて引く周期 秒・引いた時の濃さの割合 */
export const SHOAL_FOAM_ALPHA: Readonly<Record<'dark' | 'half' | 'full' | 'day', number>> = { dark: 0.85, half: 0.88, full: 0.9, day: 0.95 };
/** 寄せ波の色: 底の絵に掛けた色から白へ寄せる割合（夜でも白く見える） */
export const SHOAL_FOAM_WHITEN = 0.62;
export const SHOAL_FOAM_PERIOD_S = 5.5;
export const SHOAL_FOAM_EBB = 0.55;

/** 深さ: 底の絵は海の面（SEA_ART_DEPTH −0.1）の下＝波・格子の線・月のきらめきが礁の上を流れる。寄せ波は海の面の上・格子の線（0）の下 */
export const SHOAL_BED_DEPTH = -0.2;
export const SHOAL_FOAM_DEPTH = -0.05;

/** 出撃前の説明の間に 1 コマで作る行の数（us_01 の 498 行で約 2 秒ぶん。1 コマ数 ms） */
export const SHOAL_PREP_ROWS = 5;

/** 絵だけの乱数の種（ゲームの乱数とは別。浅瀬の番号を足す） */
export const ART_SEED_SHOAL = 7431;
