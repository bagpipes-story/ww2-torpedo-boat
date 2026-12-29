// 岸と陸の絵（v0.13.17）の見せ方の定数。ゲームの強さの値ではない（論理の岸の線＝海域の縁・座礁・上陸・射界は変えない）。何も import しない（型だけ）。
// 作り方: 場所の表（land-place-config）→ 岸ごとの形（assets/land-plan）→ 切れごとに 地（land-ground）・部品（land-kit の樹冠・椰子・岩）・目印（land-mark）・丘の光を 1 枚に焼く（land-bake。画素の計算だけ）。
// 戦闘中は切れの絵を並べるだけ＝塗りは 1 層。土地の違いは場所の表、地の色は land-palette-config、丘は land-relief-config、畑は land-field-config、部品は land-kit-config。
import type { LandRgb } from './land-palette-config';

/**
 * 絵の 2 段（手前・奥）の、論理の縁から陸の奥への範囲 m [始まり, 終わり]: 岸に寄った艇から見える奥は、ふつうの倍率で約 480 m・見張り（0.5 倍）で約 960 m ＝ふつうの倍率では手前の段だけが見える。
 * 重なる所で手前の段の奥の端がまだらに溶ける。一番奥の段は繰り返して続き、LAND_BEYOND の所で海の色へ溶ける
 */
export const LAND_BANDS: readonly [readonly [number, number], readonly [number, number]] = [[-12, 450], [414, 1090]];
/** 段ごとの 1 m あたりの px と切れ 1 枚の幅 px（1 枚は約 0.17M px＝GPU へ 1 回に送る量を抑える。LAND_NODE の倍数）。one＝陸の長さの合計が LAND_ONE_MAX_M まで・two＝もっと長い任務（海峡の両岸）・lean＝one の任務を、画面の画素の粗い端末（DPR 2 ほど）で焼く時（下の LAND_LEAN_SCALE） */
export type LandScale = 'one' | 'two' | 'lean';
export interface LandRes { readonly px: number; readonly tilePx: number }
export const LAND_RES: Readonly<Record<LandScale, readonly [LandRes, LandRes]>> = {
  one: [{ px: 1.15, tilePx: 320 }, { px: 0.6, tilePx: 400 }],
  two: [{ px: 0.85, tilePx: 425 }, { px: 0.4, tilePx: 600 }],
  lean: [{ px: 0.96, tilePx: 320 }, { px: 0.6, tilePx: 400 }],
};
/**
 * 描画の倍率（config/game-config の RENDER_SCALE）がこれより小さい端末は lean: 画面の 1 m は 0.8 px ほど＝手前の段は 0.96 px/m で足り、浮いた分で半分の大きさの写しを持つ。
 * 見張り（0.5 倍）で画面の 1 m が LAND_HALF_ZOOM px より小さい間は写しの方を貼る＝葉の粒が、動くたびにちらつかない（細かい絵を 3 分の 1 近くに縮めるとちらつく）
 */
export const LAND_LEAN_SCALE = 1.35;
export const LAND_HALF_ZOOM = 0.58;
export const LAND_ONE_MAX_M = 7000;
/** 一番奥の端が、下に続ける同じ絵へ溶ける幅 m（奥は同じ絵を繰り返して LAND_BEYOND の所で海の色へ溶ける） */
export const LAND_DEEP_BLEND_M = 90;
/** 絵が論理の縁から海の側へ出る限り m: ここより沖に濃い画素は無い（tests/land-bake） */
export const LAND_OUT_MAX_M = 8;
/** ゆるい値を求める節の間隔 px（粗い段は細かく） */
export const LAND_NODE = 5;
/** 寄せ波の絵: 論理の縁からの範囲 m [海, 陸]・1 m あたりの px [one, two]・切れ 1 枚の幅 m */
export const LAND_SURF_M: readonly [number, number] = [22, 30];
export const LAND_SURF_PX: Readonly<Record<LandScale, number>> = { one: 0.88, two: 0.65, lean: 0.88 };
export const LAND_SURF_TILE_M = 2000;
/** 波が引いた後の濡れた砂の暗さの色（寄せ波の絵の中。光の色が掛かる） */
export const LAND_WET_RGB: LandRgb = [26, 32, 38];
/** GPU の絵の上限 bytes（tests/land-bake） */
export const LAND_GPU_MAX = 24_000_000;

/** 入り江の揺れの山の間隔 m と重み（長い入り江ほど強い） */
export const LAND_COVES_M: readonly number[] = [780, 340, 128, 48];
export const LAND_COVE_W: readonly number[] = [1, 0.7, 0.36, 0.16];
/** 距離の格子・丘の格子・岸に沿った値の列 m */
export const LAND_GRID_M = 4;
export const LAND_HILL_GRID_M = 8;
/** 川: くねりの振れ m・奥で木に隠れて細くなる距離 m [始まり, 終わり] と幅 m */
export const LAND_RIVER_SWING_M = 80;
export const LAND_RIVER_HIDE: readonly [number, number, number] = [130, 430, 7];

/** 川の水面: 空と月を映す筋の色と濃さ・木の下の川べりの暗さ */
export const LAND_RIVER_LOOK: { readonly shine: LandRgb; readonly shineK: number; readonly bankK: number } = { shine: [168, 186, 200], shineK: 0.42, bankK: 0.42 };

/** 避ける物（assets/land-avoid）: 砲台のまわりの半径 m（絵の種類ごと。地面の絵 battery-ground が収まる広さ）・揚陸の帯から左右の m・字のまわりの m */
export const LAND_GUN_CLEAR_M: Readonly<Record<'field' | 'heavy', number>> = { field: 62, heavy: 160 };
export const LAND_LANDING_PAD_M = 60;
/** 波打ち際の揺れの上限 m: 砲台の前・揚陸の帯・斜路・崖の陰 */
export const LAND_CALM_WANDER_M = { gun: 10, landing: 5, slip: 3, cover: 4 } as const;

/** 光（data の moon）ごとに絵へ掛ける色。夜明けの段で昼の色へ寄せる（浅瀬の絵 config/shoal-art-config と同じ考え） */
export const LAND_TINT: Readonly<Record<'dark' | 'half' | 'full' | 'day', number>> = { dark: 0x6c7e90, half: 0x76889a, full: 0x7e91a4, day: 0xd4d8d6 };
/** 夜の任務の、夜明けの終わりの色（朝の低い光。昼の任務の day より暗く涼しい）と、夜明けの段への寄せ方の乗数（空と海より先に明るくならない） */
export const LAND_DAWN_TINT = 0xb4bdc0;
export const LAND_DAWN_POW = 1.45;
/** 寄せ波の色と濃さ（光ごと）・引いた時の濃さの割合・寄せて引く秒・動く幅 m */
export const LAND_SURF_TINT: Readonly<Record<'dark' | 'half' | 'full' | 'day', number>> = { dark: 0x9fb4cc, half: 0xaabfd6, full: 0xb4c8de, day: 0xf2f7fa };
export const LAND_SURF_ALPHA: Readonly<Record<'dark' | 'half' | 'full' | 'day', number>> = { dark: 0.74, half: 0.77, full: 0.8, day: 0.92 };
export const LAND_SURF_EBB = 0.5;
export const LAND_SURF_PERIOD_S = 6.4;
export const LAND_SURF_RUN_M = 2.6;
/** 岸に沿って波の時がずれる [山の間隔 m（岸の 1 周で割り切れる所へ寄せる）, 振れ ラジアン]: 長い浜が一度に白くならない。濃さだけ＝動く幅は岸で 1 つ（切れの境で段にならない） */
export const LAND_SURF_SWEEP: readonly [number, number] = [3000, 0.9];

/** 陸で隠れて海を塗らない所（systems/sea-plane）: 岸の線からこの奥行き m [始まり, 終わり]・水道の端から m。川もここまでに底の見えない水になる（assets/land-ground） */
export const LAND_SOLID_M: readonly [number, number] = [124, 1000];
export const LAND_SOLID_GAP_M = 480;

/** 深さ: 海の面と夜明けの光の上・帰投の輪と名の字（1）の下。焼けるまでの塗り → 奥 → 手前 → 寄せ波 */
export const LAND_FILL_DEPTH = 0.89;
export const LAND_BAND_DEPTH: readonly [number, number] = [0.91, 0.9];
export const LAND_SURF_DEPTH = 0.94;
/** 任務の開始に続けて使う上限 ms（見えている切れがそろえば止める）。1 コマに使う時間は config/mission-art-config */
export const LAND_START_MS = 120;
/** 切れが焼けて浮かぶ秒（その下の塗りも、隣がそろってから同じ秒で消える）・隣が焼けるまで端を塗りへ溶かす幅 m */
export const LAND_FADE_S = 0.4;
export const LAND_SIDE_M = 90;
/** 焼けるまでの塗り: 波打ち際から濃くなる距離 m [始まり, 終わり]・絵の大きさ px（横は岸の 1 周・縦は手前の段の奥行き） */
export const LAND_FILL_EDGE_M: readonly [number, number] = [2, 34];
export const LAND_FILL_TEX: readonly [number, number] = [256, 48];
/** 自艇のまわりの、先に焼く広さの半分 m（ふつうの倍率で見える範囲） */
export const LAND_VIEW_M: readonly [number, number] = [1040, 480];
/** 絵だけの乱数の種 */
export const ART_SEED_LAND = 7461;
/** 白い泡の色（川と水道の岸の、動かない小さな波） */
export const LAND_FOAM: LandRgb = [226, 236, 240];
