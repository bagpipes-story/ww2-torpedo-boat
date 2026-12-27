// v0.7.0（アートと音①：コードで描く絵）の演出の定数と数の上限のうち、今も使う物（油の輪・小艇の炎と煙・光。火は config/fire-art-config、水は config/water-art-config・hull-water-config）。
// ゲームの強さの値ではないので data/*.json には置かない（evac-art-config と同じ考え）。演出は見た目だけ（論理の状態を読むだけで書かない＝R30）。何も import しない。
// 数はすべて世界の作成時に確保するプールの大きさ（update の中で new しない＝CLAUDE.md §7）。

/** 航跡を出さない速さ m/s と、船体の絵の α の下限（jp_03 の陰に隠れた隊 0.45・沈没の tween の終わり。見えない船体の航跡を出さない）。航跡の見え方は config/hull-water-config */
export const WAKE_HIDE_BELOW_MPS = 0.5;
export const WAKE_HULL_ALPHA_MIN = 0.5;

/** 昼の海（夜明けの段 lightStep / 16）では、爆発の光を最大この割合だけ下げる（明るい海に足すと白く飛ぶ。IP2＝ユーザーの U6「フラッシュのような白色や輝度は落ち着かせてください」）。火の玉・光・煙の値は config/fire-art-config */
export const EXPLOSION_DAY_ADD_DIM = 0.35;

/**
 * 沈没の油の輪（S4。tex-oil-slick）: 広がる暗い不揃いな油膜＋縁の鈍い光（夜の海でも形が読める）＋中の泡。色はテクスチャに焼く（tint しない）。
 * 輪郭の半径と揺れ（2・3・6 つの山）、油膜の色と α、縁の光の色と α・帯（輪郭の半径に対する割合）、泡の数・置く半径・泡の半径の帯（テクスチャの半径に対して）・α
 */
export const SLICK_R = 0.72;
export const SLICK_LOBES: readonly number[] = [0.14, 0.1, 0.06];
export const SLICK_COLOR = 0x05070b;
export const SLICK_ALPHA = 0.7;
export const SLICK_SHEEN_COLOR = 0x6a7888;
export const SLICK_SHEEN_ALPHA = 0.4;
export const SLICK_SHEEN_BAND: readonly [number, number] = [0.72, 0.98];
export const SLICK_BUBBLES = 7;
export const SLICK_BUBBLE_SPREAD = 0.5;
export const SLICK_BUBBLE_R: readonly [number, number] = [0.05, 0.08];
export const SLICK_BUBBLE_ALPHA = 0.7;

/**
 * 小艇の炎と煙（R10・R26。絵の大きさ・色・濃さは config/fire-art-config の BOAT_*）: 発生源の枠・煙の玉のプール・1 つの火災の物の上限（炎 1 ＋ 玉 ceil(寿命/間隔)）・
 * 持ち主が見えなくなってから玉を消すまでの秒（隠れた艇の位置を指さない）・玉を出す間隔 秒・寿命 秒・出す所の散らばり（船幅の割合）
 */
export const FIRE_SOURCES = 6;
export const FIRE_PUFFS = 90;
export const FIRE_OBJECTS_PER_SOURCE = 17;
export const FIRE_HIDE_AFTER_S = 0.3;
export const FIRE_PUFF_INTERVAL_S = 0.42;
export const FIRE_PUFF_LIFE_S = 6.5;
export const FIRE_PUFF_JITTER_SHARE = 0.25;
/** 炎の体の直径＝船幅 × 割合（小艇で船体の色を覆わない）と上限 m・ちらつき（α の帯・大きさの振れ・周期 秒） */
export const FLAME_BEAM_SHARE = 0.8;
export const FLAME_MAX_DIAMETER_M = 16;
export const FLAME_ALPHA: readonly [number, number] = [0.75, 1];
export const FLAME_SCALE_SWING = 0.15;
export const FLAME_FLICKER_S = 0.37;
/** 味方の輸送船（jp_04。絵は entities/ally-ship の私的な Image）の炎の船幅 m（輸送船の絵の幅 32 単位） */
export const FIRE_ALLY_SHIP_BEAM_M = 32;

/** ADD の物は同じ系統の深さ ＋ADD_DEPTH_STEP にまとめる（R25）。戦闘の演出を重ねる順は config/fx-depth-config */
export const ADD_DEPTH_STEP = 0.01;
/** Phaser.BlendModes.ADD（＝1）。explosion-fx が phaser の値の import を避ける */
export const BLEND_ADD = 1;

/**
 * 探照灯・星弾・煙幕の絵（S3c。R2・R32。鍵・寸法・原点は v0.6.11 のまま＝scale は論理の射程・照明半径・煙の半径から）。どれも画素ごとの式（assets/light-shape）で 1 回描く。
 * 探照灯: 光源から長さの SL_FULL_TO までは α 1、そこから先端へ SL_TIP_ALPHA に下がる。横は半幅の外側 SL_SOFT_SHARE だけ柔らかく、扇の縁で SL_EDGE_ALPHA（縁は論理の角のまま見える）。
 *   光源の近く（長さの SL_HOT_TO まで）は白へ寄せる（色だけ。α は 1 のまま）。
 * 星弾: 芯（半径の SS_CORE_R まで α 1 → 面）・半径の SS_RIM_FROM まで平らな面 SS_PLATEAU・そこから縁へ明るい細い縁（山 SS_RIM_PEAK）・半径で 1 px の縁取りで 0。
 * 煙幕: 半径ごとの α の折れ線（SMOKE_PROFILE。今の 3 重の円の帯の α 0.70・0.58・0.35 に合わせる）× 角度の塊（3 つと 5 つの山。輪ごとの平均は 1＝帯の α は変わらない・半径の SMOKE_LUMP_TO の内だけ＝輪郭は丸のまま）
 */
export const SL_FULL_TO = 0.5;
export const SL_TIP_ALPHA = 0.8;
export const SL_SOFT_SHARE = 0.1;
export const SL_EDGE_ALPHA = 0.6;
export const SL_HOT_TO = 0.12;
export const SS_CORE_R = 0.28;
export const SS_PLATEAU = 0.72;
export const SS_RIM_FROM = 0.92;
export const SS_RIM_PEAK = 1;
/** 星弾の光の色（S4。ui-config の STARSHELL_COLOR 0xfff0b0 は暖かく、夜の海の上で画面がカーキ色になり探照灯が茶色に見えた＝白に近い冷たい色を焼く。照明弾の tint はこの上に掛かる） */
export const SS_LIGHT_COLOR = 0xf2f5ff;
/** 探照灯の光の色（S4。ui-config の SEARCHLIGHT_COLOR 0xfff2c0 は α 0.2 で夜の海に重なると茶色に見えた＝わずかに暖かい白。α・形は v0.6.11 のまま） */
export const SL_LIGHT_COLOR = 0xfff8ea;
export const SMOKE_PROFILE: readonly (readonly [number, number])[] = [[0, 0.78], [0.3, 0.71], [0.45, 0.6], [0.6, 0.56], [0.7, 0.56], [0.75, 0.42], [0.85, 0.37], [0.95, 0.34], [1, 0]];
export const SMOKE_LUMP = 0.22;
export const SMOKE_LUMP_TO = 0.93;

/** 演出の絵の乱れの乱数の種（絵だけ。ゲームの乱数とは別。毎フレーム使う煙の揺れは世界の絵を作る時に new SeededRng(ART_SEED_FX)＝R30） */
export const ART_SEED_FX = 7301;
