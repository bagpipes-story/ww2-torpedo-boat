// ストアの「殴り込み」のタブの説明の列の中身（v0.13.8）: 選んだ物（ドック・隊・強化）ごとに 見出し・題（「軽巡 → 重巡」）・効きの数・働き・注意・使う所・段の升。
// 前の画面の説明の文（値と働きと次の改装を 1 つに並べた物）を分けて見せる: 数は config/raid-class-upgrades（出撃の写しと同じ値・応急修理込み）、働きは DOCK_ROLE_JA、段は ui/store-track-entries の材料。
// Phaser も DOM を読む config も使わない（tests が node で読む）。英語は同じ組み立てに英語の語の表（ui/store-raid-info-en）を渡すだけ＝分かれと数は同じ。確保は呼ぶ時だけ（選んだ時）。
import type { GameData } from '../config/game-data';
import { raidStoreShipStats, raidUpgradeBase, raidUpgradeValue } from '../config/raid-class-upgrades';
import { getRaidRules } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA, DOCK_NAME_JA, DOCK_ROLE_JA, DOCK_WHERE_JA } from '../config/store-dock-config';
import { PORT_FORK_JA, PORT_GUN_INCH, PORT_STAT_JA, portRepairNoteJa, portSquadMetaJa, type PortStatKey } from '../config/store-port-config';
import { STORE_RAID_SHIP_JA, storeRaidHeaderJa, storeTrackDeltaJa } from '../config/store-raid-config';
import { raidOwnedFromAllies, type RaidAlly, type RaidAllyEffectKind } from '../core/raid-allies';
import { raidDocksOfStore } from '../core/raid-docks';
import { raidTierTorpedoes, type RaidTierId } from '../core/raid-refit';
import { raidUpgradeTracks } from '../core/raid-upgrade-tracks';
import type { StoreState } from '../core/store';
import type { StoreEntry } from './store-entries';
import type { StoreStat } from './store-gains';
import { storeTrackParts } from './store-track-entries';

/** 段の升（Lv2 と その値） */
export interface RaidLadderCell {
  readonly level: string;
  readonly value: string;
  readonly state: 'owned' | 'next' | 'later';
}
export interface RaidInfo {
  readonly meta: string;
  readonly name: string | [string, string];
  readonly stats: StoreStat[];
  readonly text: string;
  readonly warn: string;
  readonly where: string;
  /** 強化を選んだ時だけ */
  readonly ladder: RaidLadderCell[] | null;
}
export interface RaidInfoInput {
  readonly data: GameData;
  readonly state: Pick<StoreState, 'owned' | 'off'>;
  /** 選んだ札（ui/store-entries の今の言語の札） */
  readonly entry: StoreEntry;
  /** 重巡のドックで選んでいる最終段（0 戦艦・1 水上機母艦） */
  readonly branch: 0 | 1;
  /** 無料で替える先（無ければ null） */
  readonly swap: RaidTierId | null;
}
/** 言葉の表（言語ごと） */
export interface RaidInfoWords {
  readonly dock: (n: number) => string;
  readonly empty: string;
  readonly cls: Readonly<Record<RaidTierId, string>>;
  readonly ship: Readonly<Record<RaidTierId, string>>;
  readonly role: Readonly<Record<RaidTierId, string>>;
  readonly where: string;
  readonly fork: string;
  readonly sep: string;
  readonly squadMeta: (n: number, total: number) => string;
  readonly stat: Readonly<Record<PortStatKey, readonly [label: string, unit: string]>>;
  /** 改装で船体の数が下がるわけ（応急修理の段は艦級ごと） */
  readonly repairNote: (to: string, lv: number, from: string, was: number) => string;
  readonly trackMeta: (t: RaidTierId, open: boolean, docks: readonly number[]) => string;
  /** 今 → 次の行（単位と頭を読むのに使う） */
  readonly delta: (kind: RaidAllyEffectKind, now: string, next: string | null) => string;
}

/** 説明の列の中身（語の表を渡す） */
export function raidInfoWith(o: RaidInfoInput, w: RaidInfoWords): RaidInfo {
  if (o.entry.dock > 0) return dockInfo(o, w);
  return o.entry.track ? trackInfo(o, w) : squadInfo(o, w);
}

/** 選んだドックが向かう艦（無料で替える先 → 次の改装〔重巡は branch の方〕→ 未配備は駆逐艦。最終段は null） */
export function raidDockTarget(e: StoreEntry, branch: 0 | 1, swap: RaidTierId | null): RaidTierId | null {
  if (swap !== null) return swap;
  if (e.ship === null) return 'dd';
  return (branch === 1 && e.alt ? e.alt.tier : e.ally?.kind === 'refit' && e.ship !== 'bb' && e.ship !== 'av' ? e.ally.tier : null) ?? null;
}

function dockInfo(o: RaidInfoInput, w: RaidInfoWords): RaidInfo {
  const { data, state, entry: e } = o;
  const rules = getRaidRules(data);
  const allies = getRaidAllyCatalogue(data).allies;
  const ships = raidStoreShipStats(data, state.owned, allies, rules);
  const tracks = raidUpgradeTracks(state.owned, allies);
  /** 応急修理の段（艦級ごと） */
  const repair = (t: RaidTierId): number => tracks.find((x) => x.tier === t && x.slot === 1)?.level ?? 0;
  const from = e.fit;
  const next = raidDockTarget(e, o.branch, o.swap);
  const to = next ?? from ?? 'dd';
  const was = from !== null && to !== from ? from : null;
  const stat = (key: PortStatKey, of: (t: RaidTierId) => number): StoreStat => {
    const a = was ? of(was) : null;
    const b = of(to);
    return { label: w.stat[key][0], unit: w.stat[key][1], from: a, to: b, ...(a !== null && b < a ? { loss: true } : {}) };
  };
  const up = repair(to) > 0 || (was !== null && repair(was) > 0);
  // 艦の特技（魚雷・ブラックキャット）は、今の艦か次の艦が持つ時だけ。主砲はいつも（失う砲を隠さない）。同じ口径の入れ替えで 4 升になる時は主砲を省く（3 升まで）
  const kit = [stat('torpedoes', (t) => raidTierTorpedoes(rules.allies, t)), stat('cats', (t) => (t === 'av' ? ships.cats : 0))].filter((s) => s.to !== 0 || (s.from ?? 0) > 0);
  const guns = stat('guns', (t) => PORT_GUN_INCH[t]);
  const stats = [stat(up ? 'hullUp' : 'hull', (t) => ships.hull[t]), ...(kit.length > 1 && guns.from === guns.to ? [] : [guns]), ...kit];
  // 大きい艦へ替えるのに船体の数が下がるのは、前の艦級だけ応急修理を買ってある時
  const base = raidStoreShipStats(data, [], allies, rules).hull;
  const note = was && ships.hull[to] < ships.hull[was] && base[to] >= base[was] ? `\n${w.repairNote(w.cls[to], repair(to), w.cls[was], repair(was))}` : '';
  return {
    meta: `${w.dock(e.dock)}${w.sep}${from && was ? `${w.ship[from]} → ` : ''}${w.ship[to]}`,
    name: next === null ? w.cls[to] : [from ? w.cls[from] : w.empty, w.cls[next]],
    stats,
    text: from ? `${w.role[to]}${note}` : e.descJa,
    warn: from && o.swap === null && e.alt ? w.fork : '',
    where: w.where,
    ladder: null,
  };
}

function squadInfo(o: RaidInfoInput, w: RaidInfoWords): RaidInfo {
  const { data, state, entry: e } = o;
  const p = getRaidRules(data).player;
  const limits = { squadsStart: p.squadsStart, squadsMax: p.squadsMax, destroyersMax: 0 };
  const n = raidOwnedFromAllies(limits, state.owned, getRaidAllyCatalogue(data).allies).squads;
  const full = state.owned.includes(e.id);
  const stat = (key: PortStatKey, each: number): StoreStat => ({ label: w.stat[key][0], unit: w.stat[key][1], from: full ? null : n * each, to: (full ? n : n + 1) * each });
  return { meta: w.squadMeta(n, p.squadsMax), name: e.nameJa, stats: [stat('squads', 1), stat('boats', p.boatsPerSquad)], text: e.descJa, warn: '', where: e.whereJa, ladder: null };
}

function trackInfo(o: RaidInfoInput, w: RaidInfoWords): RaidInfo {
  const { data, state, entry: e } = o;
  const rules = getRaidRules(data);
  const allies = getRaidAllyCatalogue(data).allies;
  const tr = e.track!;
  const t = raidUpgradeTracks(state.owned, allies).find((x) => x.tier === tr.tier && x.slot === tr.slot)!;
  const p = storeTrackParts(data, rules, t, allies, raidDocksOfStore(state.owned, allies, state.off));
  const value = (a: RaidAlly): number => raidUpgradeValue(data, rules, a);
  const now = t.level === 0 ? raidUpgradeBase(data, rules, t.chain[0]!) : value(t.chain[t.level - 1]!);
  const next = t.next ? value(t.next) : null;
  // 名と単位は行の字「船体 0 → 0」から（表は config/store-raid-config に 1 つだけ）
  const [label, unit] = w.delta(p.kind, '0', '0').split('0 → 0');
  return {
    meta: w.trackMeta(tr.tier, tr.open, tr.docks),
    name: e.nameJa,
    stats: [{ label: label!.trim(), unit: unit!.trim(), from: next === null ? null : now, to: next ?? now, ...(next !== null && next < now ? { less: true } : {}) }],
    text: e.descJa,
    warn: '',
    where: '',
    ladder: p.ladder.map((v, j) => ({ level: `Lv${j + 1}`, value: v, state: j < t.level ? 'owned' : j === t.level ? 'next' : 'later' })),
  };
}

/** 説明の列の中身（日本語） */
export function raidInfoOf(o: RaidInfoInput): RaidInfo {
  return raidInfoWith(o, {
    dock: DOCK_NAME_JA, empty: DOCK_EMPTY_JA, cls: DOCK_CLASS_JA, ship: STORE_RAID_SHIP_JA, role: DOCK_ROLE_JA, where: DOCK_WHERE_JA, fork: PORT_FORK_JA, sep: ' ・ ', squadMeta: portSquadMetaJa, stat: PORT_STAT_JA, repairNote: portRepairNoteJa,
    trackMeta: storeRaidHeaderJa, delta: storeTrackDeltaJa,
  });
}
