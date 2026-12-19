// 殴り込みの味方（v0.10.2。CLAUDE.md §2「殴り込みモード」・ユーザーの要望「ストアで味方の魚雷艇や駆逐艦などを追加してようやくクリアできる」）の純粋な規則:
// ストアの別の表 allies（data/store.json。第 2〜4 隊・駆逐艦 1〜2 番艦）の手持ちへの足し方・前の品の後でしか交換できない・交換（財布は任務の装備と同じ 1 つ＝core/store の StoreState）・
// 殴り込みの夜の点（ユーザーの決め U-A7「殴り込みでも貯める」。命中・撃沈した護衛・勝ち。v0.13.1 IP3-3b の U-A24 で旗艦への砲と爆弾の魚雷 1 本ぶんも命中に）。表の読み出しと検査は config/raid-store-data（V-S5〜V-S7）、保存は systems/store-storage。
// 味方の品は持ち物 owned に入るが、装着の入り切り off は使わない（編成の画面で数を選ぶ）。任務の装備の規則（効きの形・Briefing の切り替え）は読まない。Phaser 非依存・乱数なし（tests/raid-allies）。
// v0.10.3（ユーザーの決め U-A9）: 駆逐艦の補強（kind upgrade。遠距離雷撃〔v0.10.3 IP1 で遠い雷撃から〕・応急修理）。持っていればいつも効く（効きを data の写しに当てるのは config/raid-loadout）。3 番艦は kind destroyer の 3 つ目。
// v0.13.0 IP1（ユーザーの要望「駆逐艦の耐久力も1.5倍ずつ増えるように追加購入できるように…上限は5段階」）: 同じ効きの補強は段の鎖（応急修理 Lv1〜Lv5）。
//   効くのは持っている一番上の段だけ（raidUpgradesOwned が鎖ごとに一番上の段を返す・重ねて掛けない）・ストアの札は鎖ごとに次の段 1 枚（raidAllyCards）。
// v0.13.1 S2（ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください」）: kind refit はドックの艦の改装（dock・tier。core/raid-docks）。
//   札には出ない（ドックの行が出す）・最終段の戦艦と水上機母艦はどちらか 1 つ（片方を持てばもう片方は交換できない＝purchaseAlly の locked）。
// v0.13.1 IP3（ユーザーの決め U-A22・U-A23）: 補強は艦級ごと（tier。駆逐艦 dd・軽巡 cl・重巡 ca・戦艦 bb・水上機母艦 av）に 2 本の段の鎖（特別の強化と応急修理。RAID_TIER_UPGRADE_KINDS）。
//   鎖は (tier, 効きの形) で分ける・軽巡から上の Lv1 は前の品が null で、その艦級へ 1 度でも改装していれば交換できる（raidTierReached。開くだけで閉じない）。
import { RAID_FINAL_TIERS, type RaidTierId } from './raid-refit';
import type { RaidOwned } from './raid-progress';
import { RAID_END_WIN } from './raid-types';
import type { PurchaseRefusal, StoreState } from './store';

/** 味方の品の種類: squad は隊（raid.json の player.squads_start に足す）・destroyer は味方の駆逐艦・upgrade は駆逐艦の補強（v0.10.3）・refit はドックの艦の改装（v0.13.1 S2） */
export type RaidAllyKind = 'squad' | 'destroyer' | 'upgrade' | 'refit';
export const RAID_ALLY_KINDS: readonly RaidAllyKind[] = ['squad', 'destroyer', 'upgrade', 'refit'];
/** 数を足す種類（全部買うとちょうど全戦力＝config/raid-store-data の V-S6） */
export const RAID_ALLY_COUNT_KINDS: readonly RaidAllyKind[] = ['squad', 'destroyer'];

/**
 * 補強の効き（v0.10.3）: ally_torpedo_range＝味方の駆逐艦が撃つ距離（raid.json の allies.torpedo_range_m を替える）・ally_hull_factor＝味方の艦級の船体
 * （enemies.json の艦級の記録＝駆逐艦は allies.enemy_id・ほかは allies.refits.<段>.enemy_id の hull_hp に掛ける）。
 * v0.13.1 IP3（U-A22）: ally_gun_rate・ally_gun_damage・ally_gun_dispersion＝艦級の記録の砲 gunId の毎分の発・1 発の被害・散布に掛ける・ally_black_cats＝母艦 1 隻のブラックキャットの数。
 * v0.13.1 IP3-3b（ユーザーの決め U-A25「魚雷にも耐える」）: 応急修理の torpedoHitsToSink＝その段の艦を沈める九三式の本数（raid.json の allies.refits.<段>.torpedo_hits_to_sink を替える。
 * 軽巡から上の段だけ・無ければ今の本数＝今は水上機母艦の鎖だけが持つ。検査は config/raid-store-data の V-S8）
 */
export type RaidAllyEffect =
  | { readonly kind: 'ally_torpedo_range'; readonly rangeM: number }
  | { readonly kind: 'ally_hull_factor'; readonly factor: number; readonly torpedoHitsToSink?: number }
  | { readonly kind: 'ally_gun_rate' | 'ally_gun_damage' | 'ally_gun_dispersion'; readonly gunId: string; readonly factor: number }
  | { readonly kind: 'ally_black_cats'; readonly count: number };
export type RaidAllyEffectKind = RaidAllyEffect['kind'];
export const RAID_ALLY_EFFECT_KINDS: readonly RaidAllyEffectKind[] = ['ally_torpedo_range', 'ally_hull_factor', 'ally_gun_rate', 'ally_gun_damage', 'ally_gun_dispersion', 'ally_black_cats'];

/** 艦級ごとの 2 本の鎖の効きの形（並びが鎖の並び＝特別の強化 → 応急修理。V-S10。v0.13.1 IP3・ユーザーの決め U-A22。数でなく表の形） */
export const RAID_TIER_UPGRADE_KINDS: Readonly<Record<RaidTierId, readonly [RaidAllyEffectKind, RaidAllyEffectKind]>> = {
  dd: ['ally_torpedo_range', 'ally_hull_factor'],
  cl: ['ally_gun_rate', 'ally_hull_factor'],
  ca: ['ally_gun_damage', 'ally_hull_factor'],
  bb: ['ally_gun_dispersion', 'ally_hull_factor'],
  av: ['ally_black_cats', 'ally_hull_factor'],
};
/** 1 本の鎖の段の上限（V-S10。応急修理 Lv1〜5・搭載機数 Lv1〜5） */
export const RAID_UPGRADE_LEVELS_MAX = 5;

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
  /** 改装（v0.13.1 S2）のドックの番号（1 から）と段。補強（v0.13.1 IP3）は効く艦級の段・dock 0。隊と駆逐艦は 0 と null */
  readonly dock: number;
  readonly tier: RaidTierId | null;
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

/**
 * 補強の段の鎖（v0.13.0 IP1）: 艦級と効きの形ごと（v0.13.1 IP3）に表の順で並べる（鎖の並びは (艦級, 効きの形) が表に初めて出る順）。
 * 確保は呼ぶ時だけ（検査・ストアの画面の create・編成の画面の create）
 */
export function raidUpgradeChains(allies: readonly RaidAlly[]): RaidAlly[][] {
  const out: RaidAlly[][] = [];
  for (const a of allies) {
    if (a.kind !== 'upgrade' || !a.effect) continue;
    const chain = out.find((c) => c[0]!.tier === a.tier && c[0]!.effect!.kind === a.effect!.kind);
    if (chain) chain.push(a);
    else out.push([a]);
  }
  return out;
}

/**
 * 前の品が同じ補強の鎖の前の段なら、その段の番号（1 から。v0.13.0 IP1）。ほかは 0。
 * ストアの札の「〜の後」「先に〜を交換」を「Lv1 の後」と短く言うため（「駆逐艦の応急修理 Lv1」では札の右に収まらない）
 */
export function raidUpgradePrevLevel(a: RaidAlly, req: RaidAlly, allies: readonly RaidAlly[]): number {
  if (a.kind !== 'upgrade' || req.kind !== 'upgrade') return 0;
  for (const chain of raidUpgradeChains(allies)) if (chain.includes(a) && chain.includes(req)) return chain.indexOf(req) + 1;
  return 0;
}

/** 補強の段の強さ（同じ効きの鎖で比べる数＝撃つ距離・機の数・倍率。散布は小さいほど強い＝1 ÷ 倍率。v0.13.1 IP3） */
export function raidUpgradeStrength(a: RaidAlly): number {
  const e = a.effect;
  if (!e) return 0;
  if (e.kind === 'ally_torpedo_range') return e.rangeM;
  if (e.kind === 'ally_black_cats') return e.count;
  return e.kind === 'ally_gun_dispersion' ? 1 / e.factor : e.factor;
}

/** 持っている補強（鎖ごとに持っている一番上の段だけ＝効く段。鎖の順。v0.10.3・v0.13.0 IP1） */
export function raidUpgradesOwned(owned: readonly string[], allies: readonly RaidAlly[]): RaidAlly[] {
  const out: RaidAlly[] = [];
  for (const chain of raidUpgradeChains(allies)) {
    let top: RaidAlly | undefined;
    for (const a of chain) if (owned.includes(a.id)) top = a;
    if (top) out.push(top);
  }
  return out;
}

/**
 * ストアの殴り込みのタブに出す札（v0.10.3 IP1。隊が 7 品になり 1 枚ずつでは画面に収まらない）: 数の種類（隊・駆逐艦）は種類ごとに 1 枚＝鎖の順で次に交換する品
 * （みな持っていれば最後の品＝「持っている」）、補強は段の鎖ごとに 1 枚（v0.13.0 IP1。同じ決め）。並びは 隊 → 駆逐艦 → 補強（鎖の順）。確保は札を組む時だけ（ストアの画面の create）
 */
export function raidAllyCards(owned: readonly string[], allies: readonly RaidAlly[]): RaidAlly[] {
  const out: RaidAlly[] = [];
  const nextOf = (chain: readonly RaidAlly[]): RaidAlly | undefined => chain.find((a) => !owned.includes(a.id)) ?? chain[chain.length - 1];
  for (const kind of RAID_ALLY_COUNT_KINDS) {
    const next = nextOf(allies.filter((a) => a.kind === kind));
    if (next) out.push(next);
  }
  for (const chain of raidUpgradeChains(allies)) {
    const next = nextOf(chain);
    if (next) out.push(next);
  }
  return out;
}

/** 同じドックのもう一方の最終段の改装（v0.13.1 S2。戦艦なら水上機母艦。最終段でなければ undefined） */
export function raidRefitRival(a: RaidAlly, allies: readonly RaidAlly[]): RaidAlly | undefined {
  if (a.kind !== 'refit' || a.tier === null || !RAID_FINAL_TIERS.includes(a.tier)) return undefined;
  return allies.find((b) => b.kind === 'refit' && b.dock === a.dock && b.id !== a.id && b.tier !== null && RAID_FINAL_TIERS.includes(b.tier));
}

/**
 * その艦級へ 1 度でも届いた（v0.13.1 IP3）: 駆逐艦は駆逐艦の品のどれかを持つ・ほかはその段の改装のどれかを持つ（改装は外せない＝開くだけで閉じない。
 * 重巡へ進んだドックの軽巡の改装も数える）
 */
export function raidTierReached(owned: readonly string[], allies: readonly RaidAlly[], tier: RaidTierId): boolean {
  for (const a of allies) {
    if (!owned.includes(a.id)) continue;
    if (tier === 'dd' ? a.kind === 'destroyer' : a.kind === 'refit' && a.tier === tier) return true;
  }
  return false;
}

/**
 * 前の品をまだ持っていない（交換できない）。v0.13.1 S2: 最終段は同じドックのもう一方を持っていても交換できない（allies を渡した時だけ見る）。
 * v0.13.1 IP3: 艦級の補強の Lv1（前の品が null）はその艦級へまだ届いていなければ交換できない（allies を渡した時だけ見る）
 */
export function raidAllyLocked(owned: readonly string[], a: RaidAlly, allies?: readonly RaidAlly[]): boolean {
  if (a.requires !== null && !owned.includes(a.requires)) return true;
  if (allies === undefined) return false;
  if (a.kind === 'upgrade' && a.requires === null && a.tier !== null && !raidTierReached(owned, allies, a.tier)) return true;
  const rival = raidRefitRival(a, allies);
  return rival !== undefined && owned.includes(rival.id);
}

export type RaidAllyRefusal = PurchaseRefusal | 'locked';

/**
 * 交換: 表にある・まだ持っていない・前の品を持っている・点が足りる品だけ。成り立てば点を引いて持ち物に足す（off は触らない＝装着の入り切りは無い）。
 * 新しい物を返す（s は変えない。点を引くのと持ち物に足すのは systems/store-storage が 1 回の setItem で書く）
 */
export function purchaseAlly(s: StoreState, a: RaidAlly | undefined, allies?: readonly RaidAlly[]): { ok: true; state: StoreState } | { ok: false; reason: RaidAllyRefusal } {
  if (!a) return { ok: false, reason: 'unknown' };
  if (s.owned.includes(a.id)) return { ok: false, reason: 'owned' };
  if (raidAllyLocked(s.owned, a, allies)) return { ok: false, reason: 'locked' };
  if (s.points < a.price) return { ok: false, reason: 'short' };
  return { ok: true, state: { ...s, points: s.points - a.price, owned: [...s.owned, a.id], off: s.off.slice() } };
}

/** 1 夜の数（世界の記録から。結果の板と同じ数） */
export interface RaidNightCounts {
  /** 味方の魚雷が敵の艦に当たった本数（艇と味方の駆逐艦。結果の板の「命中 N 本」） */
  readonly hits: number;
  /**
   * v0.13.1 IP3-3b（ユーザーの決め U-A24「砲撃と爆弾も数える」）: 味方の艦の砲とブラックキャットの爆弾が旗艦へ与えた魚雷 1 本ぶんの数（整数。世界の flagGunTorpedoes＝
   * 結果の板の「うち砲爆撃 K 本ぶん」）。駆逐艦だけの夜は 0（駆逐艦の砲は旗艦を撃たず、ブラックキャットは水上機母艦のいる夜だけ）
   */
  readonly gunHits: number;
  readonly escortsSunk: number;
  readonly won: boolean;
}

/** 世界の記録から 1 夜の数（決着の後に 1 回。結果の板の「命中」「うち砲爆撃 K 本ぶん」「撃沈した護衛」と同じ数＝不発は数えない） */
export function raidNightCountsOf(w: { readonly torpedoHits: number; readonly flagGunTorpedoes: number; readonly escortsSunk: number; readonly end: number }): RaidNightCounts {
  return { hits: w.torpedoHits, gunHits: w.flagGunTorpedoes, escortsSunk: w.escortsSunk, won: w.end === RAID_END_WIN };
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

/**
 * 1 夜の得点（倍率の前）: （魚雷の命中 ＋ 旗艦への砲と爆弾の魚雷 1 本ぶん〔v0.13.1 IP3-3b・U-A24〕）× hit ＋ 撃沈した護衛 × escortSunk ＋ 勝てば win。
 * 負・NaN の数は 0 として数える（駆逐艦だけの夜は gunHits 0＝前と同じ点）
 */
export function raidNightScore(rule: RaidPointsRule, c: RaidNightCounts): number {
  const n = (v: number): number => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return (n(c.hits) + n(c.gunHits)) * rule.hit + n(c.escortsSunk) * rule.escortSunk + (c.won ? rule.win : 0);
}
