// ストアの画面（scenes/store-scene）の 1 枚ずつの中身と主ボタン（v0.10.2）: タブ「艇の装備」（任務の装備とご褒美＝v0.9 の品の表 items）と「殴り込みの味方」（別の表 allies。
// config/raid-store-data）を同じ形の札にする（題・2 行目・右の状態・説明・効く任務／使う所・主ボタン）。v0.9 の画面の主ボタンの決め（scenes/store-scene の resetAction）をここへ移した
// （艇の装備の文と規則は v0.9.2 と同じ）。Phaser も DOM を読む config も使わない（文と状態を組むだけ。tests/store-tabs が node で読める）。数は data から（直書きしない）。
// v0.10.3（ユーザーの決め U-A9）: 駆逐艦の補強（kind upgrade）の札＝2 行目は効き（撃つ距離・船体）・使う所は「駆逐艦を出す夜」・交換済みの 2 行目は「持っていればいつも効く」。
// v0.10.3 IP1（隊が第 8 隊まで＝味方は 12 品）: 殴り込みのタブの札は種類ごとに次の品 1 枚（core/raid-allies の raidAllyCards。隊 → 駆逐艦 → 補強 2 つの 4 枚＝96 px の 2 段）。
// v0.13.0 IP1: 応急修理は Lv1〜Lv5 の段の鎖＝札は次の段 1 枚（4 枚のまま）。船体の 2 行目は倍率を 2 桁まで・船体を四捨五入（×3.38（300 → 1,013））。
// v0.13.1 S1（ユーザーの要望「4隻を1隻ずつスロットで管理…スロットの見た目はドック風に」）: 殴り込みのタブは 札 3 枚（隊・遠距離雷撃・応急修理）＋ ドック 4 つ（駆逐艦 1〜4 番艦＝第 1〜4 ドック。
//   dock に番号）。ドックの状態は 配備済み／第 N ドックの後／値段、主ボタンは 配備する（2 回押し）／配備済み。
// v0.13.1 S2（ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」）: 配備したドックの札の品は次の改装（id・値段・ally）で、重巡のドックは
//   もう一方の最終段を alt に持つ（主ボタンが 2 つ＝戦艦へ改装・水上機母艦へ改装）。状態は 改装 N 点／改装済み、説明は今の艦の値と働き＋次の改装の行。
// v0.13.1 IP3-4（ユーザーの決め U-A22・U-A23・ストアの UI の改修）: 殴り込みのタブは 隊の札 1 枚 ＋ 強化の行 10 枚（艦級 5 × 鎖 2。ui/store-track-entries。track を持つ）＋ ドック 4 つの 15 枚（並びは固定）。
//   強化の行は届いていない艦級なら「未到達」で交換できない（主ボタンは「先に軽巡へ改装」）。ドックの説明の船体と機の数は艦級の強化込み（config/raid-class-upgrades の raidStoreShipStats）。
// v0.13.1 IP3-4b: 足りない値段は poor（赤）・みな持っている鎖は max（金の「最大」）・まだ届いていない艦級の行は値段を灰で、主ボタンは「第 N ドックへ」（goto＝その艦級へ進むドックを選ぶ）。
// v0.13.1 IP4-1（ユーザーの要望「購入済みの艦種を選んだ場合はその艦種にチェンジできるように」）: ドックの札は出撃する艦 fit と替えられる艦 fits を持つ。説明の 1 行目（値と働き）と
//   ドックの絵は fit、状態・主ボタン・次の改装の行は ship（持っている一番上＝進み）。替えられる艦が 2 つ以上なら説明の 2 行目はその並び。替える主ボタンは storeDockSwitchAction（act switch）。
import type { GameData } from '../config/game-data';
import { raidStoreShipStats } from '../config/raid-class-upgrades';
import { getRaidRules } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { getStoreCatalogue } from '../config/store-data';
import {
  STORE_ALLY_HAVE_JA, STORE_ALLY_OWNED_JA, STORE_ALLY_OWNED_SUB_JA, STORE_BUY_JA, STORE_EQUIP_JA, STORE_UNEQUIP_JA, STORE_UPGRADE_OWNED_SUB_JA,
} from '../config/store-layout-config';
import { STORE_REWARD_ACTION_JA, storeRewardProgressJa } from '../config/trophy-config';
import { STORE_RAID_MAX_JA, storeTrackGotoJa, storeTrackNeedsJa } from '../config/store-raid-config';
import {
  DOCK_CLASS_FULL_JA, DOCK_CLASS_JA, DOCK_DEPLOY_JA, DOCK_DEPLOYED_JA, DOCK_NAME_JA, DOCK_NEXT_JA, DOCK_OWNED_SUB_JA, DOCK_REFITTED_JA, DOCK_ROLE_JA, DOCK_WHERE_JA, dockDeployedDescJa, dockFitsWhereJa, dockRefitStateJa,
  dockRefitTitleJa, dockStatsJa, dockSwitchSubJa, dockSwitchTitleJa,
} from '../config/store-dock-config';
import { raidAllyCards, raidAllyLocked, type RaidAlly } from '../core/raid-allies';
import { raidDocksOfStore, type RaidDock, type RaidDockClass } from '../core/raid-docks';
import type { RaidRules } from '../core/raid-data';
import { RAID_TIER_IDS, raidTierTorpedoes, type RaidTierId } from '../core/raid-refit';
import type { StoreItem, StoreState } from '../core/store';
import { formatPoints, storeCardState, storeCardSubJa, storeItemMissionsJa, type StoreCardTone } from './store-texts';
import { storeTrackEntries } from './store-track-entries';

/** タブ（殴り込みが開いていなければ gear だけ） */
export type StoreTab = 'gear' | 'ally';
export const STORE_TABS: readonly StoreTab[] = ['gear', 'ally'];

/** 札の 1 枚（艇の装備は item、殴り込みの味方は ally を持つ） */
export interface StoreEntry {
  readonly id: string;
  readonly nameJa: string;
  readonly subJa: string;
  readonly descJa: string;
  /** 説明の 2 行目（艇の装備「効く任務: us_02・us_04」・味方「使う所: …」） */
  readonly whereJa: string;
  readonly price: number;
  readonly item: StoreItem | null;
  readonly ally: RaidAlly | null;
  /** 前の品の名（味方で前の品がある時だけ。ほかは ''） */
  readonly requiresNameJa: string;
  /** v0.13.1 S1: ドックの番号（1 から。ドックでない札は 0）と、前の品がドックならその番号（補強の前の品の駆逐艦 1 番艦＝第 1 ドック。ほかは 0） */
  readonly dock: number;
  readonly requiresDock: number;
  /** v0.13.1 S2: ドックの今の艦の級（ドックでない札と未配備は null）と、もう一方の最終段の改装（重巡のドックの水上機母艦。ほかは null） */
  readonly ship: RaidDockClass | null;
  readonly alt: RaidAlly | null;
  /** v0.13.1 IP4-1: ドックの出撃する艦の級（core/raid-docks の fit。ドックでない札と未配備は null）と替えられる艦の級（fits。ほかは空） */
  readonly fit: RaidDockClass | null;
  readonly fits: readonly RaidDockClass[];
  /** v0.13.1 IP3-4: 強化の行（艦級の鎖。ほかの札とドックは null） */
  readonly track: StoreTrack | null;
}

/**
 * 強化の行の鎖（v0.13.1 IP3-4）: 艦級・艦級の中の並び（0 特別の強化・1 応急修理）・持っている段・段の数・その艦級へ届いたか・その艦級の艦がいるドック・
 * その艦級へ進むドック（IP3-4b。まだ届いていない時の主ボタン「第 N ドックへ」。進めなければ 0＝core/raid-upgrade-tracks の raidTierPathDock）
 */
export interface StoreTrack {
  readonly tier: RaidTierId;
  readonly slot: 0 | 1;
  readonly level: number;
  readonly levels: number;
  readonly open: boolean;
  readonly docks: readonly number[];
  readonly via: number;
}

/**
 * 主ボタンの中身（act: buy＝2 回押しで交換・toggle＝装着の入り切り・none＝押せない・goto＝ドック dock を選ぶ〔IP3-4b。まだ届いていない艦級の強化の行〕・
 * switch＝ドック dock の艦を tier へ替える〔IP4-1。1 回押し・無料〕）
 */
export interface StoreEntryAction {
  readonly title: string;
  readonly sub: string;
  readonly enabled: boolean;
  readonly act: 'buy' | 'toggle' | 'none' | 'goto' | 'switch';
  readonly dock?: number;
  readonly tier?: RaidTierId;
}

/** 味方の札の 2 行目（data から）: 隊「魚雷艇 3 隻 ・ 2 隊まで出せる」（自動で動くことは説明に。右の状態と並べて収まる長さ）。v0.13.1 IP3-4: 補強は強化の行（ui/store-track-entries） */
function allySubJa(r: RaidRules, a: RaidAlly, rank: number): string {
  if (a.kind === 'squad') return `魚雷艇 ${r.player.boatsPerSquad} 隻 ・ ${r.player.squadsStart + rank} 隊まで出せる`;
  return `魚雷 ${r.allies.torpedoes} 本 ・ ${rank} 隻まで出せる`;
}

/** 味方の説明の 2 行目 */
function allyWhereJa(a: RaidAlly): string {
  return a.kind === 'squad' ? '使う所: 殴り込み（編成の画面の隊の数）' : '使う所: 殴り込み（編成の画面の駆逐艦の数）';
}

/** タブの札（艇の装備は表の順の 9 品。殴り込みの味方は 隊の次の品 1 枚・強化の行 10 枚・ドック 4 つ＝v0.13.1 IP3-4）。off は保存の off（IP4-1。ドックの出撃する艦） */
export function storeEntriesOf(data: GameData, tab: StoreTab, owned: readonly string[] = [], off: readonly string[] = []): StoreEntry[] {
  if (tab === 'gear') {
    return getStoreCatalogue(data).items.map((it) => ({
      id: it.id, nameJa: it.nameJa, subJa: storeCardSubJa(data, it), descJa: it.descJa, whereJa: storeItemMissionsJa(data, it), price: it.price, item: it, ally: null, requiresNameJa: '', dock: 0, requiresDock: 0,
      ship: null, alt: null, track: null, fit: null, fits: [],
    }));
  }
  const allies = getRaidAllyCatalogue(data).allies;
  const r = getRaidRules(data);
  const squad = raidAllyCards(owned, allies)
    .filter((a) => a.kind === 'squad') // v0.13.1 S1: 駆逐艦はドックへ。v0.13.1 IP3-4: 補強は強化の行へ
    .map((a): StoreEntry => {
      const rank = allies.filter((x) => x.kind === a.kind).indexOf(a) + 1;
      const req = a.requires === null ? undefined : allies.find((x) => x.id === a.requires);
      const reqName = req ? req.nameJa : '';
      return { id: a.id, nameJa: a.nameJa, subJa: allySubJa(r, a, rank), descJa: a.descJa, whereJa: allyWhereJa(a), price: a.price, item: null, ally: a, requiresNameJa: reqName, dock: 0, requiresDock: 0, ship: null, alt: null, track: null, fit: null, fits: [] };
    });
  const ds = raidDocksOfStore(owned, allies, off);
  const stats = raidStoreShipStats(data, owned, allies, r);
  const docks = ds.map((d): StoreEntry => {
    const it = dockItemOf(d, owned, allies);
    const f = d.fit;
    const desc = d.ship && f ? dockDeployedDescJa(d.n, DOCK_CLASS_FULL_JA[f], dockStatsJa(f, raidTierTorpedoes(r.allies, f), formatPoints(stats.hull[f]), stats.cats), DOCK_ROLE_JA[f], DOCK_NEXT_JA[d.ship]) : d.item.descJa;
    const where = d.fits.length > 1 ? dockFitsWhereJa(d.fits.map((t) => DOCK_CLASS_JA[t])) : DOCK_WHERE_JA;
    return {
      id: it.id, nameJa: DOCK_NAME_JA(d.n), subJa: '', descJa: desc, whereJa: where, price: it.price, item: null, ally: it, requiresNameJa: d.n > 1 && !d.ship ? DOCK_NAME_JA(d.n - 1) : '', dock: d.n,
      requiresDock: d.n > 1 && !d.ship ? d.n - 1 : 0, ship: d.ship, alt: d.next[1] ?? null, track: null, fit: f, fits: d.fits,
    };
  });
  return [...squad, ...storeTrackEntries(data, r, owned, allies, ds), ...docks];
}

/** ドックの札の品（v0.13.1 S2）: 未配備は駆逐艦の品・配備して次の改装があればその品（重巡は戦艦）・最終段は持っている最終段の改装 */
export function dockItemOf(d: RaidDock, owned: readonly string[], allies: readonly RaidAlly[]): RaidAlly {
  if (!d.ship) return d.item;
  if (d.next.length > 0) return d.next[0]!;
  if (d.ship === 'dd') return d.item;
  return allies.find((a) => a.kind === 'refit' && a.dock === d.n && a.tier === d.ship && owned.includes(a.id)) ?? d.item;
}

/** ドックの次の改装の影の段（IP3-4b。未配備は駆逐艦・配備して次の改装があればその段〔重巡は戦艦〕・最終段とドックでない札は null） */
export function storeDockGhostTier(e: StoreEntry): RaidTierId | null {
  if (e.dock === 0 || e.ship === 'bb' || e.ship === 'av') return null;
  return e.ship === null ? 'dd' : e.ally?.kind === 'refit' ? e.ally.tier : null;
}

/** ストアのドックに描く段（今の艦・替えられる艦〔IP4-1〕・次の改装の影。ストアを開く時に 1 回だけ描く＝選んだ時に描かない） */
export function storeDockArtTiers(entries: readonly StoreEntry[]): RaidTierId[] {
  const out: RaidTierId[] = [];
  for (const e of entries) {
    const g = storeDockGhostTier(e);
    if (e.dock > 0) for (const t of e.fits) if (!out.includes(t)) out.push(t);
    if (g !== null && !out.includes(g)) out.push(g);
  }
  return out;
}

/** 右の状態: 艇の装備は v0.9 のまま（core の storeCardState）。味方は 持っている／前の品の後／値段（足りなければ short） */
export function storeEntryState(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }): { text: string; tone: StoreCardTone } {
  if (e.item) return storeCardState(s, e.item, progress);
  const a = e.ally!;
  // v0.13.1 S2: 配備したドックは 改装済み（最終段）か 改装 N 点（足りなければ short）
  if (e.ship === 'bb' || e.ship === 'av') return { text: DOCK_REFITTED_JA, tone: 'on' };
  if (e.ship !== null && a.kind === 'refit') return { text: dockRefitStateJa(formatPoints(a.price)), tone: storeRefitTone(s, e, a) };
  if (e.track && e.track.level === e.track.levels) return { text: STORE_RAID_MAX_JA, tone: 'max' }; // IP3-4b: みな持っている鎖は金の「最大」
  if (s.owned.includes(a.id)) return { text: e.dock > 0 ? DOCK_DEPLOYED_JA : STORE_ALLY_HAVE_JA, tone: 'on' };
  if (raidAllyLocked(s.owned, a)) return { text: `${e.requiresNameJa}の後`, tone: 'short' };
  if (e.track && !e.track.open) return { text: `${formatPoints(a.price)} 点`, tone: 'short' }; // v0.13.1 IP3-4b: まだ届いていない艦級は値段を灰で（先の計画が立つ）
  return { text: `${formatPoints(a.price)} 点`, tone: s.points >= a.price ? 'price' : 'poor' }; // IP3-4b: 足りない値段は赤（灰は「前の品の後」「まだ届いていない」）
}

/**
 * 配備したドックの改装の値段の色（IP3-4c）: どちらかの改装が今の点で交換できれば値段の色・どちらも足りなければ赤（重巡のドックは 2 つ目＝水上機母艦の改装も見る。
 * 戦艦 42,000 が足りなくても水上機母艦 30,000 が交換できる間は赤にしない＝主ボタンの 2 つ目が押せる）
 */
export function storeRefitTone(s: StoreState, e: StoreEntry, a: RaidAlly): StoreCardTone {
  return s.points >= Math.min(a.price, e.alt?.price ?? a.price) ? 'price' : 'poor';
}

/**
 * ドックの艦を替えた後の見せ方（IP4-1。registry の値＝前の艦の級の字。ドックはその長さから縮む・伸びる。「−N 点」は出さない）: 保存できた時だけ前の艦の級・ほかは null
 */
export function storeDockSwitchFx(r: { readonly ok: boolean; readonly saved?: boolean }, from: RaidTierId | null): RaidTierId | null {
  return r.ok && r.saved === true ? from : null;
}

/** ドックの艦を t へ替える主ボタン（IP4-1。「駆逐艦にする」・「第 1 ドック ・ 無料」。1 回押しで替える） */
export function storeDockSwitchAction(e: StoreEntry, t: RaidTierId): StoreEntryAction {
  return { title: dockSwitchTitleJa(DOCK_CLASS_JA[t]), sub: dockSwitchSubJa(e.dock), enabled: true, act: 'switch', dock: e.dock, tier: t };
}

/** 作り直しの後の 1 回の見せ方（IP4-1b）: 引いた点（0 は艦を替えた＝無料）と、ドックの艦がその長さから縮む・伸びる前の艦の級（null は改装の前の段） */
export interface StoreRaidFx {
  readonly price: number;
  readonly from: RaidTierId | null;
}

/**
 * ドックの交換で registry に置く値（IP4-1b。見直し「下げていたドックを改装すると、出ていた艦でなく前の段の長さから伸びた」）: 出撃していた艦（e.fit）があれば {値段, その艦の級}・ほかは値段の数
 */
export function storeRaidFxValue(price: number, e: StoreEntry): number | StoreRaidFx {
  return e.dock > 0 && e.fit !== null ? { price, from: e.fit } : price;
}

/** registry の値を読む（ui/store-raid-panel が作る時に 1 回）: 値段の数・替えた前の艦の級の字・{値段, 艦の級}。知らない値は null（読んで消さない） */
export function storeRaidFxRead(v: unknown): StoreRaidFx | null {
  const tier = (x: unknown): RaidTierId | undefined => RAID_TIER_IDS.find((t) => t === x);
  if (typeof v === 'number') return { price: v, from: null };
  if (typeof v === 'string') return tier(v) === undefined ? null : { price: 0, from: tier(v)! };
  if (typeof v !== 'object' || v === null) return null;
  const o = v as { price?: unknown; from?: unknown };
  return typeof o.price === 'number' && tier(o.from) !== undefined ? { price: o.price, from: tier(o.from)! } : null;
}

/**
 * 交換の後の見せ方の値段（IP3-4b の registry の値。IP3-4c: 味方の品を交換して保存できた時だけ＝保存できなかった交換は何も起きていない〔作り直すと持ち物も財布も前のまま〕ので、
 * 「−N 点」・光・入渠を見せない）。無ければ null
 */
export function storeRaidFxPrice(r: { readonly ok: boolean; readonly saved?: boolean }, e: StoreEntry, price: number): number | null {
  return r.ok && r.saved === true && e.ally !== null ? price : null;
}

/**
 * 主ボタン: 艇の装備は v0.9 の画面と同じ（持っていれば 外す ⇄ 装着する・まだのご褒美は「ご褒美」と進み・ほかは交換する）。
 * 味方は 持っていれば「交換済み」（押せない）・前の品がまだなら「交換する」で押せず「先に〜を交換」・ほかは交換する（足りなければ押せず「あと N 点」）
 */
export function storeEntryAction(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }): StoreEntryAction {
  const owned = s.owned.includes(e.id);
  if (e.item && owned) {
    const on = !s.off.includes(e.id);
    return { title: on ? STORE_UNEQUIP_JA : STORE_EQUIP_JA, sub: on ? '今は装着中' : '今は外している', enabled: true, act: 'toggle' };
  }
  if (e.item?.reward) return { title: STORE_REWARD_ACTION_JA, sub: storeRewardProgressJa(progress.done, progress.total), enabled: false, act: 'none' };
  if (e.dock > 0 && (e.ship === 'bb' || e.ship === 'av')) return { title: DOCK_REFITTED_JA, sub: DOCK_OWNED_SUB_JA, enabled: false, act: 'none' };
  if (e.dock > 0 && e.ship !== null && e.ally?.kind === 'refit') return storeRefitAction(s, e.ally);
  if (e.dock > 0 && owned) return { title: DOCK_DEPLOYED_JA, sub: DOCK_OWNED_SUB_JA, enabled: false, act: 'none' };
  if (e.ally && owned) return { title: STORE_ALLY_OWNED_JA, sub: e.ally.kind === 'upgrade' ? STORE_UPGRADE_OWNED_SUB_JA : STORE_ALLY_OWNED_SUB_JA, enabled: false, act: 'none' };
  const buy = e.dock > 0 ? DOCK_DEPLOY_JA : STORE_BUY_JA;
  // v0.13.1 IP3-4b: まだ届いていない艦級の行は、その艦級へ進むドックを選ぶ（押すとそのドックの配備・改装の主ボタン）
  if (e.track && e.track.via > 0 && (!e.track.open || raidAllyLocked(s.owned, e.ally!))) return { title: storeTrackGotoJa(e.track.via), sub: storeTrackNeedsJa(e.track.tier), enabled: true, act: 'goto', dock: e.track.via };
  if (e.ally && raidAllyLocked(s.owned, e.ally)) return { title: buy, sub: e.requiresDock > 0 ? `先に${e.requiresNameJa}を配備` : `先に${e.requiresNameJa}を交換`, enabled: false, act: 'none' };
  if (e.track && !e.track.open) return { title: buy, sub: storeTrackNeedsJa(e.track.tier), enabled: false, act: 'none' }; // v0.13.1 IP3-4: その艦級へ改装すると開く（進めるドックが無い時）
  const short = e.price - s.points;
  return { title: buy, sub: short > 0 ? `あと ${formatPoints(short)} 点` : `${formatPoints(e.price)} 点`, enabled: short <= 0, act: short <= 0 ? 'buy' : 'none' };
}

/**
 * 今「交換する」が押せるか（IP3-4b。艦級のタブの点。言語に依らない bool だけ＝storeEntryAction の act が buy か、重巡のドックの 2 つ目の改装が buy かと同じ規則。
 * tests/store-raid-panel が乱数の持ち物で結ぶ）。艇の装備は見ない（false）
 */
export function storeEntryBuyable(s: StoreState, e: StoreEntry): boolean {
  const a = e.ally;
  if (!a || e.ship === 'bb' || e.ship === 'av') return false;
  if (e.alt && s.points >= e.alt.price) return true;
  if (e.dock > 0 && e.ship !== null && a.kind === 'refit') return s.points >= a.price;
  if (s.owned.includes(e.id) || raidAllyLocked(s.owned, a) || (e.track && !e.track.open)) return false;
  return s.points >= e.price;
}

/** 改装の主ボタン（v0.13.1 S2。「軽巡へ改装」・値段か「あと N 点」。重巡のドックの 2 つ目のボタン＝水上機母艦へ改装 も同じ形） */
export function storeRefitAction(s: StoreState, a: RaidAlly): StoreEntryAction {
  const title = dockRefitTitleJa(DOCK_CLASS_JA[a.tier ?? 'dd']);
  const short = a.price - s.points;
  return { title, sub: short > 0 ? `あと ${formatPoints(short)} 点` : `${formatPoints(a.price)} 点`, enabled: short <= 0, act: short <= 0 ? 'buy' : 'none' };
}

/** 殴り込みの味方のタブの左下の一言（data の raid_points から。2 行目は保存の場所＝艇の装備と同じ） */
export function storeAllyHintJa(data: GameData): string {
  const p = getRaidAllyCatalogue(data).points;
  return `殴り込みの夜も点が貯まる（命中 ${formatPoints(p.hit)}・護衛の撃沈 ${formatPoints(p.escortSunk)}・勝利 ${formatPoints(p.win)}）\n点と味方はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）`;
}
