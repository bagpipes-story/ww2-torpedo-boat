// ストア（v0.9.0 S1。spec-v0900 §4.6）の画面の置き方と語: Title の左上の「ストア」・ストアの画面（財布・品の格子・説明・交換の主ボタン）・Briefing の「装備: デフォルト／カスタム」。
// 論理 px（高さ 720・幅 1280〜1584）。幅は引数で受ける（menu-config・game-config は DOM を読むので import しない＝tests/store-layout が node で読める。title-layout-config と同じ）。
// ゲームの強さの値ではない（data/store.json の品の値と別）。
import { STORE_DOCK_GAP_Y, STORE_DOCK_H } from './store-dock-config';
import { TITLE_SOUND_H, TITLE_SOUND_W, TITLE_SOUND_Y } from './title-layout-config';

/** 画面の縁の余白（game-config の HUD_MARGIN と同じ 24。tests/store-layout がソースを読んで結ぶ） */
export const STORE_MARGIN = 24;
const SCREEN_H = 720;
/** 右下の主ボタン（menu-config の MENU_PRIMARY_W と同じ 320）と Briefing の出撃の高さ（BRIEF_SORTIE_H と同じ 112） */
const PRIMARY_W = 320;
const PRIMARY_H = 112;

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Title の左上の「ストア」（ストアが開いている端末だけ。閉じている端末は何も出さない＝Title は v0.8.5 と同じ）: 右上の「曲」「音」と同じ 200 × 80 で左右対称（x 24〜224・y 20〜100）。
 * 題は「ストア」、2 行目は財布の点
 */
export const TITLE_STORE_RECT: Rect = { x: STORE_MARGIN, y: TITLE_SOUND_Y, w: TITLE_SOUND_W, h: TITLE_SOUND_H };
export const TITLE_STORE_JA = 'ストア';
export const TITLE_STORE_PX = 26;
export const TITLE_STORE_SUB_PX = 18;

/** ストアの画面: 題（Briefing の任務名と同じ 40 px・x 64）と、その下の一言 */
export const STORE_TITLE_X = 64;
export const STORE_TITLE_Y = 48;
export const STORE_TITLE_PX = 40;
export const STORE_TITLE_JA = 'ストア';
export const STORE_LEAD_Y = 100;
export const STORE_LEAD_PX = 18;
/** 右上の「← 任務一覧」（1280 で x 1,016〜）にかからない長さ（18 px で 約 560 px） */
export const STORE_LEAD_JA = '任務の得点が点として貯まり、装備と交換できる';
/**
 * v0.10.2: 左上のタブ「艇の装備」「殴り込み」（殴り込みが開いている端末だけ。開いていなければタブは無く、題「ストア」と一言 y 100 のまま＝v0.10.1 と同じ画面）。
 * Title の左上の「ストア」「殴り込み」と同じ所と大きさ（x 24・236、y 20、200 × 80＝上端中央のビルド番号から 24 px 以上離れる所。tests/store-layout の Title の検査と同じ幅）。
 * タブのある時は題「ストア」を出さず、一言（タブの下 y 112・格子の上端 140 の上）の頭に「ストア ・ 」
 */
export const STORE_TAB_X = STORE_MARGIN;
export const STORE_TAB_Y = TITLE_SOUND_Y;
export const STORE_TAB_W = TITLE_SOUND_W;
export const STORE_TAB_H = TITLE_SOUND_H;
export const STORE_TAB_GAP = 12;
export const STORE_TAB_PX = 26;
export const STORE_TAB_SUB_PX = 18;
export const STORE_TAB_GEAR_JA = '艇の装備';
export const STORE_TAB_ALLY_JA = '殴り込み';
/** タブの 2 行目（Title の任務のタブと同じ語） */
export const STORE_TAB_SUB_JA = 'タップで切替';
export const STORE_TAB_SELECTED_SUB_JA = '選択中';
export const STORE_LEAD_TABS_Y = 112;
export function storeTabRect(i: number): Rect {
  return { x: STORE_TAB_X + i * (STORE_TAB_W + STORE_TAB_GAP), y: STORE_TAB_Y, w: STORE_TAB_W, h: STORE_TAB_H };
}
/** タブのある時の一言（題の代わりに頭に「ストア ・ 」。「← 任務一覧」にかからない長さ） */
export const STORE_LEAD_TABBED_JA = 'ストア ・ 任務と殴り込みの得点が点として貯まり、装備と味方に交換できる';
export const STORE_ALLY_LEAD_JA = 'ストア ・ 殴り込みの味方（隊・補強）を点と交換し、ドックに友軍艦を配備する'; // v0.13.1 S1: 駆逐艦はドックへ
/** 編成の画面から開いた時の右上（行き先は編成の画面） */
export const STORE_BACK_RAID_JA = '← 編成';

/** 右上の「← 任務一覧」（Briefing の BRIEF_BACK_* と同じ 240 × 96・上端 24） */
export const STORE_BACK_W = 240;
export const STORE_BACK_H = 96;
export const STORE_BACK_PX = 24;
export const STORE_BACK_JA = '← 任務一覧';
export function storeBackRect(width: number): Rect {
  return { x: width - STORE_MARGIN - STORE_BACK_W, y: STORE_MARGIN, w: STORE_BACK_W, h: STORE_BACK_H };
}
/** 財布「所持 12,345 点」: 「← 任務一覧」の左 24 に右寄せ、縦はボタンの中心 */
export const STORE_WALLET_PX = 26;
export const STORE_WALLET_GAP = 24;
export function storeWalletAnchor(width: number): { x: number; y: number } {
  const b = storeBackRect(width);
  return { x: b.x - STORE_WALLET_GAP, y: b.y + b.h / 2 };
}

/**
 * 品の格子: 2 列（列 597・間 24＝幅 1,218 を中心に。Title の任務の格子と同じ幅）。行は 6 品まで 96 px、7 品からは 76 px（Title の詰めた行と同じ）・間 12・上端 140。
 * 9 品から（v0.9.2 の SO レーダーで 9 品＝5 段）は 64 px・間 8・上下の余白 5（5 段の下端 492＝8 品の 4 段の 480 と 12 しか違わない＝下の説明の 3 行と効く任務が左下の一言の上に収まる。
 * 76 px のままでは 568 で説明が一言に重なる）。1 枚に 題（26 px）・効きの短い文（18 px）・右に状態（22 px）
 */
export const STORE_GRID_TOP = 140;
export const STORE_GRID_COL_W = 597;
export const STORE_GRID_GAP_X = 24;
export const STORE_GRID_GAP_Y = 12;
export const STORE_CARD_H = 96;
export const STORE_CARD_COMPACT_H = 76;
export const STORE_CARD_COMPACT_FROM = 7;
export const STORE_CARD_COMPACT_PAD_Y = 10;
export const STORE_CARD_DENSE_H = 64;
export const STORE_CARD_DENSE_FROM = 9;
export const STORE_CARD_DENSE_PAD_Y = 5;
export const STORE_GRID_DENSE_GAP_Y = 8;
export const STORE_CARD_TITLE_PX = 26;
export const STORE_CARD_SUB_PX = 18;
export const STORE_CARD_STATE_PX = 22;
export function storeGridLeft(width: number): number {
  return width / 2 - STORE_GRID_COL_W - STORE_GRID_GAP_X / 2;
}
export function storeCardH(n: number): number {
  return n >= STORE_CARD_DENSE_FROM ? STORE_CARD_DENSE_H : n >= STORE_CARD_COMPACT_FROM ? STORE_CARD_COMPACT_H : STORE_CARD_H;
}
/** 段の間（9 品からは詰める） */
export function storeGridGapY(n: number): number {
  return n >= STORE_CARD_DENSE_FROM ? STORE_GRID_DENSE_GAP_Y : STORE_GRID_GAP_Y;
}
/** 1 枚の上下の余白（6 品までは MenuButton の既定＝undefined・7 品から 10・9 品から 5） */
export function storeCardPadY(n: number): number | undefined {
  return n >= STORE_CARD_DENSE_FROM ? STORE_CARD_DENSE_PAD_Y : n >= STORE_CARD_COMPACT_FROM ? STORE_CARD_COMPACT_PAD_Y : undefined;
}
/** i 番目の品の枠（左の列から右の列へ、上の段から下の段へ） */
export function storeCardRect(i: number, n: number, width: number): Rect {
  const h = storeCardH(n);
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: storeGridLeft(width) + col * (STORE_GRID_COL_W + STORE_GRID_GAP_X), y: STORE_GRID_TOP + row * (h + storeGridGapY(n)), w: STORE_GRID_COL_W, h };
}
/**
 * v0.13.1 S1: 殴り込みのタブ（ドック）: 左の列に札（隊・遠距離雷撃・応急修理＝96 px・間 12）、右の列に 4 つのドック（config/store-dock-config の 72 px・間 8）。
 * どちらの列も上端 140・3 枚と 4 行で下端 452（説明はその下 24）
 */
export function storeAllyCardRect(k: number, width: number): Rect {
  return { x: storeGridLeft(width), y: STORE_GRID_TOP + k * (STORE_CARD_H + STORE_GRID_GAP_Y), w: STORE_GRID_COL_W, h: STORE_CARD_H };
}
export function storeDockRect(d: number, width: number): Rect {
  return { x: storeGridLeft(width) + STORE_GRID_COL_W + STORE_GRID_GAP_X, y: STORE_GRID_TOP + d * (STORE_DOCK_H + STORE_DOCK_GAP_Y), w: STORE_GRID_COL_W, h: STORE_DOCK_H };
}
/** 殴り込みのタブの下端（札 cards 枚とドック docks 行の高い方） */
export function storeAllyBottom(cards: number, docks: number): number {
  const c = cards === 0 ? STORE_GRID_TOP : STORE_GRID_TOP + cards * STORE_CARD_H + (cards - 1) * STORE_GRID_GAP_Y;
  const d = docks === 0 ? STORE_GRID_TOP : STORE_GRID_TOP + docks * STORE_DOCK_H + (docks - 1) * STORE_DOCK_GAP_Y;
  return Math.max(c, d);
}

/** 格子の下端 */
export function storeGridBottom(n: number): number {
  const rows = Math.ceil(n / 2);
  return rows === 0 ? STORE_GRID_TOP : STORE_GRID_TOP + rows * storeCardH(n) + (rows - 1) * storeGridGapY(n);
}

/** 下の帯: 選んだ品の説明（22 px・幅 832・格子の左端から。格子の下 24） */
export const STORE_DESC_GAP = 24;
export const STORE_DESC_PX = 22;
export const STORE_DESC_WRAP = 832;
export const STORE_DESC_LINE_GAP = 8;
/** 左下の一言（18 px・幅 STORE_DESC_WRAP で折り返し・下端 696）: どこで効くかと、保存の場所の既知の制約（Safari とホーム画面のアプリは別） */
export const STORE_HINT_PX = 18;
export const STORE_HINT_JA = 'Briefing で「装備: カスタム」を選ぶと装着中の品が効く（史実モードでも使える・印が付く）\n点と装備はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）';
/** 右下の主ボタン（Briefing の「出撃」と同じ x・320 × 112）: 交換する → 3 秒の間「本当に交換」→ もう一度で交換（誤タップ対策）。交換済みは「外す」⇄「装着する」 */
export const STORE_ACTION_PX = 32;
export const STORE_CONFIRM_MS = 3000;
export function storeActionRect(width: number): Rect {
  return { x: width - STORE_MARGIN - PRIMARY_W, y: SCREEN_H - STORE_MARGIN - PRIMARY_H, w: PRIMARY_W, h: PRIMARY_H };
}
/**
 * v0.13.1 S2: 重巡のドックの主ボタン 2 つ（戦艦へ改装・水上機母艦へ改装。最終段はどちらか 1 つ）: 主ボタンと同じ x・幅で縦に 2 つ（下端は主ボタンと同じ・高さ 80・間 8＝
 * 主ボタンより 56 px 上へ伸びる。右の列のドックの下端 452 より下・左の説明〔幅 832〕の右）
 */
export const STORE_ACTION_PAIR_H = 80;
export const STORE_ACTION_PAIR_GAP = 8;
export const STORE_ACTION_PAIR_PX = 26;
export function storeActionPairRect(width: number, k: 0 | 1): Rect {
  const base = storeActionRect(width);
  const bottom = base.y + base.h;
  const y = bottom - (2 - k) * STORE_ACTION_PAIR_H - (1 - k) * STORE_ACTION_PAIR_GAP;
  return { x: base.x, y, w: base.w, h: STORE_ACTION_PAIR_H };
}
export const STORE_BUY_JA = '交換する';
export const STORE_CONFIRM_JA = '本当に交換';
export const STORE_UNEQUIP_JA = '外す';
export const STORE_EQUIP_JA = '装着する';
export const STORE_EQUIPPED_JA = '装着中';
export const STORE_UNEQUIPPED_JA = '外している';
export const STORE_SAVE_FAILED_JA = '保存できなかった（プライベートブラウズ・容量）。交換していない';
/** 殴り込みの味方（v0.10.2）の主ボタン: 交換済み（押せない）と、前の品がまだの時の 2 行目の頭 */
export const STORE_ALLY_OWNED_JA = '交換済み';
export const STORE_ALLY_OWNED_SUB_JA = '編成の画面で選べる';
/** 駆逐艦の補強（v0.10.3）の交換済みの 2 行目（編成の画面で選ぶ物ではない） */
export const STORE_UPGRADE_OWNED_SUB_JA = '持っていればいつも効く';
export const STORE_ALLY_HAVE_JA = '持っている';

/**
 * Briefing の「装備: デフォルト／カスタム」（ユーザーの決め U1 の語）: 出撃（右下の主ボタン）の左 16 に 400 × 112（1280 で 520〜920・1560 で 800〜1200）。
 * 出すのはストアが開いていて、港の空襲の無い任務で、その任務に効く装着中の品が 1 つ以上ある時だけ（＝今の端末・ヘッドレスでは出ない。v0.9.0 IP1 から史実モードでも出す）
 */
export const BRIEF_LOADOUT_W = 400;
export const BRIEF_LOADOUT_GAP = 16;
export const BRIEF_LOADOUT_PX = 28;
export const BRIEF_LOADOUT_SUB_PX = 20;
export function briefLoadoutRect(width: number): Rect {
  const go = storeActionRect(width);
  return { x: go.x - BRIEF_LOADOUT_GAP - BRIEF_LOADOUT_W, y: go.y, w: BRIEF_LOADOUT_W, h: go.h };
}
export const BRIEF_LOADOUT_DEFAULT_JA = '装備: デフォルト';
export const BRIEF_LOADOUT_CUSTOM_JA = '装備: カスタム';
export const BRIEF_LOADOUT_DEFAULT_SUB_JA = '史実の初期装備 ・ タップで切替';
/** カスタムの 2 行目（効く品の短い名を「・」で。見積もりの幅がボタンの余白の内＝400 − 2 × 32 を超えたら入るだけ並べて「ほか n」） */
export const BRIEF_LOADOUT_SUB_MAX_PX = 336;

/**
 * Mission の HUD の左上の印（カスタムの出撃だけ）と Result の見出しの印。史実モードのカスタム（v0.9.0 IP1。ユーザーの言葉「史実でカスタムを使ったという表示と記録は必要です」）は
 * 同じ所の 1 つの文「［史実・カスタム］」（史実の黄色。史実モードだけの「［史実］」は config/ui-config の HUD_HIST_BADGE_JA のまま）
 */
export const HUD_CUSTOM_BADGE_JA = '［カスタム］';
export const HUD_HIST_CUSTOM_BADGE_JA = '［史実・カスタム］';
export const RESULT_CUSTOM_TAG_JA = '（カスタム）';
