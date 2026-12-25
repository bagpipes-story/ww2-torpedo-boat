// ストア（v0.9.0 S1。spec-v0900 §4.6）の語: Title の「ストア」・ストアの画面（題・タブ・戻る・一言・主ボタン・状態）・Briefing の「装備: デフォルト／カスタム」・HUD と Result の印。
// v0.13.7 からストアの画面の置き方と色は config/store-stage-config（上の段・主ボタン・艇の装備）と store-port-config（殴り込み）。値の import なし（tests が node で読める）。
// ゲームの強さの値ではない（data/store.json の品の値と別）。

/** ストアの地の色（絵が描けるまでの数コマに見える。v0.13.7） */
export const STORE_BG = '#050b15';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Title の「ストア」（ストアが開いている端末だけ。置き場は ui/title-layout の doors。v0.13.3）: 題は「ストア」、2 行目は財布の点 */
export const TITLE_STORE_JA = 'ストア';
export const TITLE_STORE_PX = 26;
export const TITLE_STORE_SUB_PX = 18;

/** ストアの画面の題（殴り込みが閉じている端末だけ。開いていればタブ 2 つが題の代わり） */
export const STORE_TITLE_JA = 'ストア';
export const STORE_TAB_GEAR_JA = '艇の装備';
export const STORE_TAB_ALLY_JA = '殴り込み';
/** 右上の戻る（編成の画面から開いた時は編成の画面へ） */
export const STORE_BACK_JA = '← 任務一覧';
export const STORE_BACK_RAID_JA = '← 編成';
/** 一言の 2 行: 1 行目は どこで効くか（艇の下）、2 行目は保存の場所の既知の制約（ビルド番号の下。Safari とホーム画面のアプリは別） */
export const STORE_HINT_JA = 'Briefing で「装備: カスタム」を選ぶと装着中の品が効く（史実モードでも使える・印が付く）\n点と装備はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）';
/** 主ボタン: 交換する → 3 秒の間「本当に交換」→ もう一度で交換（誤タップ対策）。交換済みは「外す」⇄「装着する」 */
export const STORE_CONFIRM_MS = 3000;
export const STORE_BUY_JA = '交換する';
export const STORE_CONFIRM_JA = '本当に交換';
export const STORE_UNEQUIP_JA = '外す';
export const STORE_EQUIP_JA = '装着する';
export const STORE_EQUIPPED_JA = '装着中';
export const STORE_UNEQUIPPED_JA = '外している';
export const STORE_SAVE_FAILED_JA = '保存できなかった（プライベートブラウズ・容量）。交換していない';
/** 装着の入り切りと艦の入れ替えを保存できなかった時（v0.13.7） */
export const STORE_SAVE_FAILED_TOGGLE_JA = '保存できなかった（プライベートブラウズ・容量）。前のまま';
/** 殴り込みの味方（v0.10.2）の主ボタン: 交換済み（押せない）と、前の品がまだの時の 2 行目の頭 */
export const STORE_ALLY_OWNED_JA = '交換済み';
export const STORE_ALLY_OWNED_SUB_JA = '編成の画面で選べる';
/** 隊の説明の使う所 */
export const STORE_SQUAD_WHERE_JA = '使う所: 殴り込み（編成の画面の隊の数）';
/** 駆逐艦の補強（v0.10.3）の交換済みの 2 行目（編成の画面で選ぶ物ではない） */
export const STORE_UPGRADE_OWNED_SUB_JA = '持っていればいつも効く';

/**
 * Briefing の「装備: デフォルト／カスタム」の語（ユーザーの決め U1。置き場は v0.13.5 から右の柱＝config/briefing-layout-config）。
 * 出すのはストアが開いていて、港の空襲の無い任務で、その任務に効く装着中の品が 1 つ以上ある時だけ（＝今の端末・ヘッドレスでは出ない。v0.9.0 IP1 から史実モードでも出す）
 */
export const BRIEF_LOADOUT_DEFAULT_JA = '装備: デフォルト';
export const BRIEF_LOADOUT_CUSTOM_JA = '装備: カスタム';
export const BRIEF_LOADOUT_DEFAULT_SUB_JA = '史実の初期装備 ・ タップで切替';

/**
 * Mission の HUD の左上の印（カスタムの出撃だけ）と Result の見出しの印。史実モードのカスタム（v0.9.0 IP1。ユーザーの言葉「史実でカスタムを使ったという表示と記録は必要です」）は
 * 同じ所の 1 つの文「［史実・カスタム］」（史実の黄色。史実モードだけの「［史実］」は config/ui-config の HUD_HIST_BADGE_JA のまま）
 */
export const HUD_CUSTOM_BADGE_JA = '［カスタム］';
export const HUD_HIST_CUSTOM_BADGE_JA = '［史実・カスタム］';
export const RESULT_CUSTOM_TAG_JA = '（カスタム）';
