// 殴り込みの友軍艦のドック（v0.13.1 S1。ユーザーの要望 2026-12-17「現在駆逐艦は一つのボタンで4隻まで増やすように管理してるけど、4隻を1隻ずつスロットで管理するようにしてください。
// スロットの見た目はドック風にしてください。また、１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください。友軍艦をストアで育てていく体験をユーザーに持たせられるようにしたいです。」）
// の純粋な規則: 第 N ドックはストアの駆逐艦 N 番艦（data/store.json の allies の kind destroyer の N 番目。前の品の鎖＝第 1 ドックから順に）を交換すると配備される。
// v0.13.1 S2: ドックの艦は改装の品（kind refit の dock・tier）で 駆逐艦 → 軽巡 → 重巡 → 戦艦か水上機母艦 と替わる（効くのは持っている一番上の段＝最終段はどちらか 1 つ）。
// 保存は今までどおり持ち物の id（新しい鍵は無い＝前の版の持ち物がそのままドックになる）。Phaser 非依存・乱数なし（tests/raid-docks）。
// v0.13.1 IP4-1（ユーザーの要望 2026-12-20「特定のドッグを選択中に左側の駆逐艦〜水上機母艦までのボタンのうち、購入済みの艦種を選んだ場合はその艦種にチェンジできるようにしてください。
// （現在は任意のダウングレードができないので）」）: ドックの艦（fit＝出撃する艦の級）は、持っている改装のうち使わない印の無い一番上（無ければ駆逐艦）。使わない印は保存の off
// （core/store の StoreState.off）をそのまま使う＝off には 2 つの意味がある: 艇の装備は「外している」・改装は「このドックで使っていない」（新しい鍵は無い・版も上げない＝前の保存は
// off に改装の id が無いので fit は一番上＝今までと同じ）。改装の id へ setStoreItemEquipped を呼ばない（入れ替えは raidDockSwitch だけ）。艇の装備を読む所（equippedItemIds の後の
// effectiveStoreItems・raidEffectiveGear・storeCardState）は品の表で絞る＝off の改装の id を読まない。ship（持っている一番上）は進み＝次に交換できる改装と主ボタンのまま。
import type { StoreState } from './store';
import type { RaidAlly } from './raid-allies';
import { RAID_FINAL_TIERS, RAID_TIER_IDS, type RaidTierId } from './raid-refit';

/** ドックの艦の級（段の id。core/raid-refit の RAID_TIER_IDS） */
export type RaidDockClass = RaidTierId;

export interface RaidDock {
  /** ドックの番号（1 から） */
  readonly n: number;
  /** 配備する品（駆逐艦 n 番艦） */
  readonly item: RaidAlly;
  readonly deployed: boolean;
  /** 持っている一番上の段（進み。配備していなければ null） */
  readonly ship: RaidDockClass | null;
  /** v0.13.1 IP4-1: 出撃する艦の級（持っている改装のうち off に無い一番上・無ければ駆逐艦。配備していなければ null） */
  readonly fit: RaidDockClass | null;
  /** v0.13.1 IP4-1: 替えられる艦の級（駆逐艦とこのドックの持っている改装。RAID_TIER_IDS の順。配備していなければ空） */
  readonly fits: readonly RaidDockClass[];
  /** 次に交換できる改装（駆逐艦なら軽巡・軽巡なら重巡・重巡なら戦艦と水上機母艦の 2 つ・最終段と未配備は空） */
  readonly next: readonly RaidAlly[];
}

/** 第 n ドックを配備したか（駆逐艦 n 番艦を持っている） */
function raidDockDeployed(n: number, owned: readonly string[], allies: readonly RaidAlly[]): boolean {
  let k = 0;
  for (const a of allies) {
    if (a.kind !== 'destroyer') continue;
    k++;
    if (k === n) return owned.includes(a.id);
  }
  return false;
}

/** 第 n ドックの持っている一番上の段のうち skip に無い物（skip が空なら持っている一番上。配備していなければ null） */
function topTier(n: number, owned: readonly string[], skip: readonly string[], allies: readonly RaidAlly[]): RaidDockClass | null {
  if (!raidDockDeployed(n, owned, allies)) return null;
  let best = 0;
  for (const a of allies) {
    if (a.kind !== 'refit' || a.dock !== n || a.tier === null || !owned.includes(a.id) || skip.includes(a.id)) continue;
    best = Math.max(best, RAID_TIER_IDS.indexOf(a.tier));
  }
  return RAID_TIER_IDS[best]!;
}

/** 第 n ドックの今の段（持っている一番上の改装＝進み。配備していなければ null） */
export function raidDockClassOf(n: number, owned: readonly string[], allies: readonly RaidAlly[]): RaidDockClass | null {
  return topTier(n, owned, [], allies);
}

/** 第 n ドックの出撃する艦の級（v0.13.1 IP4-1。持っている改装のうち off に無い一番上・無ければ駆逐艦。配備していなければ null） */
export function raidDockFitOf(n: number, owned: readonly string[], off: readonly string[], allies: readonly RaidAlly[]): RaidDockClass | null {
  return topTier(n, owned, off, allies);
}

/**
 * 第 n ドックの替えられる艦の級（v0.13.1 IP4-1。駆逐艦と持っている改装の段。RAID_TIER_IDS の順。配備していなければ空）。最終段（戦艦・水上機母艦）は持っている一番上の
 * 1 つだけ（前の品の鎖で両方は持てない。壊れた保存で両方あっても ship と同じ 1 つ）
 */
export function raidDockFits(n: number, owned: readonly string[], allies: readonly RaidAlly[]): RaidDockClass[] {
  const top = raidDockClassOf(n, owned, allies);
  if (top === null) return [];
  const has = (t: RaidDockClass): boolean => allies.some((a) => a.kind === 'refit' && a.dock === n && a.tier === t && owned.includes(a.id));
  return RAID_TIER_IDS.filter((t) => t === 'dd' || (has(t) && (!RAID_FINAL_TIERS.includes(t) || t === top)));
}

/**
 * 第 n ドックの艦を t へ替える（v0.13.1 IP4-1。無料・何度でも）: off からこのドックの改装の id を外し、持っている改装のうち t より上の段を足す（t が一番上の使う段になる）。
 * 点・持ち物・艇の装備の off・ほかのドックの off は変えない。配備していない・t を持っていない（もう一方の最終段を含む）・t が今の艦なら null。s は変えない（新しい物を返す）
 */
export function raidDockSwitch(s: StoreState, n: number, t: RaidDockClass, allies: readonly RaidAlly[]): StoreState | null {
  if (!raidDockFits(n, s.owned, allies).includes(t) || raidDockFitOf(n, s.owned, s.off, allies) === t) return null;
  const rank = RAID_TIER_IDS.indexOf(t);
  const mine = allies.filter((a) => a.kind === 'refit' && a.dock === n && a.tier !== null);
  const above = mine.filter((a) => s.owned.includes(a.id) && RAID_TIER_IDS.indexOf(a.tier!) > rank).map((a) => a.id);
  const off = [...s.off.filter((x) => !mine.some((a) => a.id === x)), ...above];
  return { ...s, owned: s.owned.slice(), off };
}

/** 第 n ドックの次の改装（今の段の後に交換できる品。表の順） */
function nextRefits(n: number, ship: RaidDockClass | null, allies: readonly RaidAlly[]): RaidAlly[] {
  if (ship === null || ship === 'bb' || ship === 'av') return [];
  const want: readonly RaidTierId[] = ship === 'dd' ? ['cl'] : ship === 'cl' ? ['ca'] : ['bb', 'av'];
  return allies.filter((a) => a.kind === 'refit' && a.dock === n && a.tier !== null && want.includes(a.tier));
}

/** ドックの並び（駆逐艦の品の表の順＝第 1〜第 n ドック）。確保は呼ぶ時だけ（ストアの画面の create・交換の後）。off は保存の off（IP4-1。省けば出撃する艦は持っている一番上） */
export function raidDocksOfStore(owned: readonly string[], allies: readonly RaidAlly[], off: readonly string[] = []): RaidDock[] {
  return allies
    .filter((a) => a.kind === 'destroyer')
    .map((item, i) => {
      const n = i + 1;
      const ship = raidDockClassOf(n, owned, allies);
      return { n, item, deployed: ship !== null, ship, fit: raidDockFitOf(n, owned, off, allies), fits: raidDockFits(n, owned, allies), next: nextRefits(n, ship, allies) };
    });
}

/** 品の id が第何ドックの品か（駆逐艦の品か改装の品でなければ 0） */
export function raidDockOfItem(id: string, allies: readonly RaidAlly[]): number {
  let n = 0;
  for (const a of allies) {
    if (a.kind === 'refit' && a.id === id) return a.dock;
    if (a.kind !== 'destroyer') continue;
    n++;
    if (a.id === id) return n;
  }
  return 0;
}

/** 出撃のドック（番号の並び）ごとの段の番号（世界の RaidForce.tiers。出撃する艦の級＝IP4-1 の fit。配備していないドックは 0＝駆逐艦） */
export function raidDockTiers(docks: readonly number[], owned: readonly string[], allies: readonly RaidAlly[], off: readonly string[] = []): number[] {
  return docks.map((n) => Math.max(0, RAID_TIER_IDS.indexOf(raidDockFitOf(n, owned, off, allies) ?? 'dd')));
}
