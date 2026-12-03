// 魚雷への射撃（v0.10.0 S0b Part B。史実モードだけ。ui/torpedo-defense-lines・systems/torpedo-defense）の 2 行目と Result の見せ方の定数。ゲームの強さの値ではない（撃つ距離・準備の秒・
// 壊す割合・口の数は data/hit_rate_model.json の historical_mode.torpedo_defense）。文は設計の既定（ユーザーが変えられる）。何も import しない。
/** 2 行目に出す ms（ほかの出来事と同じ 4 秒＝出ていた ms の和。上の行に隠れている間は待つ。出ている間に次の魚雷が壊されれば数え直す） */
export const TORPEDO_DEFENSE_EVENT_SHOW_MS = 4000;
/** 2 行目の文 */
export const TORPEDO_DEFENSE_LINE_JA = '魚雷が敵の銃撃で爆発';
/** Result の 1 行の頭（後ろに「 N 本」。壊された魚雷が 1 本以上の夜だけ） */
export const TORPEDO_DEFENSE_RESULT_JA = '敵の銃撃で爆発した魚雷';
