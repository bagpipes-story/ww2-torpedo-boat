// 37mm・40mm で輸送船を沈める（v0.9.1 IP1。ui/gunfire-lines・systems/transport-gunfire）の 2 行目の見せ方の定数。ゲームの強さの値ではない（溜まり・確率・距離の倍率は
// data/enemies.json の ijn_transport の gun_sinking）。何も import しない。
/** 2 行目に出す ms（ほかの出来事と同じ 4 秒＝出ていた ms の和。上の行に隠れている間は待つ。出ている間に次の出来事が来れば文を替えて数え直す） */
export const GUNFIRE_EVENT_SHOW_MS = 4000;
/** 文（core/transport-gunfire の TG_FIRE・TG_BLAST・TG_BURNT） */
export const GUNFIRE_FIRE_JA = '輸送船が炎上！ 撃ち続けよ';
export const GUNFIRE_BLAST_JA = '輸送船の燃料が誘爆！ 撃沈';
export const GUNFIRE_BURNT_JA = '輸送船が炎上して沈む！ 撃沈';
