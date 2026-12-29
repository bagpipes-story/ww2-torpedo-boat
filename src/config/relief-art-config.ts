// 艦と艇の立体の絵（assets/relief-*・systems/ship-light-*）の見せ方の定数: 素材ごとの色とつや・月と昼の光・縁の帯・海に落ちる影と泡。ゲームの強さの値ではないので data/*.json には置かない。何も import しない。
// 色の決め（ユーザー）: 敵＝赤・味方＝青・自艇＝白。1 隻は 1 つの色の系統のまま、明るさの幅だけを広く取る。
// 自艇は「まぎれもない白」（画面の船体の平均の明るさ 190〜205）: 甲板まで白く、形は影・継ぎ目・一段暗い発射管と、黒い機銃・風防・細い暗い輪郭で見せる。灰色の甲板にすると、小さな絵では鼠色の艇に見えた。
// 敵と味方の艦の明るさの組み立て: 甲板はほとんど黒に近い暗さ・舷は中くらいに暗く・主砲塔の屋根と発射管と塔の頂が一番明るい＝引き 0.32 でも主砲塔の数が数えられる。副砲と高角砲は主砲塔より 1 段暗い。

/** 素材 1 つ: 月の光が真上の平らな面に当たった時に画面に見える色 R・G・B（0〜255）と、つや（0〜1）。光の前の地の色は assets/relief-shade の albedoOf が逆算する */
export type MatColor = readonly [number, number, number, number];
export type FactionId = 'enemy' | 'ally' | 'own' | 'cargo';
/** 敵の大発で差し替える素材（番号 → 色）: 荷台の板・舷・機関の覆い・道板と艇長の台・道板の桁・荷・兵の頭と縄・艇長 */
const BARGE_REDS: Readonly<Record<number, MatColor>> = {
  2: [164, 44, 46, 0.07], 4: [232, 48, 46, 0.3], 6: [240, 82, 74, 0.24], 7: [238, 66, 60, 0.35], 8: [255, 134, 116, 0.5], 10: [250, 164, 146, 0.05], 18: [92, 22, 30, 0.3], 20: [238, 122, 108, 0.2],
};
/** 素材の番号（assets/relief-field の MAT）の順: なし・鋼の甲板・木・リノリウム・舷・水線の帯・構造物・屋根・砲塔・砲身・防水布・煙突・煤・帆布・短艇の中・硝子・機・印・暗い金具・張り出し・昇降口・管・窓・副砲 */
export const RELIEF_PALETTES: Readonly<Record<FactionId, readonly MatColor[]>> = {
  enemy: [
    [0, 0, 0, 0], [72, 29, 33, 0.14], [92, 42, 37, 0.07], [86, 35, 36, 0.1], [124, 43, 45, 0.3], [34, 13, 18, 0.6], [122, 57, 55, 0.24], [158, 81, 71, 0.4], [202, 110, 93, 0.6], [178, 96, 83, 0.9],
    [222, 160, 138, 0.05], [104, 47, 48, 0.4], [9, 5, 7, 0], [168, 111, 99, 0.08], [88, 49, 45, 0.1], [36, 22, 27, 1], [148, 73, 64, 0.45], [112, 34, 38, 0.3], [50, 23, 28, 0.4], [80, 29, 34, 0.3], [96, 44, 45, 0.2],
    [199, 110, 95, 0.85], [40, 20, 24, 0.6], [151, 77, 67, 0.45],
  ],
  ally: [
    [0, 0, 0, 0], [24, 71, 129, 0.14], [32, 84, 138, 0.07], [28, 77, 134, 0.1], [42, 112, 184, 0.3], [11, 23, 42, 0.6], [58, 115, 171, 0.24], [93, 150, 200, 0.4], [143, 196, 238, 0.6], [116, 171, 217, 0.9],
    [182, 214, 237, 0.05], [46, 95, 149, 0.4], [4, 7, 13, 0], [134, 176, 210, 0.08], [60, 94, 130, 0.1], [22, 37, 57, 1], [96, 148, 194, 0.45], [32, 79, 143, 0.3], [25, 46, 73, 0.4], [18, 59, 113, 0.3], [41, 92, 146, 0.2],
    [127, 180, 224, 0.85], [16, 29, 47, 0.6], [81, 132, 180, 0.45],
  ],
  own: [
    [0, 0, 0, 0], [216, 219, 224, 0.2], [222, 225, 229, 0.12], [218, 221, 226, 0.14], [244, 247, 250, 0.5], [128, 134, 142, 0.6], [243, 246, 249, 0.35], [238, 241, 245, 0.4], [234, 237, 242, 0.45], [28, 31, 36, 0.9],
    [214, 216, 214, 0.05], [137, 142, 147, 0.4], [12, 14, 18, 0], [222, 222, 218, 0.08], [150, 148, 144, 0.1], [29, 33, 40, 1], [232, 236, 240, 0.4], [122, 128, 136, 0.3], [46, 51, 59, 0.6], [172, 176, 181, 0.4],
    [164, 168, 174, 0.3], [188, 194, 202, 0.85], [24, 28, 36, 0.6], [179, 183, 188, 0.45],
  ],
  cargo: [
    [0, 0, 0, 0], [78, 32, 35, 0.12], [98, 47, 41, 0.06], [88, 38, 39, 0.1], [130, 45, 47, 0.3], [35, 13, 18, 0.6], [132, 66, 61, 0.24], [166, 95, 85, 0.4], [194, 118, 104, 0.5], [172, 102, 92, 0.8],
    [214, 158, 142, 0.05], [96, 43, 44, 0.4], [9, 5, 7, 0], [158, 104, 93, 0.06], [104, 58, 51, 0.1], [36, 22, 28, 1], [168, 100, 92, 0.3], [116, 36, 39, 0.3], [48, 22, 27, 0.4], [68, 25, 29, 0.3], [88, 42, 42, 0.2],
    [188, 116, 105, 0.6], [40, 21, 24, 0.6], [154, 90, 84, 0.4],
  ],
};

/**
 * 敵の大発だけの色（v0.13.17 IP1。ユーザーの言葉 2026-12-29「浅瀬の上の大発が暗色系統で見づらいですね」）: 艦の赤は暗い甲板の上に明るい砲塔を置く組み立て＝長さ 30・幅 7 単位の大発では暗い所だけが残り、浅瀬の岩と同じ明るさに沈んだ。
 * 舷と道板を明るく鮮やかな赤に、荷台の窪みだけを暗く残す。形・大きさ・当たりは同じ。素材の並びは RELIEF_PALETTES と同じで、大発の使わない素材は敵の表のまま
 */
export const ENEMY_BARGE_PALETTE: readonly MatColor[] = RELIEF_PALETTES.enemy.map((c, i) => BARGE_REDS[i] ?? c);

/** 月の光: 画面の左上から（x は右・y は下・z は上。長さ 1 に直して使う）。艦が回っても世界に固定 */
export const MOON_DIR: readonly [number, number, number] = [-0.52, -0.6, 0.62];
export const MOON_COLOR: readonly [number, number, number] = [1.34, 1.33, 1.36];
/** 空の光（上を向く面ほど明るい。青い＝影の中が冷たく沈む）と、海からの弱い照り返し。月と合わせて、平らな面で 1 になる（sky の緑 ＋ 月の緑 × 月の高さ） */
export const SKY_COLOR: readonly [number, number, number] = [0.165, 0.178, 0.25];
export const BOUNCE_COLOR: readonly [number, number, number] = [0.05, 0.05, 0.07];
/** 明るさ → 画面: 1 − exp(−TONE_GAIN × 明るさ) の平方根に、TONE_CURVE だけ S 字を混ぜる（白く飛ばず、影は締まる） */
export const TONE_GAIN = 2.9;
export const TONE_CURVE = 0.35;
/** 影の濃さ（1 で月の光が 0）・つやの強さ・法線の傾きの上限（崖の縁が光りすぎない）・船体を 1 つの丸い塊と見た時の舷ごとの明暗 */
export const SHADOW_DEPTH = 0.9;
export const GLOSS_GAIN = 0.55;
/** つやの光に陣営の色を混ぜる割合（鋼の照り返しが灰色に抜けない） */
export const GLOSS_HUE = 0.62;
export const SLOPE_CAP = 2.4;
export const FORM_MOON = 0.22;
/** 灯の漏れる素材（艦橋の窓）の明るさと、その暖かい色。艦の色の系統の外の、ごく小さな差し色（艦橋だけ） */
export const GLOW_WINDOW = 0.42;
export const GLOW_COLOR: readonly [number, number, number] = [1, 0.5, 0.18];
/** 夜明けと昼（海の明るさの段で夜の値から移る）: 低い太陽の色と空の光・つやの倍 */
export const SUN_COLOR: readonly [number, number, number] = [1.2, 1.16, 1.08];
export const DAY_SKY_COLOR: readonly [number, number, number] = [0.42, 0.45, 0.5];
/** 昼の地の色 [倍, 陣営の色を足す量]: 夜のために黒に近くした甲板を持ち上げ、明るい所は抑える */
export const DAY_LIFT: readonly [number, number] = [0.72, 0.035];

/**
 * 縁の帯（陣営の色の細い光。引いた画面で敵味方と輪郭を残す）: 色・幅の画面の px の下限 [寄り, 引き]・濃さ [寄り, 引き]・引いた画面で小さな物を 1 つの明るい形にまとめる強さ（甲板と銃座の暗さを埋める）・
 * 引いた画面で輪郭を外へ太らせる px（小さな機だけ）・月の反対の側の倍。引きは殴り込みのズーム 0.72 → 0.32 で寄りの値から移る
 */
export interface RimLook {
  readonly color: readonly [number, number, number];
  readonly px: readonly [number, number];
  readonly alpha: readonly [number, number];
  readonly fill: number;
  readonly swell: number;
  readonly shade: number;
  /** 船体の上の影の濃さ（省けば SHADOW_DEPTH）・短い光を浴びた時に絞る量（省けば 0。白い自艇だけ: 炎や探照灯の中で真っ白に飛ばず、機銃と影と暖かい色が残る） */
  readonly umbra?: number;
  readonly stop?: number;
}
/** 夜の機（ブラックキャット）は、照明弾に照らされた明るい波の上でも形が読める淡い氷灰（ユーザーの言葉「黒色でとても見づらいです。見えるようにしてください」）・陸の物は草木の暗い緑＝光の帯なし */
export type RimId = FactionId | 'nightPlane' | 'enemyPlane' | 'enemyBarge' | 'shoreGun' | 'land';
export const RIM_LOOKS: Readonly<Record<RimId, RimLook>> = {
  enemy: { color: [226, 116, 100], px: [1.5, 1.6], alpha: [0.78, 0.8], fill: 0, swell: 0, shade: 0.64 },
  ally: { color: [146, 210, 255], px: [2, 2], alpha: [0.85, 0.92], fill: 0.08, swell: 0, shade: 0.72 },
  own: { color: [250, 252, 255], px: [1.5, 1.6], alpha: [0.78, 0.8], fill: 0.62, swell: 0, shade: 0.92, umbra: 0.7, stop: 0.55 },
  cargo: { color: [214, 108, 95], px: [1.5, 1.6], alpha: [0.78, 0.8], fill: 0, swell: 0, shade: 0.64 },
  nightPlane: { color: [208, 222, 236], px: [1.8, 2.4], alpha: [0.95, 1], fill: 0.75, swell: 0.9, shade: 0.9 },
  enemyPlane: { color: [255, 184, 160], px: [1.4, 1.7], alpha: [0.88, 0.95], fill: 0.1, swell: 0, shade: 0.88 },
  enemyBarge: { color: [255, 176, 158], px: [1.5, 1.4], alpha: [0.9, 0.72], fill: 0, swell: 0, shade: 0.86 },
  shoreGun: { color: [238, 142, 122], px: [1.2, 1.5], alpha: [0.55, 0.8], fill: 0, swell: 0, shade: 0.64 },
  land: { color: [40, 40, 28], px: [1, 1], alpha: [0.3, 0.16], fill: 0, swell: 0, shade: 0.64 },
};
/** 白い自艇だけ（とても小さな絵なので、影と隙間の暗さが集まると鼠色に見える。影の濃さは RIM_LOOKS.own.umbra）: 甲板の縁の溝の明るさの倍・部品の根元の暗がりの倍・
 * 焼いた 1 枚の絵の中くらいの明るさを持ち上げる量（光の描画は材料を縮めてから光を当てるので、同じ式でも縮めた絵より明るい。段が替わっても艇の白さが変わらない） */
export const WHITE_BOAT = { gutter: 0.86, crevice: 0.6, flat: 0.36 } as const;
export const RIM_WIDTH_UNITS = 0.85;
/** 縁の帯の幅の上限（船幅の半分に対する割合。画面で 1.5 px は残す）: 引いた画面で甲板と砲塔を塗りつぶさない */
export const RIM_BEAM_SHARE = 0.2;
/** 段 2（焼いた 1 枚の絵）の引いた画面用の、縮めた絵（systems/flat-far）: 1 単位の画素・まわりの余白（画素）・移る所（画面の 1 px に入る単位 [始め, 終わり]）・縁の帯の明るさの平均（月の側 1 と反対の側 shade の間） */
export const FAR_TEXELS = 1.25;
export const FAR_MARGIN = 4;
export const FAR_FROM_PX: readonly [number, number] = [1.4, 1.9];
export const FAR_EDGE_SHADE = 0.86;
/** ブラックキャットの胴と翼（味方の機の青を抜いて明るくした灰青） */
export const NIGHT_PLANE_COLOR: MatColor = [140, 164, 188, 0.35];
/** 敵の機の胴と翼（艦の舷と同じ深い赤。明るい縁 RIM_LOOKS.enemyPlane で夜の海からも昼の海からも浮く） */
export const ENEMY_PLANE_COLOR: MatColor = [112, 42, 41, 0.42];

/** 海の側: 水際の暗い隙間の幅（単位）と px の下限・濃さ／広い暗がりの幅（距離の目盛りの端の倍）と濃さ／海に落ちる影の濃さ */
export const SEA_CONTACT: readonly [number, number, number] = [0.7, 0.9, 0.76];
export const SEA_SHADE: readonly [number, number] = [0.4, 0.42];
export const SEA_SHADOW = 0.74;
/** 舷を洗う泡の線: 隙間の外の幅（単位）と px の下限・濃さ [艦首, 中央, 艦尾]・色（夜 → 昼。冷たい青みの白） */
export const FOAM_WIDTH: readonly [number, number] = [1.35, 1];
export const FOAM_ALPHA: readonly [number, number, number] = [0.6, 0.2, 0.42];
/** 引いた画面での泡の濃さの倍（遠い艦のまわりに点線を作らない） */
export const FOAM_FAR = 0.45;
export const FOAM_COLOR: readonly [number, number, number] = [0.62, 0.7, 0.78];
export const FOAM_DAY_COLOR: readonly [number, number, number] = [0.86, 0.92, 0.96];
