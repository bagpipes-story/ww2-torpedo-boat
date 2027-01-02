// ストアの画面（scenes/store-scene）の 1 枚ずつの中身と主ボタン（v0.10.2）: タブ「艇の装備」（任務の装備とご褒美＝v0.9 の品の表 items）と「殴り込みの味方」（別の表 allies。
// config/raid-store-data）を同じ形の札にする（題・2 行目・右の状態・説明・効く任務／使う所・主ボタン）。v0.9 の画面の主ボタンの決め（scenes/store-scene の resetAction）をここへ移した
// （艇の装備の文と規則は v0.9.2 と同じ）。Phaser も DOM を読む config も使わない（文と状態を組むだけ。tests/store-tabs が node で読める）。数は data から（直書きしない）。
// v0.10.3（ユーザーの決め U-A9）: 駆逐艦の補強（kind upgrade）の札＝2 行目は効き（撃つ距離・船体）・使う所は「駆逐艦を出す夜」・交換済みの 2 行目は「持っていればいつも効く」。
// v0.10.3 IP1（隊が第 8 隊まで＝味方は 12 品）: 殴り込みのタブの札は種類ごとに次の品 1 枚（core/raid-allies の raidAllyCards。隊 → 駆逐艦 → 補強 2 つの 4 枚＝96 px の 2 段）。
// v0.13.0 IP1: 応急修理は Lv1〜Lv5 の段の鎖＝札は次の段 1 枚（4 枚のまま）。船体の 2 行目は倍率を 2 桁まで・船体を四捨五入（×3.38（300 → 1,013））。
// v0.13.1 S1（ユーザーの要望「4隻を1隻ずつスロットで管理…スロットの見た目はドック風に」）: 殴り込みのタブは 札 3 枚（隊・遠距離雷撃・応急修理）＋ ドック 4 つ（駆逐艦 1〜4 番艦＝第 1〜4 ドック。
//   dock に番号）。ドックの状態は 配備済み／第 N ドックの後／値段、主ボタンは 配備する（2 回押し）／配備済み。
// v0.13.1 S2（ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」）: 配備したドックの札の品は次の改装（id・値段・ally）で、重巡のドックは
//   もう一方の最終段を alt に持つ（v0.13.7 から主ボタンは 1 つで、改装の道の札で選ぶ）。状態は 改装 N 点／改装済み。
// v0.13.1 IP3-4（ユーザーの決め U-A22・U-A23・ストアの UI の改修）: 殴り込みのタブは 隊の札 1 枚 ＋ 強化の行 25 枚（艦級 5 × 鎖 5。v0.14.0 から 30 枚。v0.13.9 の追加装備までは 2 本で 10 枚。ui/store-track-entries。track を持つ）＋ ドック 4 つの 30 枚（並びは固定）。
//   強化の行は届いていない艦級なら「未到達」で交換できない（主ボタンは「先に軽巡へ改装」）。ドックの数と働き（船体は強化込み）は説明の列（ui/store-raid-info）が組む。
// v0.13.9: 札の 2 行目 subJa は札の値の行の一番長い形（矢印の両側に空白なし・「最大」は値段の帯）。今と次の値の字は track が持つ（狭い札は短い形を選ぶ＝ui/store-raid-parts）。
// v0.13.1 IP3-4b: 足りない値段は poor（v0.13.7 から赤でなく灰と割合の帯で見せる）・みな持っている鎖は max（金の「最大」）・まだ届いていない艦級の行は値段を灰で、主ボタンは「第 N ドックへ」（goto＝その艦級へ進むドックを選ぶ）。
// v0.13.1 IP4-1（ユーザーの要望「購入済みの艦種を選んだ場合はその艦種にチェンジできるように」）: ドックの札は出撃する艦 fit と替えられる艦 fits を持つ。ドックの絵は fit、
//   状態・主ボタンは ship（持っている一番上＝進み）。替える主ボタンは storeDockSwitchAction（act switch）。
// v0.14.0: 強化の行は魚雷艇の 5 本も（30 枚＝全部で 35 枚）・時代の面をまだ勝っていない行は見えるが交換できない（「30 面クリアで開く」。cleared＝勝った一番先の面を札が持つ）。
// v0.13.7: 画面が作り直され、効きの数・効く任務・段の並びは絵と数の升で見せる＝札の 2 行目は強化（今 → 次）とご褒美の条件だけ、使う所は隊だけ、ドックの説明は未配備だけが持つ（使わない文は作らない）。
import type { GameData } from '../config/game-data';
import { getRaidRules } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { getStoreCatalogue } from '../config/store-data';
import {
  STORE_ALLY_OWNED_JA, STORE_ALLY_OWNED_SUB_JA, STORE_BUY_JA, STORE_EQUIP_JA, STORE_SQUAD_WHERE_JA, STORE_UNEQUIP_JA, STORE_UPGRADE_OWNED_SUB_JA,
} from '../config/store-layout-config';
import { STORE_REWARD_ACTION_JA, storeRewardJa, storeRewardProgressJa } from '../config/trophy-config';
import { STORE_RAID_MAX_JA, storeStageLockedJa, storeStageNeedsJa, storeTrackGotoJa, storeTrackNeedsJa } from '../config/store-raid-config';
import {
  DOCK_CLASS_JA, DOCK_DEPLOY_JA, DOCK_DEPLOYED_JA, DOCK_NAME_JA, DOCK_OWNED_SUB_JA, DOCK_REFITTED_JA, dockRefitStateJa, dockRefitTitleJa, dockSwitchSubJa, dockSwitchTitleJa,
} from '../config/store-dock-config';
import { raidAllyCards, raidAllyLocked, type RaidAlly, type RaidUpgradeClass } from '../core/raid-allies';
import { raidDocksOfStore, type RaidDock, type RaidDockClass } from '../core/raid-docks';
import type { RaidEraId } from '../core/raid-eras';
import { RAID_TIER_IDS, type RaidTierId } from '../core/raid-refit';
import type { StoreItem, StoreState } from '../core/store';
import type { RaidTrackGate } from '../core/raid-upgrade-tracks';
import { formatPoints, storeCardState, type StoreCardTone } from './store-texts';
import { storeTrackEntries } from './store-track-entries';

/** タブ（殴り込みが開いていなければ gear だけ） */
export type StoreTab = 'gear' | 'ally';
export const STORE_TABS: readonly StoreTab[] = ['gear', 'ally'];

/** 札の 1 枚（艇の装備は item、殴り込みの味方は ally を持つ） */
export interface StoreEntry {
  readonly id: string;
  readonly nameJa: string;
  /** 強化の「今 → 次」・ご褒美の条件（ほかは ''） */
  readonly subJa: string;
  /** 説明（配備したドックは ''＝ui/store-raid-info が働きを出す） */
  readonly descJa: string;
  /** 隊の使う所（ほかは ''） */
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
  /** v0.14.0: 勝った一番先の面（札を組んだ時の値。交換の規則へそのまま渡す） */
  readonly cleared: number;
}

/**
 * 強化の行の鎖（v0.13.1 IP3-4）: 艦級・艦級の中の並び（0 特別の強化・1 応急修理・2〜4 追加装備＝v0.13.9）・持っている段・段の数・その艦級へ届いたか・その艦級の艦がいるドック・
 * その艦級へ進むドック（IP3-4b。まだ届いていない時の主ボタン「第 N ドックへ」。進めなければ 0＝core/raid-upgrade-tracks の raidTierPathDock）。
 * v0.14.0: cls は魚雷艇 pt も（ドックは空・進むドックは 0＝いつでも開いている）・era は時代・gate は止めている物（'class' 艦級へ届いていない・'stage' unlockStage の面をまだ勝っていない）
 */
export interface StoreTrack {
  readonly cls: RaidUpgradeClass;
  readonly era: RaidEraId;
  readonly slot: number;
  readonly level: number;
  readonly levels: number;
  readonly open: boolean;
  readonly gate: RaidTrackGate;
  readonly unlockStage: number;
  readonly docks: readonly number[];
  readonly via: number;
  /** 今の値と次の段の値の字（言語に依らない。v0.13.9）。買うまで無い働きは now が null・みな持っていれば next が null */
  readonly now: string | null;
  readonly next: string | null;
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

/** タブの札（艇の装備は表の順の 9 品。殴り込みの味方は 隊の次の品 1 枚・強化の行 30 枚・ドック 4 つ＝v0.14.0）。off は保存の off（IP4-1。ドックの出撃する艦）・cleared は勝った一番先の面（渡さなければ 0＝後の時代は開いていない） */
export function storeEntriesOf(data: GameData, tab: StoreTab, owned: readonly string[] = [], off: readonly string[] = [], cleared = 0): StoreEntry[] {
  if (tab === 'gear') {
    const cat = getStoreCatalogue(data);
    return cat.items.map((it) => ({
      id: it.id, nameJa: it.nameJa, subJa: it.reward ? storeRewardJa(cat.openMissionIds.length) : '', descJa: it.descJa, whereJa: '', price: it.price, item: it, ally: null, requiresNameJa: '', dock: 0, requiresDock: 0,
      ship: null, alt: null, track: null, fit: null, fits: [], cleared,
    }));
  }
  const allies = getRaidAllyCatalogue(data).allies;
  const r = getRaidRules(data);
  const squad = raidAllyCards(owned, allies)
    .filter((a) => a.kind === 'squad') // v0.13.1 S1: 駆逐艦はドックへ。v0.13.1 IP3-4: 補強は強化の行へ
    .map((a): StoreEntry => {
      const req = a.requires === null ? undefined : allies.find((x) => x.id === a.requires);
      const reqName = req ? req.nameJa : '';
      return { id: a.id, nameJa: a.nameJa, subJa: '', descJa: a.descJa, whereJa: STORE_SQUAD_WHERE_JA, price: a.price, item: null, ally: a, requiresNameJa: reqName, dock: 0, requiresDock: 0, ship: null, alt: null, track: null, fit: null, fits: [], cleared };
    });
  const ds = raidDocksOfStore(owned, allies, off);
  const docks = ds.map((d): StoreEntry => {
    const it = dockItemOf(d, owned, allies);
    return {
      id: it.id, nameJa: DOCK_NAME_JA(d.n), subJa: '', descJa: d.ship ? '' : d.item.descJa, whereJa: '', price: it.price, item: null, ally: it, requiresNameJa: d.n > 1 && !d.ship ? DOCK_NAME_JA(d.n - 1) : '', dock: d.n,
      requiresDock: d.n > 1 && !d.ship ? d.n - 1 : 0, ship: d.ship, alt: d.next[1] ?? null, track: null, fit: d.fit, fits: d.fits, cleared,
    };
  });
  return [...squad, ...storeTrackEntries(data, r, owned, allies, ds, cleared), ...docks];
}

/** ドックの札の品（v0.13.1 S2）: 未配備は駆逐艦の品・配備して次の改装があればその品（重巡は戦艦）・最終段は持っている最終段の改装 */
export function dockItemOf(d: RaidDock, owned: readonly string[], allies: readonly RaidAlly[]): RaidAlly {
  if (!d.ship) return d.item;
  if (d.next.length > 0) return d.next[0]!;
  if (d.ship === 'dd') return d.item;
  return allies.find((a) => a.kind === 'refit' && a.dock === d.n && a.tier === d.ship && owned.includes(a.id)) ?? d.item;
}

/** 右の状態: 艇の装備は v0.9 のまま（core の storeCardState）。味方は 持っている／前の品の後／値段（足りなければ short） */
export function storeEntryState(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }): { text: string; tone: StoreCardTone } {
  if (e.item) return storeCardState(s, e.item, progress);
  const a = e.ally!;
  // v0.13.1 S2: 配備したドックは 改装済み（最終段）か 改装 N 点（足りなければ short）
  if (e.ship === 'bb' || e.ship === 'av') return { text: DOCK_REFITTED_JA, tone: 'on' };
  if (e.ship !== null && a.kind === 'refit') return { text: dockRefitStateJa(formatPoints(a.price)), tone: storeRefitTone(s, e, a) };
  if (e.track && e.track.level === e.track.levels) return { text: STORE_RAID_MAX_JA, tone: 'max' }; // IP3-4b: みな持っている鎖は金の「最大」
  if (s.owned.includes(a.id)) return { text: e.dock > 0 ? DOCK_DEPLOYED_JA : STORE_ALLY_OWNED_JA, tone: 'on' };
  if (e.track?.gate === 'stage') return { text: storeStageLockedJa(e.track.unlockStage), tone: 'short' }; // v0.14.0: 時代の面をまだ勝っていない
  if (raidAllyLocked(s.owned, a, e.cleared)) return { text: `${e.requiresNameJa}の後`, tone: 'short' };
  if (e.track && !e.track.open) return { text: `${formatPoints(a.price)} 点`, tone: 'short' }; // v0.13.1 IP3-4b: まだ届いていない艦級は値段を灰で（先の計画が立つ）
  return { text: `${formatPoints(a.price)} 点`, tone: s.points >= a.price ? 'price' : 'poor' }; // 足りない値段（short は「前の品の後」「まだ届いていない」）
}

/**
 * 配備したドックの改装の値段の色（IP3-4c）: どちらかの改装が今の点で交換できれば値段の色・どちらも足りなければ poor（重巡のドックは 2 つ目＝水上機母艦の改装も見る）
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
  if (e.track?.gate === 'stage') return { title: buy, sub: storeStageNeedsJa(e.track.unlockStage), enabled: false, act: 'none' }; // v0.14.0: 面を勝つまで交換できない（ドックへも進まない）
  // v0.13.1 IP3-4b: まだ届いていない艦級の行は、その艦級へ進むドックを選ぶ（押すとそのドックの配備・改装の主ボタン）。魚雷艇はいつでも開いている
  const cls = e.track && e.track.cls !== 'pt' ? e.track.cls : null;
  if (e.track && cls && e.track.via > 0 && (!e.track.open || raidAllyLocked(s.owned, e.ally!, e.cleared))) return { title: storeTrackGotoJa(e.track.via), sub: storeTrackNeedsJa(cls), enabled: true, act: 'goto', dock: e.track.via };
  if (e.ally && raidAllyLocked(s.owned, e.ally, e.cleared)) return { title: buy, sub: e.requiresDock > 0 ? `先に${e.requiresNameJa}を配備` : `先に${e.requiresNameJa}を交換`, enabled: false, act: 'none' };
  if (e.track && cls && !e.track.open) return { title: buy, sub: storeTrackNeedsJa(cls), enabled: false, act: 'none' }; // v0.13.1 IP3-4: その艦級へ改装すると開く（進めるドックが無い時）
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
  if (s.owned.includes(e.id) || raidAllyLocked(s.owned, a, e.cleared) || (e.track && !e.track.open)) return false;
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
