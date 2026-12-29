// 船体と水の見せ方（航跡・艇首の波・水線の泡・水に落ちる影）の船体の種類ごとの値。見た目だけ＝data/*.json には置かない。何も import しない。
// 距離は世界の m（絵の単位）・秒は実秒。k＝泡の強さ 0〜1 は速さから決める: 静音の速さではほとんど見えず、巡航は細く淡く、全速で太く長く白い（速さ＝見つかりやすさ、が目で分かる）。

/**
 * 船体のすぐまわりの水を 1 つずつ切る口。船体に落ちる月の影と水線の泡は船体の絵（systems/ship-light-shader）が輪郭の距離から描く＝ここでは描かない（二重にしない。船体の絵が使えない時だけ、ここの物が代わる）:
 * shadow＝月の側と反対へ落ちる船体の影・gap＝船体と泡を分ける暗い溝・waterline＝水線の細い泡・litShadow＝探照灯や星弾の反対の側へ伸びる長い影・bow＝艇首の飛沫の幕と艦首でめくれる波・trail＝通った道の泡と「く」の字の波
 */
export const HULL_WATER_PARTS = { shadow: false, gap: true, waterline: false, litShadow: true, bow: true, trail: true };

export interface HullWaterArt {
  /** 強さ 1 の速さ m/s と、強さが立ち上がる速さの割合 [始まり, 満ちる]・低い速さでも残る強さ */
  readonly refMps: number;
  readonly rise: readonly [number, number];
  readonly floor: number;
  /** 通った道の点: 間隔 m・数・残る秒 [巡航まで, 全速] */
  readonly spacingM: number;
  readonly cap: number;
  readonly lifeS: readonly [number, number];
  /** 泡の帯（濃い泡 → ほどけた泡 → 切れ端）: 幅（船幅の倍。艇尾 → 後ろ）・全速での幅の倍・濃さ [巡航まで, 全速]・濃い泡の秒 [巡航まで, 全速]・模様の 1 周の長さ（船幅の倍） */
  readonly churnW: readonly [number, number];
  readonly churnWide: number;
  readonly churnA: readonly [number, number];
  readonly churnS: readonly [number, number];
  readonly patternBeams: number;
  /** 切れ端の広がり（泡の幅の倍 [始め, 年を取って増える分]）・泡の下の撫でられた明るい水の道（幅は泡の倍・濃さ。0 は無し） */
  readonly ragW: readonly [number, number];
  readonly slick: readonly [number, number];
  /** 大きい艦だけ: 泡の塊（ほどけた泡と切れ端）の代わりに、長く続く平たい水の道を引く。濃さ [艇尾, 中ほど]・幅（船幅の倍 [艇尾, 広がり切り, 終わり]）・縁の波打ち。濃さ 0 は無し */
  readonly ribbonA: readonly [number, number];
  readonly ribbonW: readonly [number, number, number];
  readonly sway: number;
  /** 斜めに開く波: 開く傾き（tan）[強さ 0, 強さ 1]・始まる所（艇尾から前へ、船の長さの割合）・薄れる距離 m・帯の幅 m [始め, 100 m 先]・濃さ */
  readonly armTan: readonly [number, number];
  readonly armFrom: number;
  readonly armFadeM: number;
  readonly armW: readonly [number, number];
  readonly armA: number;
  /** 滑走する艇（艇首の両側に飛沫の幕・艇尾に鶏の尾）。false は艦首でめくれる波 */
  readonly planes: boolean;
  /** 幕・波の広がり（船幅の倍）と濃さ */
  readonly sheetW: number;
  readonly sheetA: number;
  /** 船体のすぐ外の暗い水（泡と船体を分ける溝）: 幅 m（画面では GAP_MIN_PX px 以上）と濃さ */
  readonly gapM: number;
  readonly gapA: number;
}

const BOAT: HullWaterArt = {
  refMps: 20, rise: [0.4, 0.92], floor: 0.07, spacingM: 9, cap: 116, lifeS: [6.5, 10],
  churnW: [1.1, 2.5], churnWide: 1.5, churnA: [0.72, 1], churnS: [1.1, 2.6], patternBeams: 24, ragW: [1.34, 0.5], slick: [1.5, 0.2], ribbonA: [0, 0], ribbonW: [1, 1, 1], sway: 0.3,
  armTan: [0.32, 0.2], armFrom: 0.62, armFadeM: 200, armW: [10, 34], armA: 0.7,
  planes: true, sheetW: 2.5, sheetA: 1, gapM: 1.3, gapA: 0.78,
};
const BARGE: HullWaterArt = {
  refMps: 5, rise: [0, 1], floor: 0.2, spacingM: 6, cap: 28, lifeS: [6, 6],
  churnW: [0.9, 1.7], churnWide: 1, churnA: [0.6, 0.6], churnS: [1.4, 1.4], patternBeams: 12, ragW: [1.3, 0.4], slick: [1.5, 0.12], ribbonA: [0, 0], ribbonW: [1, 1, 1], sway: 0.3,
  armTan: [0.34, 0.3], armFrom: 0.9, armFadeM: 60, armW: [5, 10], armA: 0.5,
  planes: false, sheetW: 0.42, sheetA: 0.6, gapM: 0.8, gapA: 0.5,
};
export const HULL_WATER: Readonly<Record<'boat' | 'follower' | 'barge' | 'shoalBarge' | 'ship', HullWaterArt>> = {
  boat: BOAT,
  follower: { ...BOAT, cap: 52, spacingM: 12, lifeS: [4, 6] },
  barge: BARGE,
  // 浅瀬の上を這う敵の大発（us_03）: かき混ぜた砂の淡い泡を長めに引き、船体のまわりに柔らかい暗がり（v0.13.17 IP1。ユーザーの言葉「浅瀬の上の大発が…見づらい」）
  shoalBarge: { ...BARGE, cap: 34, lifeS: [7.5, 7.5], churnW: [1, 2.3], churnA: [0.82, 0.82], churnS: [2, 2], slick: [1.5, 0.2], sheetW: 0.46, sheetA: 0.7, gapM: 1.5, gapA: 0.66 },
  ship: {
    refMps: 14, rise: [0.02, 0.8], floor: 0.12, spacingM: 26, cap: 72, lifeS: [34, 34],
    churnW: [0.62, 1.02], churnWide: 1.1, churnA: [1.05, 1.15], churnS: [4, 5], patternBeams: 14, ragW: [1.08, 0.28], slick: [1.25, 0], ribbonA: [1, 0.72], ribbonW: [0.7, 1.3, 0.8], sway: 0.12,
    armTan: [0.3, 0.25], armFrom: 0.96, armFadeM: 360, armW: [20, 38], armA: 0.95,
    planes: false, sheetW: 0.62, sheetA: 0.95, gapM: 1.6, gapA: 0.5,
  },
};

/** 強さ k がこの帯で「巡航」から「全速」の見え方へ替わる */
export const FAST_FROM: readonly [number, number] = [0.64, 0.92];
/** 泡の色（暗い海の上の月明かりの泡。白く飛ばさない。濃い泡・ほどけた泡・切れ端）と、開く波・飛沫の幕 [船体の側＝青灰, 外の縁＝白]・艦首の波の色 */
export const FOAM_TINT = 0xeaf3fb;
export const BROKEN_TINT = 0xc2d5e6;
export const RAGS_TINT = 0x9db6cc;
export const SLICK_TINT = 0x4f86a3;
export const ARM_TINT = 0xa6c0d8;
export const SHEET_TINTS: readonly [number, number] = [0x9db6cd, 0xf6fbff];
export const CURL_TINT = 0xe9f2fb;
/** 鶏の尾: 長さ（船の長さの倍 [巡航の上, 全速]）・脈打つ速さ Hz と長さの振れ・色・落とす影の濃さ */
export const PLUME_LEN: readonly [number, number] = [1.5, 3.4];
export const PLUME_HZ = 4.7;
export const PLUME_PULSE = 0.12;
export const PLUME_TINT = 0xf6fbff;
export const PLUME_SHADE = 0.34;

export const HULL_SHADOW_TINT = 0x02060d;
export const HULL_SHADOW_ALPHA = 0.42;
/** 影のずれ（船幅の割合。画面の右下＝月は左上） */
export const HULL_SHADOW_OFF: readonly [number, number] = [0.13, 0.2];
/** 船体と泡を分ける暗い溝の、画面での最小の幅 px */
export const GAP_MIN_PX = 1.6;
/**
 * 灯りに照らされた船体が、灯りと反対の側の海へ落とす長い影（「見つかっている」が一目で分かる絵）: 長さ m ＝ min(船の長さ × [0], [1] ＋ 船の長さ)・濃さ・先の細り。
 * 星弾の光は高い所から来る＝真下の近くでは短い
 */
export const LIT_SHADOW_LEN: readonly [number, number, number] = [3, 130, 0.9];
export const LIT_SHADOW_ALPHA = 0.72;
/** 昼の光の中で、灯りの影を薄める割合 */
export const LIT_SHADOW_DAY = 0.88;
/** 船体の横幅を読む輪切りの数 */
export const HULL_STATIONS = 15;
