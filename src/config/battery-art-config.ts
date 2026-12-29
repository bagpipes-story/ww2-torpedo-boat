// 沿岸砲の絵の定数（v0.13.17。前は blast-art-config の中の 1 種類）。ゲームの強さの値ではないので data/*.json には置かない。何も import しない（型だけ）。
// 絵は 2 種類: field＝ニューギニアの岸の 75 mm（us_03。椰子の下の、丸太と土の砲座。車輪と防盾の砲）・heavy＝ノルマンディーの 21 cm（us_07。造りかけのコンクリートの砲座。長い砲身と砲口制退器・爆弾の穴・擬装網）。
// どちらを使うかは砲の記録の id（data の gun.id）で選ぶ＝data は変えない。史実の確かめ（2026-12-28 WebSearch の抜粋のみ・本文は読めていない）:
// - 四一式 75 mm: 鉄の輪の木の車輪・管の脚（豪戦争記念館の記録）・2 つか 3 つに折れる防盾。砲身は短い（17〜19 口径）＝絵は見えるように長めの設計。フォン半島の砲座の造りの記録は見つからない＝丸太と土は設計。
// - 21 cm K 39 系（シュコダ）: 砲身 9.53 m・K 39/41 は砲口制退器つき。クリスベックの 3 門目は掩体が基礎だけで露天（beachesofnormandy の抜粋）・周りは爆弾の穴だらけ。砲座の細部・擬装網・後ろの弾薬庫の置き方は設計。
import type { MatColor } from './relief-art-config';

export type BatteryKind = 'field' | 'heavy';
/** 砲座の種類: field 丸太の砲座・heavy 造りかけのコンクリートの砲座（史実の露天の 3 門目）・pit 掘っただけの丸い砲座（us_07 のハードで増える 2 門＝ゲームの想定） */
export type BatterySite = 'field' | 'heavy' | 'pit';

/**
 * 1 種類の見せ方。長さの単位は「絵の単位」＝ scale m（heavy は前と同じ 1.6 倍の地図の大きさ）:
 * 砲の回り軸から砲口まで・砲身の後ろの端・脚か架台の後ろの端・砲架の半幅・砲身の絵の半幅・反動・砲口の火の口径 mm（絵だけ）・地面の絵の一辺・札を砲台の四角の下から離す m（heavy は後ろの弾薬庫の下へ）・砲架と砲身が床に落とす影のずれ
 */
export interface BatteryLook {
  readonly kind: BatteryKind;
  readonly site: BatterySite;
  readonly scale: number;
  readonly gunLen: number;
  readonly breech: number;
  readonly tail: number;
  readonly mountHalf: number;
  readonly barrelHalf: number;
  readonly recoil: number;
  readonly recoilS: number;
  readonly turnDps: number;
  readonly muzzleMm: number;
  /** 砲台の絵の一辺・地面の絵の一辺 */
  readonly artUnits: number;
  readonly groundUnits: number;
  /** 砲台の光の材料の細かさの倍（地図で 1.6 倍に引き伸ばす heavy と pit は粗め＝それでも画面の 1 画素より細かい。GPU の絵を 4 MB の内に） */
  readonly fine: number;
  readonly labelGapM: number;
  readonly shadow: readonly [number, number];
}
/** 砲台の絵の一辺（単位。heavy は × 1.6 ＝ 192 m。前と同じ地図の大きさ） */
export const BATTERY_ART_UNITS = 120;
const HEAVY = { kind: 'heavy', scale: 1.6, gunLen: 48, breech: 13, tail: 20, mountHalf: 13, barrelHalf: 6, recoil: 6, recoilS: 0.9, turnDps: 45, muzzleMm: 210, shadow: [3.4, 7.4] } as const;
export const BATTERY_LOOKS: Readonly<Record<BatterySite, BatteryLook>> = {
  field: { kind: 'field', site: 'field', scale: 1, gunLen: 38, breech: 11, tail: 22, mountHalf: 15, barrelHalf: 5.5, recoil: 7, recoilS: 0.55, turnDps: 45, muzzleMm: 150, artUnits: BATTERY_ART_UNITS, groundUnits: 168, fine: 1.7, labelGapM: 12, shadow: [2.6, 5.6] },
  heavy: { ...HEAVY, site: 'heavy', artUnits: BATTERY_ART_UNITS, groundUnits: 200, fine: 1.45, labelGapM: 36 },
  pit: { ...HEAVY, site: 'pit', artUnits: 104, groundUnits: 160, fine: 1.25, labelGapM: 18 },
};
/** 砲の記録の id → 1 門目・2 門目からの砲座（表に無い砲は field） */
const SITE_OF_GUN: Readonly<Record<string, readonly [BatterySite, BatterySite]>> = { skoda_21cm: ['heavy', 'pit'] };
/** order は任務の何門目か（us_07 の 1 門目だけが史実の砲台の場所） */
export const batteryLookOf = (gunId: string, order = 0): BatteryLook => BATTERY_LOOKS[SITE_OF_GUN[gunId]?.[order > 0 ? 1 : 0] ?? 'field'];

/** 砲の向き: 見張りの首振り（振れ 度・周期 秒）・射界の向きの限り 度 */
export const BATTERY_IDLE_SWING_DEG = 24;
export const BATTERY_IDLE_PERIOD_S = 13;
export const BATTERY_AIM_LIMIT_DEG = 85;
/** 砲口の閃光（絵だけ）: 半径 m（× scale）・寿命 秒 */
export const BATTERY_ART_FLASH_RADIUS_M = 62;
export const BATTERY_ART_FLASH_S = 0.24;
/** 発砲の音の出る点の、回り軸からの長さ（× scale）: v0.13.16 までの絵の砲口。絵が替わっても音の距離の帯は変えない */
export const BATTERY_SOUND_LEN = 46;
/** 弾の外れの水柱の高さ m（21 cm＝艦の主砲 20.3 cm の柱 116 m と同じくらい。駆逐艦の砲の飛沫より高い） */
export const BATTERY_COLUMN_M = 105;

/** 陸の物の素材（平らな面で見える R・G・B とつや。素材の番号の名は艦の物を借りる）: steelDeck 床・house コンクリートか丸太の切り口・wood 丸太・hatch 土嚢・canvas 葉・lino 土の堤・bulge 草・boatWood 木箱・dark 暗い金具・boot 暗い口 */
type LandMat = 'steelDeck' | 'house' | 'wood' | 'hatch' | 'canvas' | 'lino' | 'bulge' | 'boatWood' | 'dark' | 'boot' | 'bag';
export const BATTERY_LAND_MATS: Readonly<Record<BatteryKind, Readonly<Record<LandMat, MatColor>>>> = {
  field: {
    steelDeck: [92, 84, 66, 0.04], house: [168, 138, 92, 0.05], wood: [112, 82, 50, 0.1], hatch: [138, 122, 88, 0.05], canvas: [50, 70, 38, 0.06], lino: [84, 68, 44, 0.03], bulge: [50, 66, 34, 0.04],
    boatWood: [104, 84, 52, 0.08], dark: [40, 36, 32, 0.4], boot: [18, 16, 13, 0.02], bag: [82, 86, 52, 0.05],
  },
  heavy: {
    steelDeck: [130, 126, 114, 0.05], house: [148, 144, 130, 0.05], wood: [126, 100, 64, 0.06], hatch: [150, 134, 100, 0.05], canvas: [78, 90, 50, 0.06], lino: [118, 98, 68, 0.03], bulge: [76, 86, 48, 0.04],
    boatWood: [128, 102, 62, 0.08], dark: [70, 66, 60, 0.4], boot: [30, 28, 26, 0.02], bag: [112, 104, 70, 0.05],
  },
};
/** 砲の素材（敵の赤。夜の field は艦の主砲塔に近い明るさ・昼の heavy は一段深い＝昼の光でも桃色に見えない）: turret 防盾と装甲・barrel 砲身・mount 架台・roof 小さな金具・dark 車輪と溝 */
type GunMat = 'turret' | 'barrel' | 'mount' | 'roof' | 'dark' | 'steelDeck';
export const BATTERY_GUN_MATS: Readonly<Record<BatteryKind, Readonly<Record<GunMat, MatColor>>>> = {
  field: { turret: [160, 42, 36, 0.4], barrel: [178, 50, 42, 0.6], mount: [92, 30, 29, 0.25], roof: [126, 40, 35, 0.35], dark: [62, 23, 24, 0.3], steelDeck: [78, 30, 30, 0.2] },
  heavy: { turret: [158, 56, 48, 0.5], barrel: [176, 64, 54, 0.8], mount: [122, 46, 42, 0.3], roof: [150, 64, 55, 0.4], dark: [66, 26, 27, 0.4], steelDeck: [98, 40, 38, 0.2] },
};

/** 地面の絵（砲台のまわりの踏み固めた土・道・爆弾の穴。縁は溶ける）: 1 単位の画素・夜の tint（昼は白）と、昼の色 [草, 土, 踏み固めた土] */
export const BATTERY_GROUND_PX = 1.5;
export const BATTERY_GROUND_NIGHT = 0.52;
/** 回る砲が床に落とす影の濃さ [夜, 昼] */
export const BATTERY_GUN_SHADOW: readonly [number, number] = [0.5, 0.42];
export interface BatteryGroundLook {
  readonly grass: readonly [number, number, number];
  readonly earth: readonly [number, number, number];
  readonly worn: readonly [number, number, number];
  /** 土が出ている所の半径 [まだらの始まり, 終わり]・まわりの焦げた草が消える半径 [始まり, 終わり]（単位。その外は陸の絵の畑や林がそのまま見える） */
  readonly bare: readonly [number, number];
  readonly fade: readonly [number, number];
  /** 爆弾の穴 [x, y, 半径]（砲台の中心から。単位）。もっと外の穴は陸の絵（assets/land-craters） */
  readonly craters: readonly (readonly [number, number, number])[];
  /** 後ろの道の点 [x, y]（砲台の出入りの口から）と半幅。終わりから先は陸の絵の道（assets/land-zones の worn・land-bocage） */
  readonly path: readonly (readonly [number, number])[];
  readonly pathHalf: number;
  /** 折れ曲がった壕（記録: 砲座と退避壕を壕がつなぐ） */
  readonly trench: readonly (readonly [number, number])[];
}
/** 色は、陸の畑・林の床（land-bocage-config・land-palette-config）に、その場の明るさ（昼の tint × 平らな所の明るさ ＝ 約 0.72）を掛けた物に合わせる */
export const BATTERY_GROUNDS: Readonly<Record<BatterySite, BatteryGroundLook>> = {
  field: { grass: [58, 74, 44], earth: [96, 80, 56], worn: [124, 106, 76], bare: [28, 52], fade: [44, 66], craters: [], path: [[0, 26], [3, 44], [-6, 62], [2, 84]], pathHalf: 3.6, trench: [] },
  heavy: {
    grass: [96, 104, 64], earth: [116, 97, 69], worn: [136, 119, 90], bare: [42, 66], fade: [50, 82],
    craters: [[-68, -34, 10], [-52, -60, 7], [57, -52, 12], [76, -14, 6], [70, 36, 9], [-72, 28, 7], [-60, 56, 11], [22, -70, 5.5], [-24, -74, 4.5], [60, 70, 6]],
    path: [[30, 38], [44, 52], [40, 74], [54, 96]], pathHalf: 4,
    trench: [[-49, 6], [-58, 9], [-59, 2], [-69, 5], [-71, -3], [-82, 0]],
  },
  pit: {
    grass: [96, 104, 64], earth: [120, 100, 72], worn: [134, 116, 86], bare: [36, 58], fade: [42, 66],
    craters: [[-50, -44, 8], [48, -36, 6], [62, 10, 9.5], [-60, 18, 5.5], [34, 60, 7]],
    path: [[0, 34], [-6, 48], [-16, 62], [-18, 78]], pathHalf: 3.4,
    trench: [[36, 24], [46, 30], [44, 38], [55, 45], [52, 53]],
  },
};

/**
 * 射界の輪（systems/battery-arc。見た目だけ・起動時に 1 回）: 中はほとんど塗らず（v0.13.17 IP1。ユーザーの言葉「沿岸砲の圏内だと赤色になるので余計にみづらい」＝赤は敵の艇に残す）、縁のすぐ内だけの短い光・柔らかい縁の線・内へ向く目盛り。陸の上では線が薄れて消える（塗りの真っ直ぐな縁を陸に残さない）
 * 扇の数・塗りの α [中, 縁]・帯の幅（半径の割合と上限 m）・線の太さと α・線の縁の柔らかさ m・外の淡い光 [幅 m, α]・陸の塗りが消える幅 m・陸の端の線の α の倍・目盛りの間隔 度・長さ m [細, 太]・太さ・α
 */
export const BATTERY_ARC_ART = {
  /** 射程の短い砲（us_03 の 75 mm ＝ 900 m）は線も目盛りも光も細く */
  smallM: 1500, small: 0.66,
  sectors: 72, fill: [0.03, 0.24] as readonly [number, number], band: [0.075, 130] as readonly [number, number], line: 4.6, lineAlpha: 0.85, soft: 1.8, glow: [26, 0.16] as readonly [number, number], landFade: 40, landLine: 0.12,
  tickDeg: 10, tickLen: [20, 40] as readonly [number, number], tickWidth: 3.2, tickAlpha: 0.8,
} as const;
