// ストアの殴り込みのタブ（v0.13.1 IP3。ユーザーの要望「軽巡、重巡、戦艦、水上機母艦にも強化要素を各２つ用意してください…またこれに伴い殴り込みのストアのUIを凄腕のゲームクリエイターとして改修してください」・
// 「友軍艦をストアで育てていく体験」・ユーザーの決め U-A22・U-A23＝強化は艦級ごと）の置き方と日本語の語: 左の列に 隊の札・艦級のタブ 5 つ（駆逐艦・軽巡・重巡・戦艦・水上機母艦）・
// 見ている艦級の見出し（小さな艦の絵・艦級の名・その艦級がいるドック）・強化の 2 行（特別の強化 → 応急修理。段の印・今 → 次の値・値段）。右の列は 4 つのドック（config/store-dock-config）で、
// 見ている艦級の艦がいるドックに細い印。論理 px（高さ 720・幅 1280〜1584。幅は引数で受ける）。ゲームの強さの値ではない（値と値段は data/store.json）。
// 艇の装備のタブの置き方（store-layout-config の格子）は読まない・変えない。英語は i18n/en/store-raid の STORE_RAID_EN。
// v0.13.1 IP3-4b（ストアの磨き）: タブは 68 px・見ている艦級のタブを青く塗り、見出しと 2 行を囲む頁の枠（タブの下端から）へつなぐ（見出しの艦の絵はやめた＝ドックの艦が同じ縮尺で見える）・
// 交換できる艦級のタブに点・最大の段は金・交換の瞬間の見せ方（行の光・段の印の跳ね・ドックの艦の入渠と伸び・財布の減り）の秒と大きさ。
import { DOCK_CLASS_JA, DOCK_NAME_JA, STORE_DOCK_GAP_Y, STORE_DOCK_H } from './store-dock-config';
import { STORE_GRID_COL_W, STORE_GRID_TOP, storeGridLeft, type Rect } from './store-layout-config';
import { TROPHY_GOLD, TROPHY_TEXT_COLOR } from './trophy-config';
import type { RaidAllyEffectKind } from '../core/raid-allies';
import type { RaidTierId } from '../core/raid-refit';

/** 隊の札（左の列の上。艇の装備の 9 品の格子と同じ 64 px・上下の余白 5） */
export const STORE_RAID_SQUAD_H = 64;
export const STORE_RAID_SQUAD_PAD_Y = 5;
/** 艦級のタブ（5 つで左の列の幅 597 にちょうど＝5 × 113 ＋ 4 × 8。IP3-4b: 60 → 68 px＝iPhone SE の横で 35 pt） */
export const STORE_RAID_CHIP_Y = 212;
export const STORE_RAID_CHIP_W = 113;
export const STORE_RAID_CHIP_H = 68;
export const STORE_RAID_CHIP_GAP = 8;
export const STORE_RAID_CHIP_PAD_X = 4;
export const STORE_RAID_CHIP_PX = 20;
export const STORE_RAID_CHIP_SUB_PX = 18;
/** 見ている艦級のタブの塗り（青・α）と、見出しと 2 行を囲む頁の枠（タブの下端から 2 行の下端の 4 下＝右の列のドックの下端 452 まで・左右は列から外へ 6。枠は青の α） */
export const STORE_RAID_CHIP_FILL_ALPHA = 0.22;
export const STORE_RAID_PAGE_OUT = 6;
export const STORE_RAID_PAGE_PAD_B = 4;
export const STORE_RAID_PAGE_STROKE = 2;
export const STORE_RAID_PAGE_ALPHA = 0.5;
/**
 * 交換できる強化のある艦級のタブの点（丸。タブの右上の角に乗せる＝題の字にかからない・中心は右端から 10・上端から −1＝タブの上の縁の上。縁は海の色で枠から浮かせる。
 * IP3-4c: 半径 6・上端から 2 では、幅いっぱいの題〔水上機母艦・Destroyer〕の字の箱に 2 px かかった＝半径 5・−1 で字の箱から 2 px・隊の札の下端から 2 px あける）
 */
export const STORE_RAID_DOT_R = 5;
export const STORE_RAID_DOT_DX = 10;
export const STORE_RAID_DOT_DY = -1;
export const STORE_RAID_DOT_STROKE = 2;
export const STORE_RAID_DOT_EDGE = 0x0b1020;
/** 見出し（20 px）: 縦の中心・左端（頁の内の 24）と幅（左右とも 24 あける） */
export const STORE_RAID_HEADER_Y = 296;
export const STORE_RAID_HEADER_DX = 24;
export const STORE_RAID_HEADER_PX = 20;
export const STORE_RAID_HEADER_W = STORE_GRID_COL_W - 2 * STORE_RAID_HEADER_DX;
/** 強化の 2 行（64 px・間 8。下端 448＝右の列のドックの下端 452 の内） */
export const STORE_RAID_ROW_Y = 312;
export const STORE_RAID_ROW_H = 64;
export const STORE_RAID_ROW_GAP = 8;
/** 行の中（行の左上から）: 左右の余白（札の MenuButton の MENU_PAD_X と同じ 32＝隊の札の字と揃う）・題 22 px・今 → 次 18 px・段の印・右の状態 22 px */
export const STORE_RAID_ROW_PAD_X = 32;
export const STORE_RAID_ROW_NAME_PX = 22;
export const STORE_RAID_ROW_NAME_DY = 6;
export const STORE_RAID_ROW_DELTA_PX = 18;
export const STORE_RAID_ROW_DELTA_DY = 58;
export const STORE_RAID_ROW_STATE_PX = 22;
export const STORE_RAID_PIP_DX = 279;
export const STORE_RAID_PIP_DY = 25;
export const STORE_RAID_PIP_SIZE = 14;
export const STORE_RAID_PIP_PITCH = 19;
export const STORE_RAID_PIP_STROKE = 2;
/** 段の印の数の上限（core/raid-allies の RAID_UPGRADE_LEVELS_MAX と同じ 5。tests/store-raid-panel が結ぶ） */
export const STORE_RAID_PIPS = 5;
/** 字の間（題と今 → 次は段の印の左 16 まで・状態は段の印の右 16 から） */
const ROW_GAP = 16;
export const STORE_RAID_ROW_TEXT_W = STORE_RAID_PIP_DX - STORE_RAID_ROW_PAD_X - ROW_GAP;
export const STORE_RAID_ROW_STATE_W = STORE_GRID_COL_W - STORE_RAID_ROW_PAD_X - (STORE_RAID_PIP_DX + (STORE_RAID_PIPS - 1) * STORE_RAID_PIP_PITCH + STORE_RAID_PIP_SIZE) - ROW_GAP;
/** ドックの照らし（IP3-4b。見ている艦級の艦がいないドックを薄く・いるドックの級の字を青く。行かドックを選んでいる時だけ） */
export const STORE_RAID_DIM_SHIP_ALPHA = 0.4;
export const STORE_RAID_DIM_TEXT_ALPHA = 0.55;
export const STORE_RAID_FOCUS_TEXT = '#8fc8ff';

/**
 * 色（夜の画面の青＝帰投の輪の HOME_COLOR と同じ。段の印: 持っている段は塗り・次の段は白い枠・先の段は暗い枠。まだの艦級は絵を灰に〔見えるが自分の艦ではない＝先の楽しみ。
 * 0x3a4552 では夜の地に溶けて形が読めなかった〕・段の印も薄く）
 */
export const STORE_RAID_ACCENT = 0x8fc8ff;
export const STORE_RAID_PIP_NEXT = 0xe6eef7;
export const STORE_RAID_PIP_FUTURE = 0x5a6470;
export const STORE_RAID_LOCKED_ALPHA = 0.7;
/** 最大の段（IP3-4b。頑張った証の金＝config/trophy-config）: 段の印の塗りと状態の字 */
export const STORE_RAID_MAX_PIP = TROPHY_GOLD;
export const STORE_RAID_MAX_TEXT = TROPHY_TEXT_COLOR;

/**
 * 交換の瞬間（IP3-4b。作り直しの後の 1 回だけ・毎フレームの確保なし）: scene が交換の後に registry に値段を置き、殴り込みの左の列が作る時に読んで消す。
 * 行の光（α 0.45 → 0）・持った段の印の跳ね（1.8 倍 → 1）・その艦級の艦がいるドックの白い光・配備は水路から渠へ入る・改装は前の段の長さから伸びる（艦首は扉船のまま）・財布の下の「−N 点」が昇って消える。
 * 確かめる前（1 回目の押し）は次の段の印が点滅し、財布の下に交換の後の点（「→ N 点」）。ドックは次の改装の影（同じ縮尺・青・α）を選んでいる間だけ出し、1 回目の押しで点滅させる。
 */
export const STORE_RAID_FX_KEY = 'store-raid-fx';
export const STORE_RAID_FLASH_ALPHA = 0.45;
export const STORE_RAID_FLASH_MS = 450;
export const STORE_RAID_POP_SCALE = 1.8;
export const STORE_RAID_POP_MS = 220;
export const STORE_RAID_TINT_MS = 120;
/** ドックの艦の白い光の色（IP3-4c: store-dock の shine に書いていた 0xffffff を名に） */
export const STORE_RAID_SHINE_TINT = 0xffffff;
export const STORE_RAID_ARRIVE_MS = 600;
export const STORE_RAID_ARRIVE_FROM = 0.6;
export const STORE_RAID_SPENT_DY = 40;
export const STORE_RAID_SPENT_RISE = 12;
export const STORE_RAID_SPENT_MS = 900;
export const STORE_RAID_SPENT_PX = 20;
export const STORE_RAID_BLINK_ALPHA = 0.35;
export const STORE_RAID_BLINK_MS = 350;

export function storeRaidSquadRect(width: number): Rect {
  return { x: storeGridLeft(width), y: STORE_GRID_TOP, w: STORE_GRID_COL_W, h: STORE_RAID_SQUAD_H };
}
/** k 番目の艦級のタブ（core/raid-refit の RAID_TIER_IDS の順） */
export function storeRaidChipRect(k: number, width: number): Rect {
  return { x: storeGridLeft(width) + k * (STORE_RAID_CHIP_W + STORE_RAID_CHIP_GAP), y: STORE_RAID_CHIP_Y, w: STORE_RAID_CHIP_W, h: STORE_RAID_CHIP_H };
}
/** s 番目の強化の行（0 は特別の強化・1 は応急修理） */
export function storeRaidRowRect(s: number, width: number): Rect {
  return { x: storeGridLeft(width), y: STORE_RAID_ROW_Y + s * (STORE_RAID_ROW_H + STORE_RAID_ROW_GAP), w: STORE_GRID_COL_W, h: STORE_RAID_ROW_H };
}
/** 頁の枠（IP3-4b）: タブの下端から 2 行の下端 ＋ STORE_RAID_PAGE_PAD_B まで・左右は列から外へ STORE_RAID_PAGE_OUT */
export function storeRaidPageRect(width: number): Rect {
  const top = STORE_RAID_CHIP_Y + STORE_RAID_CHIP_H;
  const rows = storeRaidRowRect(1, width);
  return { x: storeGridLeft(width) - STORE_RAID_PAGE_OUT, y: top, w: STORE_GRID_COL_W + 2 * STORE_RAID_PAGE_OUT, h: rows.y + rows.h + STORE_RAID_PAGE_PAD_B - top };
}
/** k 番目のタブの「交換できる」点の外の四角（丸の中心は四角の中心） */
export function storeRaidDotRect(k: number, width: number): Rect {
  const c = storeRaidChipRect(k, width);
  return { x: c.x + c.w - STORE_RAID_DOT_DX - STORE_RAID_DOT_R, y: c.y + STORE_RAID_DOT_DY - STORE_RAID_DOT_R, w: 2 * STORE_RAID_DOT_R, h: 2 * STORE_RAID_DOT_R };
}
/** 殴り込みのタブの下端（強化の 2 行とドック docks 行の低い方＝説明はその下 24） */
export function storeRaidBottom(docks: number): number {
  const rows = STORE_RAID_ROW_Y + 2 * STORE_RAID_ROW_H + STORE_RAID_ROW_GAP;
  const d = docks === 0 ? STORE_GRID_TOP : STORE_GRID_TOP + docks * STORE_DOCK_H + (docks - 1) * STORE_DOCK_GAP_Y;
  return Math.max(rows, d);
}

/** 語（日本語。英語は i18n/en/store-raid の STORE_RAID_EN） */
export const STORE_RAID_SHIP_JA = { dd: 'フレッチャー級', cl: 'クリーブランド級', ca: 'バルチモア級', bb: 'ノースカロライナ級', av: '水上機母艦カーチス' } as const;
/** その艦級へまだ届いていない（タブの 2 行目） */
export const STORE_RAID_LOCKED_JA = '未到達';
/** みな持っている鎖の行の状態（IP3-4b） */
export const STORE_RAID_MAX_JA = '最大';
/** 財布の下: 交換で引いた点・確かめる前の交換の後の点（IP3-4b） */
export const storeRaidSpentJa = (f: string): string => `−${f} 点`;
export const storeRaidAfterJa = (f: string): string => `→ ${f} 点`;
/** ドックの番号の並び（「ドック 1・2」） */
const dockListJa = (docks: readonly number[]): string => `ドック ${docks.join('・')}`;
/** タブの 2 行目（持っている段の数 / 段の数） */
export const storeRaidChipSubJa = (level: number, levels: number): string => `強化 ${level}/${levels}`;
/** 見出し: 艦の級の名 ・ その艦級がいるドック（いなければ「ドックにいない」・まだ届いていなければ開く条件） */
export function storeRaidHeaderJa(t: RaidTierId, open: boolean, docks: readonly number[]): string {
  const ship = STORE_RAID_SHIP_JA[t];
  if (!open) return t === 'dd' ? `${ship} ・ ドックへ配備で開く` : `${ship} ・ ${DOCK_CLASS_JA[t]}へ改装で開く`;
  return docks.length === 0 ? `${ship} ・ ドックにいない` : `${ship} ・ ${dockListJa(docks)}`;
}
/** 強化の名（効きの形ごと） */
export const STORE_TRACK_JA: Readonly<Record<RaidAllyEffectKind, string>> = {
  ally_torpedo_range: '遠距離雷撃',
  ally_hull_factor: '応急修理',
  ally_gun_rate: '速射',
  ally_gun_damage: '超重量弾',
  ally_gun_dispersion: '射撃レーダー',
  ally_black_cats: '搭載機数',
};
/** 値の頭と尾（「船体 900 → 1,080」「毎分 8 → 9 発/門」） */
const UNIT_JA: Readonly<Record<RaidAllyEffectKind, readonly [string, string]>> = {
  ally_torpedo_range: ['雷撃', ' m'],
  ally_hull_factor: ['船体', ''],
  ally_gun_rate: ['毎分', ' 発/門'],
  ally_gun_damage: ['威力', ''],
  ally_gun_dispersion: ['散布', ' m'],
  ally_black_cats: ['搭載', ' 機'],
};
/** 行の 2 行目: 今 → 次の段の値（みな持っていれば今の値と「最大」） */
export function storeTrackDeltaJa(kind: RaidAllyEffectKind, now: string, next: string | null): string {
  const [pre, suf] = UNIT_JA[kind];
  return next === null ? `${pre} ${now}${suf}（最大）` : `${pre} ${now} → ${next}${suf}`;
}
/** 説明の 2 行目: 効く艦（その艦級がいるドック）と段の値の並び（速射だけ頭の「毎分」を付ける） */
export function storeTrackWhereJa(kind: RaidAllyEffectKind, docks: readonly number[], ladder: readonly string[]): string {
  const [pre, suf] = UNIT_JA[kind];
  return `効く艦: ${docks.length === 0 ? 'いまは無い' : dockListJa(docks)} ・ 段: ${kind === 'ally_gun_rate' ? `${pre} ` : ''}${ladder.join('／')}${suf}`;
}
/** まだ届いていない艦級の主ボタンの題（IP3-4b: 押すとその艦級へ進むドックを選ぶ） */
export const storeTrackGotoJa = (n: number): string => `${DOCK_NAME_JA(n)}へ`;
/** まだ届いていない艦級の主ボタンの 2 行目（駆逐艦は第 1 ドックの配備・ほかはその艦級への改装） */
export function storeTrackNeedsJa(t: RaidTierId): string {
  return t === 'dd' ? `先に${DOCK_NAME_JA(1)}を配備` : `先に${DOCK_CLASS_JA[t]}へ改装`;
}
