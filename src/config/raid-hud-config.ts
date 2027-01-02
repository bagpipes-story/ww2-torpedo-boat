// 殴り込みモード（v0.10.1 S1a。CLAUDE.md §2「殴り込みモード」）の戦闘の HUD の見せ方の定数（置き場所・文字・秒・色）。ゲームの強さの値ではない（data/raid.json には置かない）。何も import しない。
// 上中央の行・命令の札・計器は任務と同じ物（ui/battle-hud。置き場所は config/hud-sea-config・hud-card-config・hud-pad-config）。ここは殴り込みだけの秒と色。

/** Registry に置く殴り込みの戦闘（systems/raid-battle の RaidBattle）とカメラの見え方（scenes/raid-scene の RaidCamView）の鍵: Raid が置き、RaidHud が読む。Raid の SHUTDOWN で消す */
export const REGISTRY_KEY_RAID = 'raidBattle';
export const REGISTRY_KEY_RAID_CAM = 'raidCam';
export const RAID_LAUNCH_EVENT_GAP_S = 4;
/** v0.13.9: 同じ駆逐艦の「魚雷を聞きつけて転舵」の知らせはこの秒の内に重ねない（扇の 4 本を続けてかわす） */
export const RAID_SONAR_EVENT_GAP_S = 10;
/**
 * v0.13.9: 「軽巡が星弾で敵艦を照らした」の知らせは、撃ち合いの始まり（data の enemy.open_fire_s）からこの秒の後に開いた最初の星弾で出す。どの夜も最初の星弾は撃ち合いの始まりの 1 フレームに開き、
 * 同じフレームの「敵の駆逐艦が味方の艦へ雷撃」に替わって一度も見えなかった（ヘッドレスの 8 夜で 0.0 秒）＝次の星弾（約 25 秒後）で知らせる
 */
export const RAID_STAR_EVENT_AFTER_S = 2;
/** v0.14.0: 乗っている隊のロケット弾が護衛を黙らせた知らせは、この秒の内に重ねない（1 回の斉射で 2〜3 隻が黙る。次の斉射では言い直す） */
export const RAID_HUSH_EVENT_GAP_S = 6;
/** 出来事の記録の輪の長さ（HUD が読むのは最新だけ。ヘッドレスの道具が少し前まで読む） */
export const RAID_EVENT_RING = 32;
/** 夜の終わりの板を出すまで（旗艦の沈む絵・最後の爆発を見せる ms）と、板の大きさ・題と行の文字 px・行の間 */
export const RAID_END_PANEL_DELAY_MS = 2500;
/** 一時停止の画面の左下と題の下の一言（殴り込みだけ。任務は「任務をやめる」と任務の一言） */
export const RAID_PAUSE_QUIT_JA = '出撃をやめる';
export const RAID_PAUSE_QUIT_SUB_JA = '1 秒長押しで編成へ'; // v0.10.1 S1b: 行き先を Title から編成の画面へ
export const RAID_PAUSE_NOTE_JA = '夜明けの時計・敵・味方も止まっています';
/** 夜の終わりの板（v0.10.1 S1b から結果の画面）のボタン: 編成へ・もう一度・次の面へ（S1a の「タイトルへ」は編成の画面の「← タイトルへ」へ移した） */
export const RAID_TO_MENU_JA = '編成へ';
export const RAID_RETRY_JA = 'もう一度';
export const RAID_NEXT_JA = '次の面へ';

