// 殴り込みの味方（v0.10.2。CLAUDE.md §2「殴り込みモード」・ユーザーの要望「ストアで味方の魚雷艇や駆逐艦などを追加してようやくクリアできる」）の純粋な規則:
// ストアの別の表 allies（data/store.json。第 2〜4 隊・駆逐艦 1〜2 番艦）の手持ちへの足し方・前の品の後でしか交換できない・交換（財布は任務の装備と同じ 1 つ＝core/store の StoreState）・
// 殴り込みの夜の点（ユーザーの決め U-A7「殴り込みでも貯める」。命中・撃沈した護衛・勝ち）。表の読み出しと検査は config/raid-store-data（V-S5〜V-S7）、保存は systems/store-storage。
// 味方の品は持ち物 owned に入るが、装着の入り切り off は使わない（編成の画面で数を選ぶ）。任務の装備の規則（効きの形・Briefing の切り替え）は読まない。Phaser 非依存・乱数なし（tests/raid-allies）。
// v0.10.3（ユーザーの決め U-A9）: 駆逐艦の補強（kind upgrade。遠距離雷撃〔v0.10.3 IP1 で遠い雷撃から〕・応急修理）。持っていればいつも効く（効きを data の写しに当てるのは config/raid-loadout）。3 番艦は kind destroyer の 3 つ目。
import type { RaidOwned } from './raid-progress';
import { RAID_END_WIN } from './raid-types';
import type { PurchaseRefusal, StoreState } from './store';

/** 味方の品の種類: squad は隊（raid.json の player.squads_start に足す）・destroyer は味方の駆逐艦・upgrade は駆逐艦の補強（v0.10.3） */
export type RaidAllyKind = 'squad' | 'destroyer' | 'upgrade';
export const RAID_ALLY_KINDS: readonly RaidAllyKind[] = ['squad', 'destroyer', 'upgrade'];
/** 数を足す種類（全部買うとちょうど全戦力＝config/raid-store-data の V-S6） */
export const RAID_ALLY_COUNT_KINDS: readonly RaidAllyKind[] = ['squad', 'destroyer'];

/**
 * 補強の効き（v0.10.3）: ally_torpedo_range＝味方の駆逐艦が撃つ距離（raid.json の allies.torpedo_range_m を替える）・ally_hull_factor＝味方の駆逐艦の船体
 * （enemies.json の allies.enemy_id の hull_hp に掛ける）
 */
export type RaidAllyEffect = { readonly kind: 'ally_torpedo_range'; readonly rangeM: number } | { readonly kind: 'ally_hull_factor'; readonly factor: number };
export const RAID_ALLY_EFFECT_KINDS: readonly RaidAllyEffect['kind'][] = ['ally_torpedo_range', 'ally_hull_factor'];

export interface RaidAlly {
  readonly id: string;
  readonly kind: RaidAllyKind;
  readonly nameJa: string;
  readonly descJa: string;
  /** 値段（点。正の整数） */
  readonly price: number;
  /** 前の品（同じ種類の 1 つ前。補強は駆逐艦の品。持っていなければ交換できない）。最初の品は null */
  readonly requires: string | null;
  /** 短い名（補強は data の short_ja＝編成の画面の行。ほかは name_ja） */
  readonly shortJa: string;
  /** 補強の効き（v0.10.3。隊と駆逐艦は null） */
  readonly effect: RaidAllyEffect | null;
}

/** 殴り込みの夜の点（data/store.json の raid_points。倍率の前の 1 つあたり） */
export interface RaidPointsRule {
  readonly hit: number;
  readonly escortSunk: number;
  readonly win: number;
}

export interface RaidAllyCatalogue {
  /** 表の順（ストアの格子の順） */
  readonly allies: readonly RaidAlly[];
  readonly points: RaidPointsRule;
}

/** 持っている味方の品の数（種類ごと） */
export function raidAlliesOwnedCount(owned: readonly string[], allies: readonly RaidAlly[], kind: RaidAllyKind): number {
  let n = 0;
  for (const a of allies) if (a.kind === kind && owned.includes(a.id)) n++;
  return n;
}

/** 手持ち: 隊は squadsStart ＋ 持っている隊の品、駆逐艦は持っている駆逐艦の品（どちらも data の上限の内） */
export function raidOwnedFromAllies(
  limits: { readonly squadsStart: number; readonly squadsMax: number; readonly destroyersMax: number },
  owned: readonly string[],
  allies: readonly RaidAlly[],
): RaidOwned {
  return {
    squads: Math.min(limits.squadsMax, limits.squadsStart + raidAlliesOwnedCount(owned, allies, 'squad')),
    destroyers: Math.min(limits.destroyersMax, raidAlliesOwnedCount(owned, allies, 'destroyer')),
  };
}

/** 持っている補強（表の順。v0.10.3） */
export function raidUpgradesOwned(owned: readonly string[], allies: readonly RaidAlly[]): RaidAlly[] {
  return allies.filter((a) => a.kind === 'upgrade' && owned.includes(a.id));
}

/**
 * ストアの殴り込みのタブに出す札（v0.10.3 IP1。隊が 7 品になり 1 枚ずつでは画面に収まらない）: 数の種類（隊・駆逐艦）は種類ごとに 1 枚＝鎖の順で次に交換する品
 * （みな持っていれば最後の品＝「持っている」）、補強は 1 品ずつ。並びは 隊 → 駆逐艦 → 補強（表の順）。確保は札を組む時だけ（ストアの画面の create）
 */
export function raidAllyCards(owned: readonly string[], allies: readonly RaidAlly[]): RaidAlly[] {
  const out: RaidAlly[] = [];
  for (const kind of RAID_ALLY_COUNT_KINDS) {
    const chain = allies.filter((a) => a.kind === kind);
    const next = chain.find((a) => !owned.includes(a.id)) ?? chain[chain.length - 1];
    if (next) out.push(next);
  }
  for (const a of allies) if (!RAID_ALLY_COUNT_KINDS.includes(a.kind)) out.push(a);
  return out;
}

/** 前の品をまだ持っていない（交換できない） */
export function raidAllyLocked(owned: readonly string[], a: RaidAlly): boolean {
  return a.requires !== null && !owned.includes(a.requires);
}

export type RaidAllyRefusal = PurchaseRefusal | 'locked';

/**
 * 交換: 表にある・まだ持っていない・前の品を持っている・点が足りる品だけ。成り立てば点を引いて持ち物に足す（off は触らない＝装着の入り切りは無い）。
 * 新しい物を返す（s は変えない。点を引くのと持ち物に足すのは systems/store-storage が 1 回の setItem で書く）
 */
export function purchaseAlly(s: StoreState, a: RaidAlly | undefined): { ok: true; state: StoreState } | { ok: false; reason: RaidAllyRefusal } {
  if (!a) return { ok: false, reason: 'unknown' };
  if (s.owned.includes(a.id)) return { ok: false, reason: 'owned' };
  if (raidAllyLocked(s.owned, a)) return { ok: false, reason: 'locked' };
  if (s.points < a.price) return { ok: false, reason: 'short' };
  return { ok: true, state: { ...s, points: s.points - a.price, owned: [...s.owned, a.id], off: s.off.slice() } };
}

/** 1 夜の数（世界の記録から。結果の板と同じ数） */
export interface RaidNightCounts {
  /** 味方の魚雷が敵の艦に当たった本数（艇と味方の駆逐艦） */
  readonly hits: number;
  readonly escortsSunk: number;
  readonly won: boolean;
}

/** 世界の記録から 1 夜の数（決着の後に 1 回。結果の板の「命中」「撃沈した護衛」と同じ数＝不発は数えない） */
export function raidNightCountsOf(w: { readonly torpedoHits: number; readonly escortsSunk: number; readonly end: number }): RaidNightCounts {
  return { hits: w.torpedoHits, escortsSunk: w.escortsSunk, won: w.end === RAID_END_WIN };
}

/** 殴り込みの夜にストアへ足した記録（systems/store-storage の recordStoreRaid。結果の板の「ストア +N（計 T 点）」） */
export interface RaidStoreNote {
  /** 足した点（倍率込み）と開店の支度金（配った夜だけ。ほかは 0） */
  readonly credited: number;
  readonly granted: number;
  /** 足した後の点 */
  readonly total: number;
  readonly saved: boolean;
  /** ?debug の財布の写し（保存しない） */
  readonly memory: boolean;
}

/** 1 夜の得点（倍率の前）: 命中 × hit ＋ 撃沈した護衛 × escortSunk ＋ 勝てば win。負・NaN の数は 0 として数える */
export function raidNightScore(rule: RaidPointsRule, c: RaidNightCounts): number {
  const n = (v: number): number => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return n(c.hits) * rule.hit + n(c.escortsSunk) * rule.escortSunk + (c.won ? rule.win : 0);
}
