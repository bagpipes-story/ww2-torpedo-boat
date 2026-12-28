// 艦の傷みの 3 段階（小破・中破・大破）の絵の定数（v0.13.1 IP6。ユーザーの要望 2026-12-22「艦の耐久の幅が出てきたため、ダメージのグラフィック表現を現在の一種類から小破、中破、大破の3段階で
// ダメージを表現してください」）。段の規則は core/ship-damage・画素の式は assets/ship-damage-shape・持ち主は systems/ship-damage-fx。ゲームの強さの値ではない（世界は読むだけ）。重ね順は config/fx-depth-config。何も import しない。
// 見分け: 小破＝薄い煙と焦げ（炎なし）／中破＝炎と濃い煙／大破＝船体のあちこちの大きな炎・炎に照らされた黒煙・海への照り返し・炎の周りの焼け跡（甲板は塗りつぶさない）。どれも艦の大きさに合わせて伸びる。
// 前の版: 命中した艦はみな同じ小さい炎（上限 16 m・枠 6 つ＝艦の多い殴り込みでは足りず味方の艦に出なかった）と、敵の艦だけ半分から灰色の煙（v0.9.1 IP2）。

/**
 * 段の境（沈むまでに失った割合 0〜1。魚雷の本数と船体の、進んでいる方）。中破の 1/2 は v0.9.1 IP2 のユーザーの要望「HPが半分になった段階で煙を上げる」のまま。小破と大破は設計の既定。
 * 中破と大破の境は data/raid.json の damage.medium_from・heavy_from と同じ値（v0.13.1 IP7-2: 殴り込みの世界の速さと砲の効きの境。違えば Boot の検査 V-G11 が止める＝config/raid-damage-data）
 */
export const SHIP_DAMAGE_LIGHT_FROM = 0.25;
export const SHIP_DAMAGE_MEDIUM_FROM = 0.5;
export const SHIP_DAMAGE_HEAVY_FROM = 0.75;

/** 艦の大きさの倍（炎・煙・照り返しに掛ける）: (絵の船幅 ÷ 基準) の POW 乗を MIN〜MAX に収める。基準は駆逐艦の絵の船幅 m（陽炎型 10.8 m × 2 倍の絵） */
export const SHIP_DAMAGE_REF_BEAM_M = 21.6;
export const SHIP_DAMAGE_SIZE_POW = 0.7;
export const SHIP_DAMAGE_SIZE_MIN = 0.75;
export const SHIP_DAMAGE_SIZE_MAX = 2.5;

/**
 * 傷の場所（船体の中心から艦首へ＝長さの割合・右舷へ＝船幅の割合）: 焼け跡の穴・炎・煙の出る所が同じ点。0 番は中央やや後ろ（煙突のあたり）・1 番は後ろの砲塔のあたり・2 番は艦橋の前・
 * 3 番は艦橋の後ろ（間も大きさも不揃い＝等間隔の炎は信号機に見えた）。小破と中破は 0 番から・大破は 4 つとも
 */
export const SHIP_DAMAGE_SPOTS: readonly (readonly [number, number])[] = [[-0.06, 0.08], [-0.27, -0.08], [0.21, -0.1], [0.08, 0.14]];

/** 段ごとの値の並びはどれも [傷みなし, 小破, 中破, 大破] */
type PerStage = readonly [number, number, number, number];

/** 炎の数（SHIP_DAMAGE_SPOTS の初めから）と、体の直径 m（基準の艦で。× 大きさの倍 × 炎の番号ごとの倍）・傷が進んでから炎が伸び切るまでの秒 */
export const SHIP_FLAMES: PerStage = [0, 0, 1, 4];
export const SHIP_FLAME_M: PerStage = [0, 0, 15, 21];
export const SHIP_FLAME_SPOT_SCALE: readonly number[] = [1.5, 0.5, 0.9, 0.4];
/** 炎は風下へ伸びる（風の向きへの長さの倍・中心を風下へずらす量＝直径の割合） */
export const SHIP_FLAME_STRETCH = 1.12;
export const SHIP_FLAME_LEAN = 0;
/** 炎に掛ける色（芯の白を落ち着かせる＝大きい艦の大きい炎でまぶしくしない） */
export const SHIP_FLAME_TINT = 0xffe6c8;
export const SHIP_FLAME_GROW_S = 0.7;
/** 火の粉の間隔 秒（0 は出さない。共有のプール systems/spark-fx） */
export const SHIP_EMBER_INTERVAL_S: PerStage = [0, 0, 0.7, 0.3];

/** 海への照り返し（火の光の持ち主 systems/light-fx の枠へ渡す楕円）: 濃さ・幅（船幅の倍）・長さ（船体の長さの倍）。色・ゆらぎ・重なりの上限は config/fire-art-config の LIGHT_* */
export const SHIP_GLOW_ALPHA: PerStage = [0, 0, 0.45, 0.75];
export const SHIP_GLOW_BEAMS: PerStage = [0, 0, 6, 8.5];
export const SHIP_GLOW_LENGTHS: PerStage = [0, 0, 0.7, 1.35];
/** v0.13.16: 船体に掛かる火の光（足すだけ）の濃さ（照り返しの割合）と大きさ（船幅・長さの倍） */
export const SHIP_HULL_LIGHT_SHARE = 0.62;
export const SHIP_HULL_LIGHT_BEAMS = 1.9;
export const SHIP_HULL_LIGHT_LENGTH: PerStage = [0, 0, 0.42, 0.9];
/** v0.13.16: 大破の艦で時々起きる小さな誘爆の間隔 秒の帯と、火の玉の半径 m（基準の艦で） */
export const SHIP_COOKOFF_S: readonly [number, number] = [2.2, 5.5];
export const SHIP_COOKOFF_R_M = 15;

/**
 * 煙: 玉を出す間隔 秒・寿命 秒・半径 m（生まれた時・寿命の終わり。基準の艦で × 大きさの倍）・α の上限。1 隻の見えている玉は 寿命 ÷ 間隔（9・20・40）。
 * 煙幕（青灰 0x9aa4b0・半径 60 m）と見分ける: 色は茶〜灰黒で、根元は炎に照らされて橙（中破・大破）
 */
// v0.13.16: 煙を長く残す（寿命 4.5・6・8 → 7・11・16 秒＝風下へ数百 m の帯。どの艦がどれだけ傷んだかが遠くからも読める）
export const SHIP_SMOKE_INTERVAL_S: PerStage = [0, 0.5, 0.4, 0.36];
export const SHIP_SMOKE_LIFE_S: PerStage = [0, 7, 11, 16];
export const SHIP_SMOKE_R0_M: PerStage = [0, 5, 9, 14];
export const SHIP_SMOKE_R1_M: PerStage = [0, 22, 48, 84];
export const SHIP_SMOKE_ALPHA: PerStage = [0, 0.46, 0.74, 0.92];
/** 段ごとの、始めのコマの割合（小破の細い煙は、縁のほどけたやわらかいコマから）・走る艦の後ろで玉を伸ばす倍の上限・直前の玉とつなぐ秒 */
export const SHIP_SMOKE_FROM: PerStage = [0, 0.35, 0, 0];
export const SHIP_SMOKE_STRETCH: PerStage = [1, 4.2, 2.2, 1];
export const SHIP_SMOKE_JOIN_S = 1.2;
/** 甲板が煙に隠れないように（v0.13.16）: 船体の上にいる玉の濃さの倍・船体の縁から離れて濃くなり切る距離（船幅の倍）・船体の上にいる間に風下の舷へ押す速さ m/秒（風が艦の軸に沿うほど強く）・生まれた時の半径の上限（船幅の倍） */
export const SHIP_SMOKE_OVER_DECK = 0.42;
export const SHIP_SMOKE_CLEAR_BEAMS = 0.7;
export const SHIP_SMOKE_PUSH_MPS = 17;
export const SHIP_SMOKE_R0_BEAMS = 0.56;
/**
 * 煙の色（玉の年の割合 SHIP_SMOKE_TINT_STEP ごとに次の色へ。最後の色のまま消える）。小破は明るい灰の細い煙・中破は橙から茶の灰・大破は炎に照らされた橙と赤黒から黒煙（ユーザーの言葉「赤黒い煙の演出はいい感じです」）。
 * 絵の玉は上からの光で頂が明るく下が暗い＝色は暗くしすぎない（海と同じ暗さにすると、戦艦の黒煙が夜の海に消えた）。終わりの色はわずかに青み＝夜の海の上で茶けて見えない
 */
export const SHIP_SMOKE_TINTS: readonly (readonly number[])[] = [
  [],
  [0xb8babf, 0x9ca1ab],
  [0xe08a4c, 0xb47050, 0x927058, 0x84715f, 0x7a6e66, 0x716b6c, 0x6a6a74],
  [0xf87a3c, 0xd85e38, 0xa84836, 0x803e38, 0x643a3a, 0x543e42, 0x4e444c, 0x4e4c58, 0x545768],
];
/** 大破の煙の 3 つに 1 つは、下の炎に照らされた玉（絵を上下に返す＝下の縁が明るい）: 赤く光ってから黒煙に紛れる */
export const SHIP_SMOKE_UNDERLIT_EVERY = 3;
export const SHIP_SMOKE_UNDERLIT_TINTS: readonly number[] = [0xff8c48, 0xfa6c38, 0xe85430, 0xc8462e, 0x9a3a2e, 0x723434, 0x56363a, 0x4a3e46, 0x4c4a58];
export const SHIP_SMOKE_TINT_STEP = 0.05;
/** 煙の出始めの割合（寿命の割合）・見えなくなった持ち主の玉を消す秒（隠れた敵の位置を指さない＝fire-fx の R26 と同じ） */
export const SHIP_SMOKE_HIDE_S = 0.3;
/** 風下へ流れる向きと速さは夜の風 1 つ（config/fire-art-config の WIND_DEG・WIND_MPS）。向きと速さの揺れ（±度・±割合）・出る所の揺れ（船幅の割合）・玉の回る速さ（ラジアン/秒の上限） */
export const SHIP_SMOKE_DRIFT_JITTER_DEG = 8;
export const SHIP_SMOKE_SPEED_JITTER = 0.18;
export const SHIP_SMOKE_JITTER_SHARE = 0.16;
export const SHIP_SMOKE_SPIN = 0.06;
/** 大きい艦の煙は炎ほど大きくしない（艦の大きさの倍のこの乗。大和の甲板が煙で隠れきらない） */
export const SHIP_SMOKE_SIZE_POW = 0.7;
/** 玉のプールの数（作る時に 艦の数 × 1 隻ぶん、上限まで）。見えている玉がプールを超える時は出す間隔をみな同じ割合で延ばす（古い玉を途中で消さない） */
export const SHIP_SMOKE_PUFFS_PER_SHIP = 48;
export const SHIP_SMOKE_PUFFS_MAX = 240;

/** 焼け跡の濃さ（船体の絵の上に重ねる 1 枚。frame は段の番号 − 1） */
export const SHIP_BURN_ALPHA: PerStage = [0, 0.85, 0.95, 1];
/** 船体の絵に掛ける色（煤けて少し暗くなる。敵の赤・味方の青と艤装が大破でも読める濃さ＝大破は 0xb8ada6 から明るくした。傷みなしは 0xffffff＝今のまま） */
export const SHIP_HULL_TINT: PerStage = [0xffffff, 0xf4f1ee, 0xe4dcd8, 0xd6ccc6];

/** 絵の鍵と大きさ px（どれも初めて使う時に 1 回 canvas に描く。描画倍率に依らない固定の画素＝表示の倍は 世界の大きさ ÷ px） */
export const SHIP_BURN_TEX_KEY = 'tex-ship-burn';
export const SHIP_BURN_TEX_W = 96;
export const SHIP_BURN_TEX_H = 768;
export const SHIP_BURN_FRAMES = 3;
export const SHIP_GLOW_TEX_KEY = 'tex-ship-fire-glow';
export const SHIP_GLOW_TEX_PX = 64;

/**
 * 焼け跡の置き方（段ごと）: 焦げの塊 [艦首からの位置（長さの割合）, 右舷へ（船幅の割合）, 半径（船幅の割合）, 濃さ]・破れた穴 [位置, 右舷へ, 半径]（縁が赤く燃え残る）・
 * 甲板全体の煤の濃さ・燃え残りの粒の多さ（0〜1）。穴は SHIP_DAMAGE_SPOTS の点（位置＝0.5 − 艦首への割合）。
 * 大破の焦げは抑えめ（ユーザーの言葉 2026-12-22「大破が黒焦げすぎるので焦げは抑えめでいいと思います」）: 甲板を塗りつぶさず、4 つの炎の周りの塊だけ＝砲塔と艦橋が見える。
 *   前は半径 0.74 までの塊 7 つと甲板全体の煤 0.4（濃い煤が絵の 2 割）。今は中破の中央の塊をそのまま残し、ほかの 3 つの炎の周りに小さめの塊を足す（濃い煤は絵の 1 割弱・中破より多い）
 */
export interface ShipBurnPlan {
  readonly soot: readonly (readonly [number, number, number, number])[];
  readonly holes: readonly (readonly [number, number, number])[];
  readonly wash: number;
  readonly embers: number;
}
export const SHIP_BURN_PLANS: readonly ShipBurnPlan[] = [
  { soot: [[0.56, 0.08, 0.36, 0.9], [0.615, -0.14, 0.18, 0.7]], holes: [], wash: 0, embers: 0 },
  { soot: [[0.56, 0.08, 0.54, 1], [0.34, -0.1, 0.32, 0.85], [0.66, -0.06, 0.34, 0.8], [0.47, 0.12, 0.26, 0.7]], holes: [[0.56, 0.08, 0.17]], wash: 0.1, embers: 0.25 },
  {
    soot: [[0.56, 0.08, 0.54, 1], [0.77, -0.08, 0.38, 0.85], [0.29, -0.1, 0.42, 0.88], [0.42, 0.14, 0.3, 0.8], [0.66, -0.06, 0.34, 0.8], [0.17, 0.02, 0.2, 0.5]],
    holes: [[0.56, 0.08, 0.22], [0.77, -0.08, 0.17], [0.29, -0.1, 0.19], [0.42, 0.14, 0.12]], wash: 0.14, embers: 0.6,
  },
];
/** 焼け跡の色（r・g・b）: 煤・穴の中・燃え残りの縁と粒 */
export const SHIP_BURN_SOOT_RGB: readonly [number, number, number] = [15, 12, 11];
export const SHIP_BURN_HOLE_RGB: readonly [number, number, number] = [4, 2, 2];
export const SHIP_BURN_EMBER_RGB: readonly [number, number, number] = [255, 118, 38];

