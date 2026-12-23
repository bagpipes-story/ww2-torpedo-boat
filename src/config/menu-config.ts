// Title・Briefing・Result のボタンと配置（論理座標 GAME_WIDTH×720（幅は画面の縦横比で 1280〜1584。v0.5.1） の px）と UI の語（v0.4.0、docs/02 §4）。ゲームの数値ではないので data/*.json には置かない。
// ui-config.ts（HUD）が 270 行を超えたので分けた。ボタンの高さはどれも 96 px 以上（iPhone の表示倍率 0.483〜0.546 で 46 pt 以上）。
import { GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN } from './game-config';

/** 画面ができてから押下を受けない ms（前の画面から押しっぱなしの指・2 度押しで進まない） */
export const MENU_INPUT_DELAY_MS = 300;
/** ボタンの矩形: 塗り（押下中は濃く）、枠、選んだ選択肢の枠、無効の α */
export const MENU_FILL_COLOR = 0x8fc8ff;
export const MENU_FILL_ALPHA = 0.08;
export const MENU_FILL_PRESSED_ALPHA = 0.28;
export const MENU_STROKE_PX = 2;
export const MENU_STROKE_ALPHA = 0.6;
export const MENU_SELECTED_STROKE_PX = 4;
export const MENU_SELECTED_COLOR = 0xe6eef7;
export const MENU_DISABLED_ALPHA = 0.45;
/** ボタンの中の余白、2 行のときの題と 2 行目の中心のずれ、2 行目の文字 */
export const MENU_PAD_X = 32;
export const MENU_PAD_Y = 16;
export const MENU_TWO_LINE_DY = 16;
export const MENU_SUB_PX = 18;
/** 右下の主ボタン（Briefing の「出撃」・Result の「もう一度」）は同じ x にそろえる */
export const MENU_PRIMARY_W = 320;
export const MENU_PRIMARY_X = GAME_WIDTH - HUD_MARGIN - MENU_PRIMARY_W;

// Title（任務の選択画面）の置き方・色は title-layout-config（v0.13.3 で作り直した）。ここには語だけ
export const TITLE_TAB_SUB_JA = 'タップで切替';
export const TITLE_TAB_SELECTED_SUB_JA = '選択中';
/** 未解放のタブの 2 行目（解放の条件と進み。CLAUDE.md §2「米PTキャンペーンの後にアンロック」） */
export function titleCampaignLockedSubJa(prereqName: string, done: number, total: number): string {
  return `${prereqName} ${total} 任務の帰投で解放 ${done}/${total}`;
}
export { TITLE_MUSIC_OFF_JA, TITLE_MUSIC_ON_JA, TITLE_SOUND_OFF_JA, TITLE_SOUND_ON_JA, TITLE_SOUND_SUB_JA } from './title-layout-config';
// 操作の一言（文・字の大きさ・キャンペーンごと）は title-hint-config（v0.6.3。DOM を読まないのでテストが幅を測れる）。ここから出し直す
export { TITLE_HINT_BY_CAMPAIGN_JA, TITLE_HINT_JA, TITLE_HINT_PX } from './title-hint-config';
/** 切り替え（難易度 v0.4.5・史実モード v0.5.2・見越し点マーカー v0.5.2 実機 1 回目）の語 */
export const TITLE_DIFF_NORMAL_JA = '難易度: ノーマル';
export const TITLE_DIFF_HARD_JA = '難易度: ハード';
export const TITLE_DIFF_SUB_JA = 'ハードは敵の数が増える';
/** 史実モードの題は data の title_ja（「史実モード」）に「: オフ／オン」。2 行目は data の倍率と不発の確率から作る（HUD の印にも使う） */
export const TITLE_HIST_OFF_JA = ': オフ';
export const TITLE_HIST_ON_JA = ': オン';
/** 史実モードがオフのときの 2 行目（v0.6.1 実機 1 回目「オフなら回避 ×1.5・不発 10% は出さない」） */
export const TITLE_HIST_OFF_SUB_JA = 'タップで切替';
export function titleHistSubJa(on: boolean, evasionMultiplier: number, dudPct: number | null): string {
  // 幅 390 に収める（v0.5.2 実機 1 回目: 「マーカーなし」と書いていたら、オン／オフに関わらず出るので状態と読まれた → マーカーは右の切り替えに）。
  // オンのときだけ中身を出す（v0.6.1 実機 1 回目）。dudPct が null（不発の上書きを掛けないキャンペーン。v0.6.0 の日本側）なら回避だけ
  if (!on) return TITLE_HIST_OFF_SUB_JA;
  return dudPct === null ? `敵の回避 ×${evasionMultiplier}` : `敵の回避 ×${evasionMultiplier} ・ 不発 ${dudPct}%`;
}
/** 見越し点マーカーの切り替え（v0.5.2 実機 1 回目「使うかどうか選択制に」）: 解放前は「未解放」で押せず、2 行目に解放までの回数 */
export const TITLE_MARKER_JA = '見越し点マーカー';
export const TITLE_MARKER_ON_JA = ': 使う';
export const TITLE_MARKER_OFF_JA = ': 使わない';
export const TITLE_MARKER_LOCKED_JA = ': 未解放';
export const TITLE_MARKER_SUB_JA = '史実モードでは出ない';
export function titleMarkerLockedSubJa(sortiesLeft: number): string {
  return `あと ${sortiesLeft} 回の任務で解放`;
}
/** Briefing の 1 行目に足す印（Result の見出しの印「（史実）」は ui/result-heading の RESULT_HISTORICAL_TAG_JA） */
export const BRIEF_HISTORICAL_JA = ' ・ 史実モード';
/** Result: 史実モード・米PT以外のキャンペーンの魚雷は通算の命中率に数えない（文は v0.6.7 から result-text-config。ui/result-body が DOM 無しで読む） */
export { RESULT_CAMPAIGN_KPI_JA, RESULT_HISTORICAL_KPI_JA } from './result-text-config';

/** Briefing の語（置き方・大きさ・色は v0.13.5 から config/briefing-layout-config）: 右上の「← 任務一覧」・史実の見出し・「出撃」（空襲で未選択の間は無効で、2 行目に BRIEF_SORTIE_WAIT_JA） */
export const BRIEF_BACK_JA = '← 任務一覧';
export const BRIEF_NOTE_LABEL_JA = '史実';
export const BRIEF_SORTIE_JA = '出撃';
export const BRIEF_SORTIE_WAIT_JA = '先に 2 択を選ぶ';

/** Result: 左下「任務一覧」と右下「もう一度」 */
export const RESULT_BUTTON_H = 96;
export const RESULT_BUTTON_Y = GAME_HEIGHT - HUD_MARGIN - RESULT_BUTTON_H;
/** 本文の最後の行の下端の上限（ボタンの上端 − 8 = 592。超える夜は作るときに 1 回だけ行の間を縮める＝v0.6.8 レビュー ux-result-height-arms） */
export const RESULT_BODY_BUTTON_GAP = 8;
export const RESULT_BODY_MAX_Y = RESULT_BUTTON_Y - RESULT_BODY_BUTTON_GAP;
export const RESULT_BUTTON_PX = 32;
export const RESULT_LIST_X = HUD_MARGIN;
export const RESULT_RETRY_JA = 'もう一度';
export const RESULT_RETRY_SUB_JA = '同じ任務・新しい夜';
export const RESULT_LIST_JA = '任務一覧';

/**
 * 一時停止（v0.5.1 実機 1 回目。ホーム画面のアプリにはブラウザの「戻る」が無いので、任務の途中で一覧へ戻る道）。
 * 左の「一時停止」を押すと世界が止まり、この画面。右下「再開」（主ボタンの位置）、左下「任務をやめる」は 1 秒長押しで任務一覧へ（押し間違いで任務を捨てない）
 */
export const PAUSE_DIM_ALPHA = 0.62;
export const PAUSE_TITLE_JA = '一時停止';
export const PAUSE_TITLE_Y = 200;
export const PAUSE_TITLE_PX = 48;
export const PAUSE_NOTE_JA = '任務は止まっています（夜明けの時計・敵・空襲・燃料も止まる）';
export const PAUSE_NOTE_Y = 280;
export const PAUSE_NOTE_PX = 22;
export const PAUSE_RESUME_JA = '再開';
export const PAUSE_QUIT_JA = '任務をやめる';
export const PAUSE_QUIT_SUB_JA = '1 秒長押しで任務一覧へ';
export const PAUSE_QUIT_HOLD_MS = 1000;
/** 長押しの帯（警告の色）と太さ */
export const PAUSE_QUIT_BAR_COLOR = 0xff8a7a;
export const PAUSE_QUIT_BAR_H = 8;
/** 下の HUD が透けて読みにくい所（上中央のビルド番号の行・2 つのボタン）に暗幕の上から敷く黒の濃さ（ヘッドレス確認: 「再開」の下に速力と魚雷ボタンが透けた） */
export const PAUSE_BACKING_ALPHA = 0.85;
/**
 * 一時停止の「音」ボタン（v0.7.1 S3。spec-v0710 §8）: 下の段の中央（左「任務をやめる」と右「再開」の間）。題は Title の「音」ボタンと同じ「音: オン」⇄「音: オフ」で、
 * 選んだ値も同じ（systems/sfx-settings）。論理幅 1280 で左右のボタンとの間は 136 px（tests/pause-sound）
 */
export const PAUSE_SOUND_W = MENU_PRIMARY_W;
export const PAUSE_SOUND_X = GAME_WIDTH / 2 - PAUSE_SOUND_W / 2;
/**
 * 一時停止の「曲」ボタン（v0.7.2 S1。spec-v0720 §4.4・brief L16）: 「音」のすぐ上（同じ x・幅 320・高さ 96・間 16＝y 488〜584。下の段の 3 つはそのまま）。題は Title の「曲」と同じ
 * 「曲: オン」⇄「曲: オフ」で、選んだ値も同じ（systems/sfx-settings）。下の Hud が透けないよう黒を敷く（tests/pause-sound）
 */
export const PAUSE_MUSIC_GAP = 16;
export const PAUSE_MUSIC_Y = RESULT_BUTTON_Y - PAUSE_MUSIC_GAP - RESULT_BUTTON_H;
/** 再開してから Hud が押下を受けない ms（右下の「再開」の 2 度押しが、下にある魚雷・扇のボタンに入らないように） */
export const PAUSE_RESUME_GUARD_MS = 300;
