// 殴り込みのストアの艦級の補強の段（v0.13.1 IP3。ユーザーの決め U-A22「艦級ごとの改良」・U-A23「艦級ごと」＝1 回買えばその艦級のどのドックの艦にも効く）の純粋な読み口:
// 艦級（駆逐艦・軽巡・重巡・戦艦・水上機母艦）ごとに 5 本の鎖（特別の強化 → 応急修理 → 追加装備 3 本〔v0.13.9〕。core/raid-allies の RAID_TIER_UPGRADE_KINDS の順）を、持っている段・次の段・
// その艦級へ届いたか（raidTierReached＝届いていない艦級の Lv1 は交換できない）と並べる。ストアの画面（艦級の札と強化の札）と tests が読む。Phaser 非依存・乱数なし。
// 確保は呼ぶ時だけ（ストアの画面の create・交換の後）。
import { RAID_TIER_UPGRADE_KINDS, raidTierReached, raidUpgradeChains, type RaidAlly } from './raid-allies';
import type { RaidDock } from './raid-docks';
import { RAID_TIER_IDS, type RaidTierId } from './raid-refit';

/** 艦級の 1 本の鎖 */
export interface RaidTrack {
  readonly tier: RaidTierId;
  /** 艦級の中の並び（RAID_TIER_UPGRADE_KINDS の番号＝0 は特別の強化・1 は応急修理・2〜4 は追加装備。v0.13.9） */
  readonly slot: number;
  readonly chain: readonly RaidAlly[];
  /** 持っている一番上の段（1 から。何も持っていなければ 0） */
  readonly level: number;
  /** 次に交換する段（みな持っていれば null） */
  readonly next: RaidAlly | null;
  /** その艦級へ 1 度でも届いた（届いていなければ Lv1 は交換できない） */
  readonly open: boolean;
}

/** 艦級ごとの 5 本の鎖（艦級の順 → 鎖の順の 25 本。表に無い鎖は落とす） */
export function raidUpgradeTracks(owned: readonly string[], allies: readonly RaidAlly[]): RaidTrack[] {
  const chains = raidUpgradeChains(allies);
  const out: RaidTrack[] = [];
  for (const tier of RAID_TIER_IDS) {
    const open = raidTierReached(owned, allies, tier);
    RAID_TIER_UPGRADE_KINDS[tier].forEach((kind, slot) => {
      const chain = chains.find((c) => c[0]!.tier === tier && c[0]!.effect!.kind === kind);
      if (!chain) return;
      let level = 0;
      chain.forEach((a, k) => {
        if (owned.includes(a.id)) level = k + 1;
      });
      out.push({ tier, slot, chain, level, next: chain[level] ?? null, open });
    });
  }
  return out;
}

/** その艦級の艦がいるドックの番号（表の順。v0.13.1 IP4-1: 出撃する艦の級 fit＝今夜その艦級の強化が効くドック） */
export function raidTierDocks(docks: readonly Pick<RaidDock, 'n' | 'fit'>[], t: RaidTierId): number[] {
  const out: number[] = [];
  for (const d of docks) if (d.fit === t) out.push(d.n);
  return out;
}

/** ストアの艦級のタブの初め（配備したドックの出撃する艦の一番上の艦級。どこも配備していなければ駆逐艦。読むのは fit だけ＝ストアのドックの札も渡せる） */
export function raidStoreDefaultTier(docks: readonly Pick<RaidDock, 'fit'>[]): RaidTierId {
  let best = 0;
  for (const d of docks) if (d.fit !== null) best = Math.max(best, RAID_TIER_IDS.indexOf(d.fit));
  return RAID_TIER_IDS[best]!;
}

/** 艦級へ進む前の段（近い順。v0.13.1 IP3-4b） */
const TIER_PATH: Readonly<Record<RaidTierId, readonly RaidTierId[]>> = { dd: [], cl: ['dd'], ca: ['cl', 'dd'], bb: ['ca', 'cl', 'dd'], av: ['ca', 'cl', 'dd'] };

/**
 * まだ届いていない艦級 t へ進むドック（v0.13.1 IP3-4b。ストアの主ボタン「第 N ドックへ」）: t の前の段のうち一番近い段の艦がいるドック（番号の小さい方）・
 * いなければ配備していない最初のドック（駆逐艦は配備して進む）・どれも無ければ 0（ドックがみな別の最終段＝t へ進めない）。読むのは n と ship だけ（IP4-1: 改装の進みは持っている一番上）
 */
export function raidTierPathDock(docks: readonly Pick<RaidDock, 'n' | 'ship'>[], t: RaidTierId): number {
  for (const p of TIER_PATH[t]) for (const d of docks) if (d.ship === p) return d.n;
  for (const d of docks) if (d.ship === null) return d.n;
  return 0;
}
