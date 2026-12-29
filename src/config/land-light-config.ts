// 灯りと火に照らされた陸の見せ方の定数（v0.13.17。systems/land-light）。灯りの形と広さは海と同じ規則（config/water-art-config）。何も import しない。
// 明るさは控えめに・色は涼しく: ユーザーの言葉（2026-12-25）「照明弾の星がストロボ的な白色すぎて少し眩しく感じます」。木の影の側は暗いまま、葉の頂と砂だけが浮き上がる。

/** 光の色: 溜まり（星弾・照明弾）と探照灯。火は火の色を半分この色へ寄せる */
export const LAND_LIT_TINT = 0xbfd0e6;
/** 強さ: 溜まり・探照灯・火。昼の光の中で残る割合 */
export const LAND_LIT_POOL = 0.62;
export const LAND_LIT_BEAM = 0.58;
export const LAND_LIT_FIRE = 0.85;
export const LAND_LIT_DAY = 0.12;
/** 岸の線からの奥行き m [始まり, 終わり] で消える: 高い所の光・低い所の探照灯と火（手前の木が遮る） */
export const LAND_LIT_HIGH_M: readonly [number, number] = [190, 430];
export const LAND_LIT_LOW_M: readonly [number, number] = [36, 250];
/** 1 段の奥行き m（灯りの形の外を塗らないように、段ごとに横の幅を切る） */
export const LAND_LIT_ROW_M = 48;
/** 画素の式: 影の側にも当たる割合・明るい葉ほど受ける割合・全体の倍 */
export const LAND_LIT_LOOK: readonly [number, number, number] = [0.3, 1.9, 1.5];
/** 火が陸を照らす広さ（海の上の光の半径の倍） */
export const LAND_LIT_FIRE_REACH = 1.15;
