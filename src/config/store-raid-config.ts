// ストアの殴り込みのタブ（v0.13.1 IP3。ユーザーの要望「軽巡、重巡、戦艦、水上機母艦にも強化要素を各２つ用意してください…またこれに伴い殴り込みのストアのUIを凄腕のゲームクリエイターとして改修してください」・
// 「友軍艦をストアで育てていく体験」・ユーザーの決め U-A22・U-A23＝強化は艦級ごと）の見せ方の色と秒と、強化の日本語の語。v0.13.8 で母港の画面に作り直した＝置き方は config/store-port-config
// （前の画面の格子・艦級のタブ・頁の枠・2 行の置き方はやめた）。ゲームの強さの値ではない（値と値段は data/store.json）。英語は i18n/en/store-raid の STORE_RAID_EN。
import { DOCK_CLASS_JA, DOCK_NAME_JA } from './store-dock-config';
import { TITLE_SKIN_GLASS, type TitleSkin } from './title-layout-config';
import type { RaidAllyEffectKind } from '../core/raid-allies';
import type { RaidTierId } from '../core/raid-refit';

/** 色（琥珀 = 選んだ・今交換できる／青 = 自分の物／灰 = まだ／金 = 最大。STAGE_COL に足す物） */
export const PORT_COL = {
  /** ドックの字の板・番号（配備した・まだ）・今のドックの枠 */
  plate: 0x070c13, plateA: 0.62, numberOn: '#e4e9ee', numberOff: '#8f9aa5', current: 0xbfe0ff,
  /** 桟橋の番号（持っている・先） */
  berthOn: '#cfe6fb', berthLater: '#7289a0',
  /** 帯の塗り: 今押せば進む琥珀・交換できる茶・出撃する艦の青・ほかの暗い地・割合の帯 */
  gold: 0xf2b04c, buyFill: 0x4a3414, serviceFill: 0x143a5c, darkFill: 0x080f19, gauge: 0xf2b04c, gaugeOn: 0xc98f3c,
  /** 字: 前のドックの後・まだの艦級の名と値段・無料で替える・先の改装・薄い一言 */
  later: '#8494a4', lockedText: '#9fb0c0', ownText: '#b9d8f4', laterText: '#8fa1b3', dimText: '#7c8d9e',
  /** 絵に掛ける色: 強化を選んだ時にその艦級でないドックの艦・短い艦の影の下の艦・先の艦・錠・先の矢印・強化の印の後ろのにじみ（次の改装の艦は味方の青のまま＝琥珀を掛けると青と混じって緑灰になる） */
  dimShip: 0x75808c, underShip: 0x3c4753, laterShip: 0x6f8396, lockTint: 0x8fa1b3, arrow: 0x5a6b7c, warmGlow: 0xffb765, coolGlow: 0x4d8ac8,
  /** 段の印の枠: 次・先 */
  pipNext: 0xe6eef7, pipLater: 0x5a6470,
} as const;
/** 押せる枠の見た目: 絵の上の透明な枠（桟橋・ドック）・改装の道の札（ほか・出撃する艦）・強化の帯 */
export const STORE_SKIN_HIT: TitleSkin = { fill: 0x04080f, fillA: 0.001, pressFill: 0xffffff, pressA: 0.12, stroke: 0xffffff, strokeA: 0, selStroke: 0xffffff };
export const STORE_SKIN_PATH: TitleSkin = { ...STORE_SKIN_HIT, stroke: 0xa8cdf0, strokeA: 0.34, selStroke: 0xffc66b };
export const STORE_SKIN_PATH_ON: TitleSkin = { ...STORE_SKIN_PATH, stroke: 0x8fc8ff, strokeA: 0.9 };
export const STORE_SKIN_BAR: TitleSkin = { ...TITLE_SKIN_GLASS, fillA: 0.8 };
/** 段の印の数の上限（core/raid-allies の RAID_UPGRADE_LEVELS_MAX と同じ 5。tests/store-raid-panel が結ぶ）と枠の太さ */
export const STORE_RAID_PIPS = 5;
export const STORE_RAID_PIP_STROKE = 2;

/**
 * 交換の瞬間（IP3-4b。作り直しの後の 1 回だけ・毎フレームの確保なし）: scene が交換の後に registry に値段を置き、殴り込みのタブが作る時に読んで消す。
 * 強化の帯の光（α 0.45 → 0）・持った段の印の跳ね（1.8 倍 → 1）・その艦級の艦がいるドックの白い光・配備は水路から渠へ入る・改装は出ていた艦の長さから伸びる（艦首は扉船のまま）・財布の数が減り「−N 点」。
 * v0.13.8: 隊は 3 隻が沖（艇首の側 FROM px 先）から泊まる所へ、GAP ずつ遅れて入る。確かめる前（1 回目の押し）は次の段の印・影・次の隊が点滅する。
 */
export const STORE_RAID_FX_KEY = 'store-raid-fx';
export const STORE_RAID_FLASH_ALPHA = 0.45;
export const STORE_RAID_FLASH_MS = 450;
export const STORE_RAID_POP_SCALE = 1.8;
export const STORE_RAID_POP_MS = 220;
/** ドックの艦に重ねる白い光（v0.13.7: 艦の形の白い絵を重ねて薄れさせる）と、着いた時の火花（艦首・中央・艦尾の順。長さの割合と間） */
export const STORE_RAID_SHINE = { color: 0xffffff, alpha: 0.8, ms: 350 } as const;
export const STORE_RAID_BURST = { at: [0.14, 0.5, 0.86], gapMs: 90, beamK: 0.9, one: 0.5 } as const;
export const STORE_RAID_ARRIVE_MS = 600;
export const STORE_RAID_ARRIVE_FROM = 0.6;
export const STORE_RAID_BOAT_MS = 600;
export const STORE_RAID_BOAT_GAP_MS = 90;
export const STORE_RAID_BOAT_FROM = 90;
export const STORE_RAID_BLINK_ALPHA = 0.35;
export const STORE_RAID_BLINK_MS = 350;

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
/** まだ届いていない艦級の主ボタンの題（IP3-4b: 押すとその艦級へ進むドックを選ぶ） */
export const storeTrackGotoJa = (n: number): string => `${DOCK_NAME_JA(n)}へ`;
/** まだ届いていない艦級の主ボタンの 2 行目（駆逐艦は第 1 ドックの配備・ほかはその艦級への改装） */
export function storeTrackNeedsJa(t: RaidTierId): string {
  return t === 'dd' ? `先に${DOCK_NAME_JA(1)}を配備` : `先に${DOCK_CLASS_JA[t]}へ改装`;
}
