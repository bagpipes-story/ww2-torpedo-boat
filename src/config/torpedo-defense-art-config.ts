// 魚雷への射撃（v0.10.0 S0b Part B。史実モードだけ。systems/torpedo-defense-fx）の絵の見せ方の定数。ゲームの強さの値ではない（撃つ距離・準備の秒・壊す割合・口の数は data/hit_rate_model.json の
// historical_mode.torpedo_defense、曳光弾の速さと撃つ間隔は艦の軽い砲の記録＝enemies.json の shell_speed_mps・rof_per_min を読む）。何も import しない。
/** 曳光弾の絵の枠（全艦で分け合う。尽きたら古い順に上書き。普段の砲の曳光弾と同じ絵 tex-tracer-glow） */
export const TDEF_TRACER_POOL = 32;
/** 曳光弾の絵の長さの倍（幅は普段の砲の曳光弾のまま。軽い砲の連射の筋を普段の砲弾より長く見せる。ヘッドレスの画面写しで決めた） */
export const TDEF_TRACER_LENGTH_SCALE = 0.85;
/** 狙う点の散らばり（魚雷の位置〔曳光弾が着くまでに進む分を足す〕からの半径 m。水柱が魚雷の周りに立つ） */
export const TDEF_AIM_SPREAD_M = 22;
/** 曳光弾の何発に 1 発で着いた所に小さな水柱（世界の水柱のプール SplashPool を借りる。数を絞る＝普段の砲弾の水柱を早く消さない） */
export const TDEF_SPLASH_EVERY = 2;
/** 曳光弾の飛ぶ秒の下限（実秒。ごく近い魚雷でも 1〜2 フレームは見える） */
export const TDEF_TRACER_MIN_S = 0.06;
/** 水中爆発の大きさの倍（systems/explosion-fx の魚雷の命中の見た目＝大きな水柱。1 は命中と同じ大きさ） */
export const TDEF_BLAST_SIZE = 1;
