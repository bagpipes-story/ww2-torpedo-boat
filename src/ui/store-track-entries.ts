// ストアの殴り込みのタブの強化の行（v0.13.1 IP3-4。ユーザーの決め U-A22「艦級ごとの改良」・U-A23「艦級ごと」＝1 回買えばその艦級のどのドックの艦にも効く）の札の中身:
// 艦級ごとに 2 本の鎖（core/raid-upgrade-tracks の raidUpgradeTracks＝特別の強化 → 応急修理。艦級の順の 10 本）を 1 本 1 枚にする。札の品は次の段（みな持っていれば最後の段）、
// 2 行目は今 → 次の段の値、説明はその段の data の desc_ja、説明の 2 行目は効く艦（その艦級がいるドック）と段の値の並び。値は data から（raidUpgradeBase・raidUpgradeValue＝出撃の写しと同じ値）。
// Phaser も DOM を読む config も使わない（tests が node で読む）。英語は ui/store-track-entries-en（同じ分かれ・同じ数）。確保は呼ぶ時だけ（ストアの画面の create・交換の後）。
import type { GameData } from '../config/game-data';
import { raidUpgradeBase, raidUpgradeValue } from '../config/raid-class-upgrades';
import { DOCK_NAME_JA } from '../config/store-dock-config';
import { STORE_TRACK_JA, storeTrackDeltaJa, storeTrackWhereJa } from '../config/store-raid-config';
import { raidUpgradePrevLevel, type RaidAlly, type RaidAllyEffectKind } from '../core/raid-allies';
import type { RaidRules } from '../core/raid-data';
import { raidDockOfItem, type RaidDock } from '../core/raid-docks';
import { RAID_TIER_IDS } from '../core/raid-refit';
import { raidTierDocks, raidTierPathDock, raidUpgradeTracks, type RaidTrack } from '../core/raid-upgrade-tracks';
import type { StoreEntry, StoreTrack } from './store-entries';
import { formatFactor, formatPoints } from './store-texts';

/** 1 本の鎖の札の材料（言語に依らない: 札の品・効きの形・値の字・前の品の段とドック・行の印） */
export interface StoreTrackParts {
  readonly item: RaidAlly;
  readonly kind: RaidAllyEffectKind;
  /** 今の値（何も持っていなければ買っていない夜の値）・次の段の値（みな持っていれば null）・段ごとの値の並び */
  readonly now: string;
  readonly next: string | null;
  readonly ladder: readonly string[];
  /** 前の品が同じ鎖の段ならその段の番号（1 から）・前の品がドックの品ならドックの番号（駆逐艦の鎖の頭＝第 1 ドック）・ほかの前の品 */
  readonly prevLevel: number;
  readonly prevDock: number;
  readonly prev: RaidAlly | null;
  readonly track: StoreTrack;
}

/** 値の字（毎分の発は小数のまま 2 桁まで・ほかは 3 桁の区切り） */
function valueText(a: RaidAlly, v: number): string {
  return a.effect!.kind === 'ally_gun_rate' ? formatFactor(v) : formatPoints(v);
}

/** 鎖 1 本の材料（rules は呼ぶ側が 1 回読む） */
export function storeTrackParts(data: GameData, rules: RaidRules, t: RaidTrack, allies: readonly RaidAlly[], docks: readonly RaidDock[]): StoreTrackParts {
  const item = t.next ?? t.chain[t.chain.length - 1]!;
  const ladder = t.chain.map((a) => valueText(a, raidUpgradeValue(data, rules, a)));
  const head = t.chain[0]!;
  const now = t.level === 0 ? valueText(head, raidUpgradeBase(data, rules, head)) : ladder[t.level - 1]!;
  const prev = item.requires === null ? null : (allies.find((x) => x.id === item.requires) ?? null);
  return {
    item,
    kind: item.effect!.kind,
    now,
    next: t.next ? ladder[t.level]! : null,
    ladder,
    prevLevel: prev ? raidUpgradePrevLevel(item, prev, allies) : 0,
    prevDock: prev ? raidDockOfItem(prev.id, allies) : 0,
    prev,
    track: { tier: t.tier, slot: t.slot, level: t.level, levels: t.chain.length, open: t.open, docks: raidTierDocks(docks, t.tier), via: raidTierPathDock(docks, t.tier) },
  };
}

/** 強化の行の札（艦級の順 → 鎖の順の 10 枚。日本語） */
export function storeTrackEntries(data: GameData, rules: RaidRules, owned: readonly string[], allies: readonly RaidAlly[], docks: readonly RaidDock[]): StoreEntry[] {
  return raidUpgradeTracks(owned, allies).map((t): StoreEntry => {
    const p = storeTrackParts(data, rules, t, allies, docks);
    const a = p.item;
    // 前の品の名は今の札と同じ規則（同じ鎖の前の段は「Lv1 」・ドックの品は「第 1 ドック」）
    const reqName = p.prev ? (p.prevLevel > 0 ? `Lv${p.prevLevel} ` : p.prevDock > 0 ? DOCK_NAME_JA(p.prevDock) : p.prev.nameJa) : '';
    return {
      id: a.id, nameJa: STORE_TRACK_JA[p.kind], subJa: storeTrackDeltaJa(p.kind, p.now, p.next), descJa: a.descJa, whereJa: storeTrackWhereJa(p.kind, p.track.docks, p.ladder), price: a.price, item: null, ally: a,
      requiresNameJa: reqName, dock: 0, requiresDock: p.prevDock, ship: null, alt: null, track: p.track, fit: null, fits: [],
    };
  });
}

/** 艦級のタブ 1 つの数（持っている段の和・段の数の和・届いたか・交換できる強化があるか・その艦級のドック） */
export interface StoreRaidChipSum {
  readonly level: number;
  readonly levels: number;
  readonly open: boolean;
  readonly buy: boolean;
  readonly where: readonly number[];
}

/**
 * 艦級のタブの数（RAID_TIER_IDS の順。v0.13.1 IP4-1 で ui/store-raid-panel の作る時の数えを移した＝中身は同じ）。buyable は今の点で交換できるか
 * （ui/store-entries の storeEntryBuyable を呼ぶ側が渡す＝ここから store-entries の値を import しない）
 */
export function storeRaidChipSummary(entries: readonly StoreEntry[], buyable: (e: StoreEntry) => boolean): StoreRaidChipSum[] {
  return RAID_TIER_IDS.map((t) => {
    let level = 0;
    let levels = 0;
    let open = false;
    let buy = false;
    let where: readonly number[] = [];
    for (const e of entries) {
      if (e.track?.tier !== t) continue;
      level += e.track.level;
      levels += e.track.levels;
      open = e.track.open;
      where = e.track.docks;
      if (buyable(e)) buy = true;
    }
    return { level, levels, open, buy, where };
  });
}
