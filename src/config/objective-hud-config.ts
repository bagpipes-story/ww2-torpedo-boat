// 任務の行（v0.8.5 IP7「［任務］…」。v0.13.20 から画面のいちばん上の 1 行）の見せ方の定数。ゲームの強さの値ではない（数は data とテレメトリから）。何も import しない
// （置き場所と描き方 ui/objective-line・組み方 ui/line-runs・任務ごとの文 ui/objective-specs・救助の文 ui/rescue-texts）。
// IP7（実機 3 回目）: ユーザー「［任務］のメッセージについては文字の色はそのままで良いですが、囲いと塗りつぶしは不要です。」＝板は無し、
// 「運天港などのシナリオについても退避状況などが通常メッセージに消されやすいのでシナリオの任務メッセージはDday同様に分けて表示するように」＝成否の数のある任務すべてに、いつも。

/**
 * 字の px（語と数）・頭の札の px・縁取りの px。幅の上限は左上の札の右から技能の列の左まで（ui/objective-line。W 1280・札 3 列で 678 px）＝収まらない文は組み直した時だけ縮める（16 px まで）
 */
export const OBJECTIVE_LINE_PX = 20;
export const OBJECTIVE_TAG_PX = 16;
export const OBJECTIVE_LINE_RIM_PX = 4;
/** 字の色: 常（IP5 の生存者の橙の字＝rescue-art-config の SURVIVOR_LABEL_COLOR と同じ値。tests が確かめる）。達成は味方の青（HOME_COLOR_TEXT）・未達は警告の色（HUD_COLOR_WARN） */
export const OBJECTIVE_LINE_COLOR = '#ffd9b0';
/** 数の色（色の段の順＝常・達成・未達。同じ色相で一段明るい） */
export const OBJECTIVE_LINE_BRIGHT: readonly string[] = ['#fff3e2', '#d6ebff', '#ffc9c0'];
/** 頭の札（「［史実］」と同じ全角の括弧）・達成の数に届いた尾（帰投しなければ未達のまま）・もう届かない尾 */
export const OBJECTIVE_TAG_JA = '［任務］';
export const OBJECTIVE_DONE_JA = '帰投で達成';
export const OBJECTIVE_FAIL_JA = '未達';
