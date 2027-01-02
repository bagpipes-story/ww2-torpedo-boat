// 殴り込みの魚雷艇のロケット弾（v0.14.0。core/raid-rockets・systems/raid-rocket-view）の見せ方の定数。見た目だけ＝ゲームの強さの値ではない（data/raid.json の player.rockets には置かない）。何も import しない。
// 決め: 推進の火は暖かい橙の小さな点（白い閃光は出さない）・煙は細い灰で 2 秒ほどで海に溶ける・撃つ艇の明かりは 1 発ごとに点滅させず、重なって続く弱い火の色に見せる。

/** 撃つ所: 艇の絵の真ん中から艇首の方へ（絵の長さの割合）と、左右へ（絵の幅の割合。1 発ごとに左右の発射機を替える） */
export const ROCKET_RAIL_FWD = 0.2;
export const ROCKET_RAIL_SIDE = 0.34;

/** 煙の筋: 節の数・消えるまでの実秒・幅 m（出たて → 消える前）・細くても見える画面の px・一番濃い所 */
export const ROCKET_TRAIL_ROWS = 7;
export const ROCKET_TRAIL_S = 2.2;
export const ROCKET_TRAIL_W_M: readonly [number, number] = [4, 20];
export const ROCKET_TRAIL_MIN_PX = 2.4;
export const ROCKET_TRAIL_ALPHA = 0.7;
/** 煙の色: 推進の火に照らされた出たて → 夜の灰。火に照らされているのは出てからこの実秒の間 */
export const ROCKET_TRAIL_HOT = 0xffb273;
export const ROCKET_TRAIL_TINT = 0xaaa8a2;
export const ROCKET_TRAIL_HOT_S = 0.16;
/** 煙の絵の縦の繰り返し（1 m あたり） */
export const ROCKET_TRAIL_V_PER_M = 1 / 170;

/** 推進の火: にじみと芯の直径 m・引いた画面での一番小さい px・色・濃さ */
export const ROCKET_HALO_M = 28;
export const ROCKET_HALO_PX = 18;
export const ROCKET_HALO_TINT = 0xff8a36;
export const ROCKET_HALO_ALPHA = 0.5;
export const ROCKET_CORE_M = 6;
export const ROCKET_CORE_PX = 6;
export const ROCKET_CORE_TINT = 0xffd08a;
export const ROCKET_CORE_ALPHA = 0.9;

/** 撃つ艇の明かり: 1 発ごとの弱い光が薄れる実秒（発の間 0.12 秒より十分長い＝続いた明かりに見える）・直径 m・濃さ */
export const ROCKET_LIT_S = 0.42;
export const ROCKET_LIT_M = 46;
export const ROCKET_LIT_ALPHA = 0.14;

/** 外れの飛沫: 柱の高さ m（砲弾の外れの約 1/3）と、同時に見える枠 */
export const ROCKET_SPLASH_TALL_M = 20;
export const ROCKET_SPLASH_POOL = 40;
/** 船体への命中の火の玉の大きさ（口径 mm。5 インチ） */
export const ROCKET_HIT_MM = 127;

/** 灯と砲の止まった艦に掛かる煙（爆煙。淡い灰褐色＝傷みの赤黒い煙や白い煙幕と見分ける）: 1 隻の玉の数・玉 1 つの実秒・大きさ（船体の長さの割合。出たて → 消える前）・散らばり（長さの向き・幅の向き。船体の長さの割合）・風に流れる割合・色・濃さ・掛かる秒と晴れる秒 */
export const ROCKET_HUSH_PUFFS = 12;
export const ROCKET_HUSH_LIFE_S = 2.6;
export const ROCKET_HUSH_R: readonly [number, number] = [0.09, 0.26];
export const ROCKET_HUSH_SPREAD: readonly [number, number] = [0.8, 0.07];
export const ROCKET_HUSH_DRIFT = 0.8;
export const ROCKET_HUSH_TINT = 0xd9d2c4;
export const ROCKET_HUSH_ALPHA = 0.7;
export const ROCKET_HUSH_IN_S = 0.35;
export const ROCKET_HUSH_OUT_S = 1.2;

/** 音（起動時に合成した音の使い回し。v0.7.1 の sfx-* に新しい音は足さない）: 斉射は煙幕の噴き出す音を高く（隊ごとに 1 回・続けては鳴らさない）・当たりは小さい爆発を高く・外れは小さな水音 */
export const ROCKET_SFX = { launchGain: 0.9, launchRate: 1.55, launchGapS: 0.4, hitGain: 0.55, hitRate: 1.45, missGain: 0.5 } as const;
