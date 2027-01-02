// ストアの殴り込みのタブ（v0.13.1 IP3。ユーザーの要望「軽巡、重巡、戦艦、水上機母艦にも強化要素を各２つ用意してください…またこれに伴い殴り込みのストアのUIを凄腕のゲームクリエイターとして改修してください」・
// 「友軍艦をストアで育てていく体験」・ユーザーの決め U-A22・U-A23＝強化は艦級ごと）の見せ方の色と秒と、強化の日本語の語。v0.13.8 で母港の画面に作り直した＝置き方は config/store-port-config
// （前の画面の格子・艦級のタブ・頁の枠・2 行の置き方はやめた）。v0.13.9（ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるように」）: 強化の札 5 枚と、値の語の表（札の 1 行・説明の列の数の名）。
// ゲームの強さの値ではない（値と値段は data/store.json）。英語は i18n/en/store-raid の STORE_RAID_EN。
import { DOCK_CLASS_JA, DOCK_NAME_JA } from './store-dock-config';
import type { TitleSkin } from './title-layout-config';
import type { RaidAllyEffectKind, RaidUpgradeClass } from '../core/raid-allies';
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
  /** 絵に掛ける色: 強化を選んだ時にその艦級でないドックの艦・短い艦の影の下の艦・錠・先の矢印・強化の印の後ろのにじみ（次の改装の艦は味方の青のまま＝琥珀を掛けると青と混じって緑灰になる） */
  dimShip: 0x75808c, underShip: 0x3c4753, lockTint: 0x8fa1b3, arrow: 0x5a6b7c, warmGlow: 0xffb765, coolGlow: 0x4d8ac8,
  /** 強化の札の値の行の字・最大の帯の地 */
  valueText: '#b4c3d2', maxFill: 0x281e08,
  /** 段の印の枠: 次・先 */
  pipNext: 0xe6eef7, pipLater: 0x5a6470,
} as const;
/** 押せる枠の見た目: 絵の上の透明な枠（桟橋・ドック）・改装の道の札（ほか・出撃する艦）・強化の札 */
export const STORE_SKIN_HIT: TitleSkin = { fill: 0x04080f, fillA: 0.001, pressFill: 0xffffff, pressA: 0.12, stroke: 0xffffff, strokeA: 0, selStroke: 0xffffff };
export const STORE_SKIN_PATH: TitleSkin = { ...STORE_SKIN_HIT, stroke: 0xa8cdf0, strokeA: 0.34, selStroke: 0xffc66b };
export const STORE_SKIN_PATH_ON: TitleSkin = { ...STORE_SKIN_PATH, stroke: 0x8fc8ff, strokeA: 0.9 };
export const STORE_SKIN_BAR: TitleSkin = { ...STORE_SKIN_HIT, stroke: 0xa8cdf0, strokeA: 0.36, selStroke: 0xffc66b };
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
/** みな持っている鎖の状態（IP3-4b。札の値段の帯） */
export const STORE_RAID_MAX_JA = '最大';
/** 財布の下: 交換で引いた点・確かめる前の交換の後の点（IP3-4b） */
export const storeRaidSpentJa = (f: string): string => `−${f} 点`;
export const storeRaidAfterJa = (f: string): string => `→ ${f} 点`;
/** ドックの番号の並び（「ドック 1・2」） */
const dockListJa = (docks: readonly number[]): string => `ドック ${docks.join('・')}`;
/** タブの 2 行目（持っている段の数 / 段の数） */
export const storeRaidChipSubJa = (level: number, levels: number): string => `強化 ${level}/${levels}`;
/** 魚雷艇の強化の見出し（v0.14.0。ドックの番号の代わりに、効く艇） */
export const STORE_RAID_PT_JA = '魚雷艇 ・ 全部の隊の艇に効く';
/** 時代の面をまだ勝っていない品（v0.14.0。見えるが交換できない）: 値段の所と見出し・主ボタンの 2 行目 */
export const storeStageLockedJa = (stage: number): string => `${stage} 面クリアで開く`;
export const storeStageNeedsJa = (stage: number): string => `先に ${stage} 面をクリア`;
/** 見出し: 艦の級の名 ・ その艦級がいるドック（いなければ「ドックにいない」・まだ届いていなければ開く条件）。stage は時代の面（0 は止めていない） */
export function storeRaidHeaderJa(t: RaidUpgradeClass, open: boolean, docks: readonly number[], stage = 0): string {
  if (stage > 0) return `${t === 'pt' ? '魚雷艇' : DOCK_CLASS_JA[t]} ・ ${storeStageLockedJa(stage)}`;
  if (t === 'pt') return STORE_RAID_PT_JA;
  const ship = STORE_RAID_SHIP_JA[t];
  if (!open) return t === 'dd' ? `${ship} ・ ドックへ配備で開く` : `${ship} ・ ${DOCK_CLASS_JA[t]}へ改装で開く`;
  return docks.length === 0 ? `${ship} ・ ドックにいない` : `${ship} ・ ${dockListJa(docks)}`;
}
/** 強化の名（効きの形ごと。札と説明の列で同じ＝日本語は短い） */
export const STORE_TRACK_JA: Readonly<Record<RaidAllyEffectKind, string>> = {
  ally_torpedo_range: '遠距離雷撃', ally_hull_factor: '応急修理', ally_gun_rate: '速射', ally_gun_damage: '超重量弾', ally_gun_dispersion: '射撃レーダー', ally_black_cats: '搭載機数',
  // v0.13.9 の追加装備
  ally_sonar: '水中聴音', ally_cic: 'CIC 戦闘指揮所', ally_warhead: '大型弾頭',
  ally_flashless: '無閃光火薬', ally_star_shell: '星弾', ally_gun_reach: 'Mk 8 レーダー',
  ally_ready_ammo: '即応弾', ally_pump: '排水ポンプ', ally_ship_aa: 'VT 信管',
  ally_torpedo_hits: '水中防御', ally_second_battery: '両用砲指揮装置', ally_power: '応急電源',
  ally_cat_radar: '対水上レーダー', ally_cat_call: '魚雷艇の誘導', ally_cat_bomb: '1,000ポンド爆弾',
  // v0.14.0 の魚雷艇（任務の装備とは別の品）
  pt_engine: '機関の整備', pt_smoke: '大型煙幕', pt_torpedo: 'Mk 13 魚雷', pt_hull: '船体の補強', pt_rocket: 'ロケット弾',
};
/**
 * 強化の値の語: 札の 1 行の頭と尾（「散布 160→136 m」。頭は値との間の空白まで持つ）と、説明の列の数の名と単位。
 * 3 つ目は札が広い時だけの長い頭（短い頭だけでは誰の・何の数かが分からない物。単位まで入る時だけ使う）
 */
export interface StoreTrackWords {
  readonly card: readonly [head: string, tail: string, wide?: string];
  readonly stat: readonly [label: string, unit: string];
}
export const STORE_TRACK_WORDS_JA: Readonly<Record<RaidAllyEffectKind, StoreTrackWords>> = {
  ally_torpedo_range: { card: ['雷撃 ', ' m'], stat: ['雷撃', 'm'] },
  ally_hull_factor: { card: ['船体 ', ''], stat: ['船体', ''] },
  ally_gun_rate: { card: ['毎分 ', ' 発/門'], stat: ['毎分', '発/門'] },
  ally_gun_damage: { card: ['威力 ', ''], stat: ['威力', ''] },
  ally_gun_dispersion: { card: ['散布 ', ' m'], stat: ['散布', 'm'] },
  ally_black_cats: { card: ['搭載 ', ' 機'], stat: ['搭載', '機'] },
  ally_sonar: { card: ['探知 ', ' m'], stat: ['魚雷を聞きつける距離', 'm'] },
  ally_cic: { card: ['散布 ', ' m'], stat: ['5 インチ砲の散布', 'm'] },
  ally_warhead: { card: ['1 本＝', ' 本ぶん'], stat: ['命中 1 本の数え方', '本ぶん'] },
  ally_flashless: { card: ['被弾 ', ' %'], stat: ['受ける敵弾', '%'] },
  ally_star_shell: { card: ['散布 ', ' %', '友軍の散布 '], stat: ['照らした艦への散布', '%'] },
  ally_gun_reach: { card: ['射程 ', ' m'], stat: ['6 インチ砲の射程', 'm'] },
  ally_ready_ammo: { card: ['毎分 ', ' 発/門'], stat: ['5 インチ砲 毎分', '発/門'] },
  ally_pump: { card: ['回復 ', ' %/分'], stat: ['1 分に直る船体', '%'] },
  ally_ship_aa: { card: ['対空 ', ' m'], stat: ['水上機を撃つ距離', 'm'] },
  ally_torpedo_hits: { card: ['耐雷 ', ' 本'], stat: ['沈むまでの九三式', '本'] },
  ally_second_battery: { card: ['別の的へ ', ' 基'], stat: ['別の的を撃つ両用砲', '基'] },
  ally_power: { card: ['大破でも砲 ', ' %'], stat: ['大破した時の砲の速さ', '%'] },
  ally_cat_radar: { card: ['発進 ', ' 秒'], stat: ['開戦から発進まで', '秒'] },
  ally_cat_call: { card: ['照明 ', ' 秒ごと', '旗艦照明 '], stat: ['旗艦を照らす間隔', '秒'] },
  ally_cat_bomb: { card: ['威力 ', ''], stat: ['爆弾の威力', ''] },
  pt_engine: { card: ['最大 ', ' kt', '最大速力 '], stat: ['最大速力', 'kt'] },
  pt_smoke: { card: ['煙幕 ', ' 秒'], stat: ['煙幕を張る時間', '秒'] },
  pt_torpedo: { card: ['雷速 ', ' kt'], stat: ['雷速', 'kt'] },
  pt_hull: { card: ['船体 ', ''], stat: ['船体', ''] },
  pt_rocket: { card: ['斉射 ', ' 回', '一晩の斉射 '], stat: ['隊ごとの一晩の斉射', '回'] },
};
/** 説明の列の 2 つ目の数の名と単位（config/raid-class-upgrades の raidUpgradeSecondBase・Value がある形だけ） */
export type StoreTrackSecondKind = 'ally_cic' | 'ally_power' | 'ally_cat_radar' | 'ally_hull_factor' | 'pt_smoke' | 'pt_rocket';
export const STORE_TRACK_SECOND_JA: Readonly<Record<StoreTrackSecondKind, readonly [label: string, unit: string]>> = {
  ally_cic: ['魚雷の間隔', '度'], ally_power: ['大破した時の速力', '%'], ally_cat_radar: ['速さ', 'kt'], ally_hull_factor: ['沈むまでの九三式', '本'],
  pt_smoke: ['次に張れるまで', '秒'], pt_rocket: ['敵の砲が止まる', '秒'],
};
/** 応急修理の説明「九三式は今と同じく 3 本で沈む」の本数を、いま持っている水中防御の本数に直す（v0.13.9。data の字は買っていない夜の本数） */
export const storeRepairSinkJa = (text: string, hits: number): string => text.replace(/(九三式は今と同じく )\d+(?= 本で沈む)/, `$1${hits}`);
/**
 * 札の値の行の候補（長い順。画面が入る 1 つ目を出す）: （長い名 今→次 単位 ／）名 今→次 単位 ／ 名 今→次 ／ 今→次 単位 ／ 今→次。矢印の両側に空白は入れない。
 * みな持っていれば今の値だけ（「最大」は値段の帯）・買うまで無い働き（now が null）は次の段の値だけ
 */
export function storeTrackLines([head, tail, wide]: StoreTrackWords['card'], now: string | null, next: string | null): string[] {
  const v = next === null ? (now ?? '') : now === null ? next : `${now}→${next}`;
  const short = [`${head}${v}${tail}`, `${head}${v}`, `${v}${tail}`, v];
  return wide === undefined ? short : [`${wide}${v}${tail}`, ...short];
}
/** まだ届いていない艦級の主ボタンの題（IP3-4b: 押すとその艦級へ進むドックを選ぶ） */
export const storeTrackGotoJa = (n: number): string => `${DOCK_NAME_JA(n)}へ`;
/** まだ届いていない艦級の主ボタンの 2 行目（駆逐艦は第 1 ドックの配備・ほかはその艦級への改装） */
export function storeTrackNeedsJa(t: RaidTierId): string {
  return t === 'dd' ? `先に${DOCK_NAME_JA(1)}を配備` : `先に${DOCK_CLASS_JA[t]}へ改装`;
}
