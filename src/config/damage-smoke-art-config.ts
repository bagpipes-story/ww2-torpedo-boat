// 中破の煙（v0.9.1 IP2。実機 2 回目のユーザーの要望 2026-12-01「中破演出を入れた方がいいですね。輸送船、撃沈2発必要な駆逐艦、重巡、戦艦ともにHPが半分になった段階で煙を上げる演出でどうでしょう？」）
// の絵の定数（assets/damage-smoke-art・systems/damage-smoke-fx）。ゲームの強さの値ではない（中破の点は core/damage-smoke＝沈む本数の半分・輸送船は砲の炎上）。何も import しない。
/** 煙の玉の絵の鍵と 1 辺の px（初めて使う時に 1 回 canvas に描く） */
export const DMG_SMOKE_TEX_KEY = 'tex-damage-smoke';
export const DMG_SMOKE_TEX_PX = 128;
/** 玉の中の濃い塊（中心からのずれ x・y と半径を 1 辺の割合で、濃さ 0〜1）。決まった並び（乱数なし）＝ふくらんだ煤煙の形 */
export const DMG_SMOKE_BLOBS: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 0.3, 1],
  [-0.14, -0.08, 0.22, 0.85],
  [0.15, -0.05, 0.2, 0.8],
  [0.04, 0.15, 0.21, 0.75],
  [-0.1, 0.12, 0.17, 0.7],
  [0.12, 0.13, 0.15, 0.65],
];
/** 煤煙の色（r・g・b 0〜255。夜の暗い海で見える中ほどの灰＝火災の煙 FIRE_SMOKE_TINT の茶灰より暗く、煙幕の白より暗い。暗い灰黒 44・40・37 は夜の海に溶けて見えなかった＝画面写し） */
export const DMG_SMOKE_RGB: readonly [number, number, number] = [126, 118, 110];
/** 玉のプールの数（全部の艦で使い回す。尽きたら一番古い玉）・1 隻の出す間隔 秒・寿命 秒 */
export const DMG_SMOKE_PUFFS = 48;
export const DMG_SMOKE_INTERVAL_S = 0.32;
export const DMG_SMOKE_LIFE_S = 6;
/** 玉の半径 m（生まれた時・寿命の終わり）と α の上限・出始めの割合（寿命の割合）・見えなくなった持ち主の玉を消す秒 */
export const DMG_SMOKE_R0_M = 9;
export const DMG_SMOKE_R1_M = 40;
export const DMG_SMOKE_ALPHA = 0.6;
export const DMG_SMOKE_FADE_IN = 0.12;
export const DMG_SMOKE_HIDE_S = 0.3;
/** 風下へ流れる向き（度。火災の煙 FIRE_DRIFT_DEG 65 と同じ）と速さ m/s（実秒）・向きと速さの揺れ（±度・±割合）・出す所の揺れ（船幅の割合）・艦首寄りのずれ（船体の長さの割合＝煙突のあたり） */
export const DMG_SMOKE_DRIFT_DEG = 65;
export const DMG_SMOKE_DRIFT_MPS = 14;
export const DMG_SMOKE_DRIFT_JITTER_DEG = 14;
export const DMG_SMOKE_SPEED_JITTER = 0.3;
export const DMG_SMOKE_JITTER_SHARE = 0.6;
export const DMG_SMOKE_FORE_SHARE = 0.08;
/** 重ね順（火災の煙 FIRE_SMOKE_DEPTH 11.5 のすぐ下＝炎と火災の煙が上） */
export const DMG_SMOKE_DEPTH = 11.4;
