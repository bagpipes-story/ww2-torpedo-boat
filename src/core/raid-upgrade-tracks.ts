// 殴り込みのストアの艦級の補強の段（v0.13.1 IP3。ユーザーの決め U-A22「艦級ごとの改良」・U-A23「艦級ごと」＝1 回買えばその艦級のどのドックの艦にも効く）の純粋な読み口:
// 艦級（駆逐艦・軽巡・重巡・戦艦・水上機母艦）ごとに 5 本の鎖（特別の強化 → 応急修理 → 追加装備 3 本〔v0.13.9〕。core/raid-allies の RAID_TIER_UPGRADE_KINDS の順）を、持っている段・次の段・
// その艦級へ届いたか（raidTierReached＝届いていない艦級の Lv1 は交換できない）と並べる。ストアの画面（艦級の札と強化の札）と tests が読む。Phaser 非依存・乱数なし。
// 確保は呼ぶ時だけ（ストアの画面の create・交換の後）。
// v0.14.0: 艦級は魚雷艇 pt も（友軍艦の 5 つの後）・鎖は時代ごと（基本の 5 本 → 後の時代の 1〜5 本）。止めている物 gate は 'class'（その艦級へ届いていない）か 'stage'（時代の面をまだ勝っていない）。
import { RAID_CLASS_UPGRADE_KINDS, RAID_UPGRADE_CLASSES, raidClassReached, raidUpgradeChains, type RaidAlly, type RaidUpgradeClass } from './raid-allies';
import type { RaidDock } from './raid-docks';
import { RAID_ERA_IDS, raidStageLocked, type RaidEraId } from './raid-eras';
import { RAID_TIER_IDS, type RaidTierId } from './raid-refit';

/** 鎖の頭が交換できないわけ（艦級へ届いていない・時代の面をまだ勝っていない。null は開いている） */
export type RaidTrackGate = 'class' | 'stage' | null;

/** 艦級の 1 本の鎖 */
export interface RaidTrack {
  readonly cls: RaidUpgradeClass;
  readonly era: RaidEraId;
  /** 艦級と時代の中の並び（基本は RAID_CLASS_UPGRADE_KINDS の番号＝友軍艦は 0 特別の強化・1 応急修理・2〜4 追加装備。後の時代は表に出る順） */
  readonly slot: number;
  readonly chain: readonly RaidAlly[];
  /** 持っている一番上の段（1 から。何も持っていなければ 0） */
  readonly level: number;
  /** 次に交換する段（みな持っていれば null） */
  readonly next: RaidAlly | null;
  /** 開いている（gate が null。届いていない艦級・まだ勝っていない面の時代の Lv1 は交換できない） */
  readonly open: boolean;
  readonly gate: RaidTrackGate;
  /** この面を勝つと開く（基本は 0） */
  readonly unlockStage: number;
}

/**
 * 艦級ごとの鎖（艦級の順〔友軍艦の 5 つ → 魚雷艇〕→ 時代の順 → 鎖の順。基本の 30 本の後ろに後の時代が割り込むのは同じ艦級の中だけ）。cleared は勝った一番先の面（必ず渡す。core/raid-eras の raidClearedStage）。
 * 面のほうを先に見る（艦級へ届いても、時代の面を勝つまで開かない）＝交換の規則 raidAllyGate と同じ順。持っている段はいつでも効く（ここは交換できるかだけ）
 */
export function raidUpgradeTracks(owned: readonly string[], allies: readonly RaidAlly[], cleared: number): RaidTrack[] {
  const chains = raidUpgradeChains(allies);
  const out: RaidTrack[] = [];
  for (const cls of RAID_UPGRADE_CLASSES) {
    const reached = raidClassReached(owned, allies, cls);
    for (const era of RAID_ERA_IDS) {
      const mine = chains.filter((c) => c[0]!.cls === cls && c[0]!.era === era);
      // 基本の鎖は表の形の番号に並べる（無い鎖は落とす）・後の時代は data に出る順
      const kinds = RAID_CLASS_UPGRADE_KINDS[cls];
      const line = era === 'base' ? kinds.map((kind) => mine.find((c) => c[0]!.effect!.kind === kind)) : mine;
      line.forEach((chain, slot) => {
        if (!chain) return;
        let level = 0;
        chain.forEach((a, k) => {
          if (owned.includes(a.id)) level = k + 1;
        });
        const { unlockStage } = chain[0]!;
        const gate: RaidTrackGate = raidStageLocked(unlockStage, cleared) ? 'stage' : reached ? null : 'class';
        out.push({ cls, era, slot, chain, level, next: chain[level] ?? null, open: gate === null, gate, unlockStage });
      });
    }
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
