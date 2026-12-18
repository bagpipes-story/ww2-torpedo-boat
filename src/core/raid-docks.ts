// 殴り込みの友軍艦のドック（v0.13.1 S1。ユーザーの要望 2026-12-17「現在駆逐艦は一つのボタンで4隻まで増やすように管理してるけど、4隻を1隻ずつスロットで管理するようにしてください。
// スロットの見た目はドック風にしてください。また、１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください。友軍艦をストアで育てていく体験をユーザーに持たせられるようにしたいです。」）
// の純粋な規則: 第 N ドックはストアの駆逐艦 N 番艦（data/store.json の allies の kind destroyer の N 番目。前の品の鎖＝第 1 ドックから順に）を交換すると配備される。
// v0.13.1 S2: ドックの艦は改装の品（kind refit の dock・tier）で 駆逐艦 → 軽巡 → 重巡 → 戦艦か水上機母艦 と替わる（効くのは持っている一番上の段＝最終段はどちらか 1 つ）。
// 保存は今までどおり持ち物の id（新しい鍵は無い＝前の版の持ち物がそのままドックになる）。Phaser 非依存・乱数なし（tests/raid-docks）。
import type { RaidAlly } from './raid-allies';
import { RAID_TIER_IDS, type RaidTierId } from './raid-refit';

/** ドックの艦の級（段の id。core/raid-refit の RAID_TIER_IDS） */
export type RaidDockClass = RaidTierId;

export interface RaidDock {
  /** ドックの番号（1 から） */
  readonly n: number;
  /** 配備する品（駆逐艦 n 番艦） */
  readonly item: RaidAlly;
  readonly deployed: boolean;
  /** 今の艦の級（配備していなければ null） */
  readonly ship: RaidDockClass | null;
  /** 次に交換できる改装（駆逐艦なら軽巡・軽巡なら重巡・重巡なら戦艦と水上機母艦の 2 つ・最終段と未配備は空） */
  readonly next: readonly RaidAlly[];
}

/** 第 n ドックの今の段（持っている一番上の改装。配備していなければ null） */
export function raidDockClassOf(n: number, owned: readonly string[], allies: readonly RaidAlly[]): RaidDockClass | null {
  let k = 0;
  let deployed = false;
  for (const a of allies) {
    if (a.kind !== 'destroyer') continue;
    k++;
    if (k === n) deployed = owned.includes(a.id);
  }
  if (!deployed) return null;
  let best = 0;
  for (const a of allies) {
    if (a.kind !== 'refit' || a.dock !== n || a.tier === null || !owned.includes(a.id)) continue;
    best = Math.max(best, RAID_TIER_IDS.indexOf(a.tier));
  }
  return RAID_TIER_IDS[best]!;
}

/** 第 n ドックの次の改装（今の段の後に交換できる品。表の順） */
function nextRefits(n: number, ship: RaidDockClass | null, allies: readonly RaidAlly[]): RaidAlly[] {
  if (ship === null || ship === 'bb' || ship === 'av') return [];
  const want: readonly RaidTierId[] = ship === 'dd' ? ['cl'] : ship === 'cl' ? ['ca'] : ['bb', 'av'];
  return allies.filter((a) => a.kind === 'refit' && a.dock === n && a.tier !== null && want.includes(a.tier));
}

/** ドックの並び（駆逐艦の品の表の順＝第 1〜第 n ドック）。確保は呼ぶ時だけ（ストアの画面の create・交換の後） */
export function raidDocksOfStore(owned: readonly string[], allies: readonly RaidAlly[]): RaidDock[] {
  return allies
    .filter((a) => a.kind === 'destroyer')
    .map((item, i) => {
      const n = i + 1;
      const ship = raidDockClassOf(n, owned, allies);
      return { n, item, deployed: ship !== null, ship, next: nextRefits(n, ship, allies) };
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

/** 出撃のドック（番号の並び）ごとの段の番号（世界の RaidForce.tiers。配備していないドックは 0＝駆逐艦） */
export function raidDockTiers(docks: readonly number[], owned: readonly string[], allies: readonly RaidAlly[]): number[] {
  return docks.map((n) => Math.max(0, RAID_TIER_IDS.indexOf(raidDockClassOf(n, owned, allies) ?? 'dd')));
}
