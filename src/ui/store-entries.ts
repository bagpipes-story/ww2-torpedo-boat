// ストアの画面（scenes/store-scene）の 1 枚ずつの中身と主ボタン（v0.10.2）: タブ「艇の装備」（任務の装備とご褒美＝v0.9 の品の表 items）と「殴り込みの味方」（別の表 allies。
// config/raid-store-data）を同じ形の札にする（題・2 行目・右の状態・説明・効く任務／使う所・主ボタン）。v0.9 の画面の主ボタンの決め（scenes/store-scene の resetAction）をここへ移した
// （艇の装備の文と規則は v0.9.2 と同じ）。Phaser も DOM を読む config も使わない（文と状態を組むだけ。tests/store-tabs が node で読める）。数は data から（直書きしない）。
// v0.10.3（ユーザーの決め U-A9）: 駆逐艦の補強（kind upgrade）の札＝2 行目は効き（撃つ距離・船体）・使う所は「駆逐艦を出す夜」・交換済みの 2 行目は「持っていればいつも効く」。
// v0.10.3 IP1（隊が第 8 隊まで＝味方は 12 品）: 殴り込みのタブの札は種類ごとに次の品 1 枚（core/raid-allies の raidAllyCards。隊 → 駆逐艦 → 補強 2 つの 4 枚＝96 px の 2 段）。
// v0.13.0 IP1: 応急修理は Lv1〜Lv5 の段の鎖＝札は次の段 1 枚（4 枚のまま）。船体の 2 行目は倍率を 2 桁まで・船体を四捨五入（×3.38（300 → 1,013））。
// v0.13.1 S1（ユーザーの要望「4隻を1隻ずつスロットで管理…スロットの見た目はドック風に」）: 殴り込みのタブは 札 3 枚（隊・遠距離雷撃・応急修理）＋ ドック 4 つ（駆逐艦 1〜4 番艦＝第 1〜4 ドック。
//   dock に番号）。ドックの状態は 配備済み／第 N ドックの後／値段、主ボタンは 配備する（2 回押し）／配備済み。
import type { GameData } from '../config/game-data';
import { getRaidRules, raidHullHp } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { getStoreCatalogue } from '../config/store-data';
import {
  STORE_ALLY_HAVE_JA, STORE_ALLY_OWNED_JA, STORE_ALLY_OWNED_SUB_JA, STORE_BUY_JA, STORE_EQUIP_JA, STORE_UNEQUIP_JA, STORE_UPGRADE_OWNED_SUB_JA,
} from '../config/store-layout-config';
import { STORE_REWARD_ACTION_JA, storeRewardProgressJa } from '../config/trophy-config';
import {
  DOCK_CLASS_FULL_JA, DOCK_DEPLOY_JA, DOCK_DEPLOYED_JA, DOCK_NAME_JA, DOCK_OWNED_SUB_JA, DOCK_WHERE_JA, dockDeployedDescJa,
} from '../config/store-dock-config';
import { raidAllyCards, raidAllyLocked, raidUpgradePrevLevel, raidUpgradesOwned, type RaidAlly } from '../core/raid-allies';
import { raidDockOfItem, raidDocksOfStore } from '../core/raid-docks';
import type { StoreItem, StoreState } from '../core/store';
import { formatFactor, formatPoints, storeCardState, storeCardSubJa, storeItemMissionsJa, type StoreCardTone } from './store-texts';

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
}

/** 主ボタンの中身（act: buy＝2 回押しで交換・toggle＝装着の入り切り・none＝押せない） */
export interface StoreEntryAction {
  readonly title: string;
  readonly sub: string;
  readonly enabled: boolean;
  readonly act: 'buy' | 'toggle' | 'none';
}

/** 味方の札の 2 行目（data から）: 隊「魚雷艇 3 隻 ・ 2 隊まで出せる」・駆逐艦「魚雷 10 本 ・ 1 隻まで出せる」（自動で動くことは説明に。右の「駆逐艦 1 番艦の後」と並べて収まる長さ） */
function allySubJa(data: GameData, a: RaidAlly, rank: number): string {
  const r = getRaidRules(data);
  if (a.kind === 'squad') return `魚雷艇 ${r.player.boatsPerSquad} 隻 ・ ${r.player.squadsStart + rank} 隊まで出せる`;
  if (a.kind === 'destroyer') return `魚雷 ${r.allies.torpedoes} 本 ・ ${rank} 隻まで出せる`;
  // 補強（v0.10.3）: 効きの値を data から（今の値は買っていない夜の raid.json・enemies.json）
  const e = a.effect!;
  // v0.10.3 IP1: 遠距離雷撃は照らされた時だけ効く（今の距離は説明に。右の「駆逐艦 1 番艦の後」と並べて収まる長さ）
  if (e.kind === 'ally_torpedo_range') return `照らされたら ${formatPoints(e.rangeM)} m から雷撃`;
  const hp = raidHullHp(data, r.allies.enemyId);
  return `船体 ×${formatFactor(e.factor)}（${formatPoints(hp)} → ${formatPoints(Math.round(hp * e.factor))}）`;
}

/** 味方の説明の 2 行目 */
function allyWhereJa(a: RaidAlly): string {
  if (a.kind === 'upgrade') return '使う所: 殴り込み（駆逐艦を出す夜の全部の駆逐艦）';
  return a.kind === 'squad' ? '使う所: 殴り込み（編成の画面の隊の数）' : '使う所: 殴り込み（編成の画面の駆逐艦の数）';
}

/** タブの札（艇の装備は表の順の 9 品。殴り込みの味方は owned から種類ごとに次の品＝v0.10.3 IP1 の raidAllyCards） */
export function storeEntriesOf(data: GameData, tab: StoreTab, owned: readonly string[] = []): StoreEntry[] {
  if (tab === 'gear') {
    return getStoreCatalogue(data).items.map((it) => ({
      id: it.id, nameJa: it.nameJa, subJa: storeCardSubJa(data, it), descJa: it.descJa, whereJa: storeItemMissionsJa(data, it), price: it.price, item: it, ally: null, requiresNameJa: '', dock: 0, requiresDock: 0,
    }));
  }
  const allies = getRaidAllyCatalogue(data).allies;
  const cards = raidAllyCards(owned, allies)
    .filter((a) => a.kind !== 'destroyer') // v0.13.1 S1: 駆逐艦はドックへ
    .map((a): StoreEntry => {
      const rank = allies.filter((x) => x.kind === a.kind).indexOf(a) + 1;
      const req = a.requires === null ? undefined : allies.find((x) => x.id === a.requires);
      // 前の品が同じ補強の前の段なら「Lv1」と短く（v0.13.0 IP1。札の右の「〜の後」が収まる長さ）。駆逐艦の品ならドックの名（v0.13.1 S1）
      const lv = req ? raidUpgradePrevLevel(a, req, allies) : 0;
      const rd = req ? raidDockOfItem(req.id, allies) : 0;
      const reqName = req ? (lv > 0 ? `Lv${lv} ` : rd > 0 ? DOCK_NAME_JA(rd) : req.nameJa) : '';
      return { id: a.id, nameJa: a.nameJa, subJa: allySubJa(data, a, rank), descJa: a.descJa, whereJa: allyWhereJa(a), price: a.price, item: null, ally: a, requiresNameJa: reqName, dock: 0, requiresDock: rd };
    });
  const r = getRaidRules(data);
  const hull = formatPoints(raidDockHull(data, owned, allies));
  const docks = raidDocksOfStore(owned, allies).map((d): StoreEntry => ({
    id: d.item.id, nameJa: DOCK_NAME_JA(d.n), subJa: '', descJa: d.ship ? dockDeployedDescJa(d.n, DOCK_CLASS_FULL_JA[d.ship], r.allies.torpedoes, hull) : d.item.descJa, whereJa: DOCK_WHERE_JA,
    price: d.item.price, item: null, ally: d.item, requiresNameJa: d.n > 1 ? DOCK_NAME_JA(d.n - 1) : '', dock: d.n, requiresDock: d.n > 1 ? d.n - 1 : 0,
  }));
  return [...cards, ...docks];
}

/** 配備した駆逐艦の今の船体（記録の hull_hp × 持っている応急修理の一番上の段。config/raid-loadout の applyRaidUpgrades と同じ丸め） */
export function raidDockHull(data: GameData, owned: readonly string[], allies: readonly RaidAlly[]): number {
  const hp = raidHullHp(data, getRaidRules(data).allies.enemyId);
  let f = 1;
  for (const u of raidUpgradesOwned(owned, allies)) if (u.effect?.kind === 'ally_hull_factor') f = Math.max(f, u.effect.factor);
  return Math.round(hp * f);
}

/** 右の状態: 艇の装備は v0.9 のまま（core の storeCardState）。味方は 持っている／前の品の後／値段（足りなければ short） */
export function storeEntryState(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }): { text: string; tone: StoreCardTone } {
  if (e.item) return storeCardState(s, e.item, progress);
  const a = e.ally!;
  if (s.owned.includes(a.id)) return { text: e.dock > 0 ? DOCK_DEPLOYED_JA : STORE_ALLY_HAVE_JA, tone: 'on' };
  if (raidAllyLocked(s.owned, a)) return { text: `${e.requiresNameJa}の後`, tone: 'short' };
  return { text: `${formatPoints(a.price)} 点`, tone: s.points >= a.price ? 'price' : 'short' };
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
  if (e.dock > 0 && owned) return { title: DOCK_DEPLOYED_JA, sub: DOCK_OWNED_SUB_JA, enabled: false, act: 'none' };
  if (e.ally && owned) return { title: STORE_ALLY_OWNED_JA, sub: e.ally.kind === 'upgrade' ? STORE_UPGRADE_OWNED_SUB_JA : STORE_ALLY_OWNED_SUB_JA, enabled: false, act: 'none' };
  const buy = e.dock > 0 ? DOCK_DEPLOY_JA : STORE_BUY_JA;
  if (e.ally && raidAllyLocked(s.owned, e.ally)) return { title: buy, sub: e.requiresDock > 0 ? `先に${e.requiresNameJa}を配備` : `先に${e.requiresNameJa}を交換`, enabled: false, act: 'none' };
  const short = e.price - s.points;
  return { title: buy, sub: short > 0 ? `あと ${formatPoints(short)} 点` : `${formatPoints(e.price)} 点`, enabled: short <= 0, act: short <= 0 ? 'buy' : 'none' };
}

/** 殴り込みの味方のタブの左下の一言（data の raid_points から。2 行目は保存の場所＝艇の装備と同じ） */
export function storeAllyHintJa(data: GameData): string {
  const p = getRaidAllyCatalogue(data).points;
  return `殴り込みの夜も点が貯まる（命中 ${formatPoints(p.hit)}・護衛の撃沈 ${formatPoints(p.escortSunk)}・勝利 ${formatPoints(p.win)}）\n点と味方はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）`;
}
