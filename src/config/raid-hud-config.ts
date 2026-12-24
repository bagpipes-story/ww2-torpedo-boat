// 殴り込みモード（v0.10.1 S1a。CLAUDE.md §2「殴り込みモード」）の戦闘の HUD の見せ方の定数（置き場所・文字・秒・色）。ゲームの強さの値ではない（data/raid.json には置かない）。何も import しない。
// 上中央の行は任務と同じ段（1 行目 y 24 はビルド番号＝ui/debug-hud・2 行目 50・3 行目 80・4 行目 110）。字は任務の 2 行目と同じ 22 px。

/** Registry に置く殴り込みの戦闘（systems/raid-battle の RaidBattle）とカメラの見え方（scenes/raid-scene の RaidCamView）の鍵: Raid が置き、RaidHud が読む。Raid の SHUTDOWN で消す */
export const REGISTRY_KEY_RAID = 'raidBattle';
export const REGISTRY_KEY_RAID_CAM = 'raidCam';
/** 上中央の 2〜4 行目の上端 y（論理 px）と文字 px: 面・方針・夜明け／出来事（2 行目の知らせ）／乗っている隊 */
export const RAID_TOP_Y = 50;
export const RAID_EVENT_Y = 80;
export const RAID_SQUAD_Y = 110;
export const RAID_LINE_PX = 22;
/** 出来事の行を出す ms（任務の 2 行目の知らせと同じくらい）。同じ隊の「雷撃」の知らせは RAID_LAUNCH_EVENT_GAP_S の内に重ねない（扇の 4 本・隊の 3 隻で 12 回呼ばれる） */
export const RAID_EVENT_SHOW_MS = 4000;
export const RAID_LAUNCH_EVENT_GAP_S = 4;
/** v0.13.9: 同じ駆逐艦の「魚雷を聞きつけて転舵」の知らせはこの秒の内に重ねない（扇の 4 本を続けてかわす） */
export const RAID_SONAR_EVENT_GAP_S = 10;
/**
 * v0.13.9: 「軽巡が星弾で敵艦を照らした」の知らせは、撃ち合いの始まり（data の enemy.open_fire_s）からこの秒の後に開いた最初の星弾で出す。どの夜も最初の星弾は撃ち合いの始まりの 1 フレームに開き、
 * 同じフレームの「敵の駆逐艦が味方の艦へ雷撃」に替わって一度も見えなかった（ヘッドレスの 8 夜で 0.0 秒）＝次の星弾（約 25 秒後）で知らせる
 */
export const RAID_STAR_EVENT_AFTER_S = 2;
/** 出来事の記録の輪の長さ（HUD が読むのは最新だけ。ヘッドレスの道具が少し前まで読む） */
export const RAID_EVENT_RING = 32;
/**
 * 画面の端の印どうしを縁に沿って離す px の下限（「第4隊 9900 m」の 18 px の字の幅 約 130 ＋ 隙間）と、出ている一番広いラベルの幅に足す隙間（v0.10.3 IP2。ui/edge-pack の並べ直しの間＝
 * max(下限, 幅 ＋ 隙間)）・旗艦の印の動きにくさ（並べ直しの重み。隊の印は 1＝旗艦はほぼ動かさない）
 */
export const RAID_MARKER_SEP_PX = 140;
export const RAID_MARKER_LABEL_GAP_PX = 14;
export const RAID_MARKER_PIN_WEIGHT = 1e6;
/**
 * 角の両脇の使わない長さ px（v0.10.3 IP2。ui/edge-pack）: 左右の縁の印のラベルは矢印の上（約 20 px 上に高さ約 25 px）に出て横に広がる（左の縁では画面の枠の内へ寄せられて右へ約 25 px 出る）。
 * 角を回った上下の縁の矢印（半分 約 13 px）やラベルに掛からない間＋余白（ヘッドレスの raid-smoke の markers で 8 隊の夜に重なる組 0）
 */
export const RAID_MARKER_CORNER_PX = 72;
/** 右下の速さの行（乗っている隊の隊長艇）の文字 px と、いちばん長い行（「39 kt ・ 針路 359°」）の幅（その px の字の何個ぶん。端の印が避ける右下の角の左端＝ui/raid-markers） */
export const RAID_SPEED_PX = 30;
export const RAID_SPEED_LINE_EM = 10.5;
/** 夜の終わりの板を出すまで（旗艦の沈む絵・最後の爆発を見せる ms）と、板の大きさ・題と行の文字 px・行の間 */
export const RAID_END_PANEL_DELAY_MS = 2500;
export const RAID_END_PANEL_W = 760;
export const RAID_END_PANEL_TOP_Y = 150;
export const RAID_END_TITLE_PX = 40;
export const RAID_END_LINE_PX = 24;
export const RAID_END_LINE_GAP = 12;
/**
 * v0.13.9: 板の行がこの数を超える夜（友軍艦の追加装備の行「装備: …」が加わった 9 行）は行の間をこの px に詰める＝板の高さは 8 行の時と同じ（9 × (24 + 8) ＝ 8 × (24 + 12)。
 * 右下の速さの字に届かない）。8 行までの夜は今までどおり
 */
export const RAID_END_LINES_WIDE_MAX = 8;
export const RAID_END_LINE_GAP_TIGHT = 8;
export function raidEndLineGap(lines: number): number {
  return lines > RAID_END_LINES_WIDE_MAX ? RAID_END_LINE_GAP_TIGHT : RAID_END_LINE_GAP;
}
export const RAID_END_PANEL_ALPHA = 0.78;
/** 題の色（勝ち・負け） */
export const RAID_END_WIN_COLOR = '#8fc8ff';
export const RAID_END_LOSE_COLOR = '#ff8a7a';
/** 一時停止の画面の左下と題の下の一言（殴り込みだけ。任務は「任務をやめる」と任務の一言） */
export const RAID_PAUSE_QUIT_JA = '出撃をやめる';
export const RAID_PAUSE_QUIT_SUB_JA = '1 秒長押しで編成へ'; // v0.10.1 S1b: 行き先を Title から編成の画面へ
export const RAID_PAUSE_NOTE_JA = '殴り込みは止まっています（夜明けの時計・敵も止まる）';
/** 夜の終わりの板（v0.10.1 S1b から結果の画面）のボタン: 編成へ・もう一度・次の面へ（S1a の「タイトルへ」は編成の画面の「← タイトルへ」へ移した） */
export const RAID_TO_MENU_JA = '編成へ';
export const RAID_RETRY_JA = 'もう一度';
export const RAID_NEXT_JA = '次の面へ';

/**
 * 一時停止の画面の全体方針の段（v0.10.1 S1b。殴り込みだけ＝ユーザーの決め U-A2「方針は出撃前と一時停止中に変える」。ui/raid-pause-doctrine）: 見出し（y 336・18 px）と
 * data の enabled の方針のボタン（上端 364・高さ 80・間 16・左右 64）。一時停止の画面の題の下の一言（y 280）と中央の「曲」（上端 488＝menu-config の PAUSE_MUSIC_Y）の間
 */
export const RAID_PAUSE_DOCTRINE_LABEL_JA = '全体方針（替えると寄る前の隊から替わる）';
export const RAID_PAUSE_DOCTRINE_LABEL_Y = 336;
export const RAID_PAUSE_DOCTRINE_LABEL_PX = 18;
export const RAID_PAUSE_DOCTRINE_Y = 364;
export const RAID_PAUSE_DOCTRINE_H = 80;
export const RAID_PAUSE_DOCTRINE_GAP = 16;
export const RAID_PAUSE_DOCTRINE_PX = 24;
/** 段の下に敷く黒の余白（下の HUD の字が透けないように） */
export const RAID_PAUSE_DOCTRINE_BACK_PAD = 12;
const RAID_PAUSE_DOCTRINE_SIDE = 64;
export function raidPauseDoctrineRect(i: number, n: number, width: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const w = (width - 2 * RAID_PAUSE_DOCTRINE_SIDE - (n - 1) * RAID_PAUSE_DOCTRINE_GAP) / n;
  return { x: RAID_PAUSE_DOCTRINE_SIDE + i * (w + RAID_PAUSE_DOCTRINE_GAP), y: RAID_PAUSE_DOCTRINE_Y, w, h: RAID_PAUSE_DOCTRINE_H };
}
