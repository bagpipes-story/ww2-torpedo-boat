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
// v0.13.9（ユーザーの要望 2026-12-24「また、駆逐艦、軽巡、重巡、戦艦、水上母艦の追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 艦級ごとの鎖は 5 本
//   （特別の強化 → 応急修理 → 追加装備 3 本）。新しい効きの形 15 はどれも 1 つの艦級だけが使う＝(tier, 効きの形) の鍵も、効きの形を鍵にする表もそのまま。
//   効きの形・艦級ごとの並び・値の向きの表は core/raid-ally-effects（ここから読み直せる）。
// v0.14.0（ユーザーの要望「シナリオと殴り込みは別に…殴り込みはまた新しく購入」「魚雷6本は30面クリア後にアンロック」）: 補強の艦級に魚雷艇 pt を足した（cls。友軍艦の段 tier は null のまま＝ドック・改装・艦の記録の側は
//   pt を見ない。いつも届いている）。補強は時代 era を持ち、鎖は (艦級, 時代, 効きの形) ごと（core/raid-eras）。まだ開いていない面の品は交換できない＝raidAllyGate・raidAllyLocked・purchaseAlly は
//   勝った一番先の面 cleared（届いた面 − 1）を必ず受け取る（画面の見せ方だけで止めない）。
import { RAID_LOWER_IS_BETTER, raidEffectNumber, type RaidAllyEffect, type RaidUpgradeClass } from './raid-ally-effects';
import { raidStageLocked, type RaidEra, type RaidEraId } from './raid-eras';
import { RAID_FINAL_TIERS, type RaidTierId } from './raid-refit';
import type { RaidOwned } from './raid-progress';
import { RAID_END_WIN } from './raid-types';
import type { PurchaseRefusal, StoreState } from './store';

export {
  RAID_ALLY_EFFECT_KINDS, RAID_CLASS_UPGRADE_KINDS, RAID_LOWER_IS_BETTER, RAID_SECOND_LOWER_IS_BETTER, RAID_TIER_UPGRADE_KINDS, RAID_UPGRADE_CLASSES, type RaidAllyEffect, type RaidAllyEffectKind, type RaidFittingEffect, type RaidUpgradeClass,
} from './raid-ally-effects';

/** 味方の品の種類: squad は隊（raid.json の player.squads_start に足す）・destroyer は味方の駆逐艦・upgrade は駆逐艦の補強（v0.10.3）・refit はドックの艦の改装（v0.13.1 S2） */
export type RaidAllyKind = 'squad' | 'destroyer' | 'upgrade' | 'refit';
export const RAID_ALLY_KINDS: readonly RaidAllyKind[] = ['squad', 'destroyer', 'upgrade', 'refit'];
/** 数を足す種類（全部買うとちょうど全戦力＝config/raid-store-data の V-S6） */
export const RAID_ALLY_COUNT_KINDS: readonly RaidAllyKind[] = ['squad', 'destroyer'];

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
  /** 改装（v0.13.1 S2）のドックの番号（1 から）と段。補強（v0.13.1 IP3）は効く艦級の段・dock 0。隊と駆逐艦と魚雷艇の補強（v0.14.0）は 0 と null */
  readonly dock: number;
  readonly tier: RaidTierId | null;
  /** 補強の効く艦級（v0.14.0。友軍艦の補強は tier と同じ・魚雷艇は pt）。補強でなければ null */
  readonly cls: RaidUpgradeClass | null;
  /** 補強の時代（v0.14.0。data の era。無ければ base。補強でなければ base）と、この面を勝つまで交換できない面（その時代の unlock_stage。基本は 0） */
  readonly era: RaidEraId;
  readonly unlockStage: number;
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
  /** 時代の表（core/raid-eras の順。v0.14.0） */
  readonly eras: readonly RaidEra[];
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
 * 補強の段の鎖（v0.13.0 IP1）: 艦級・時代・効きの形ごと（v0.13.1 IP3・v0.14.0）に表の順で並べる（鎖の並びは (艦級, 時代, 効きの形) が表に初めて出る順）。
 * 時代を鍵に入れる＝同じ効きの後の時代の品が、基本の鎖の一番上の段に成り代わらない（別の鎖として両方が効く。当てる順は時代の順）。
 * 確保は呼ぶ時だけ（検査・ストアの画面の create・編成の画面の create）
 */
export function raidUpgradeChains(allies: readonly RaidAlly[]): RaidAlly[][] {
  const out: RaidAlly[][] = [];
  for (const a of allies) {
    if (a.kind !== 'upgrade' || !a.effect) continue;
    const chain = out.find((c) => c[0]!.cls === a.cls && c[0]!.era === a.era && c[0]!.effect!.kind === a.effect!.kind);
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

/** 補強の段の強さ（同じ効きの鎖で比べる数＝撃つ距離・機の数・倍率など。小さいほど強い形〔RAID_LOWER_IS_BETTER。散布など〕は 1 ÷ 値。v0.13.1 IP3・v0.13.9） */
export function raidUpgradeStrength(a: RaidAlly): number {
  if (!a.effect) return 0;
  const v = raidEffectNumber(a.effect);
  return RAID_LOWER_IS_BETTER.has(a.effect.kind) ? 1 / v : v;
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

/** 強化の艦級へ届いた（v0.14.0）: 魚雷艇はいつも（第 1 隊は初めから持っている）・友軍艦は上の raidTierReached */
export function raidClassReached(owned: readonly string[], allies: readonly RaidAlly[], cls: RaidUpgradeClass): boolean {
  return cls === 'pt' || raidTierReached(owned, allies, cls);
}

/** 点のほかに交換を止めている物: 時代の面をまだ勝っていない・前の品を持っていない・その艦級へ届いていない・同じドックのもう一方の最終段を持っている */
export type RaidAllyGate = 'stage' | 'requires' | 'class' | 'rival';

/**
 * 交換を止めている物（無ければ null＝あとは点だけ）。cleared は勝った一番先の面（届いた面 − 1＝core/raid-eras の raidClearedStage。v0.14.0 から必ず渡す）。
 * v0.13.1 S2: 最終段は同じドックのもう一方を持っていても交換できない・v0.13.1 IP3: 補強の Lv1（前の品が null）はその艦級へまだ届いていなければ交換できない（どちらも allies を渡した時だけ見る）
 */
export function raidAllyGate(owned: readonly string[], a: RaidAlly, cleared: number, allies?: readonly RaidAlly[]): RaidAllyGate | null {
  if (raidStageLocked(a.unlockStage, cleared)) return 'stage';
  if (a.requires !== null && !owned.includes(a.requires)) return 'requires';
  if (allies === undefined) return null;
  if (a.kind === 'upgrade' && a.requires === null && a.cls !== null && !raidClassReached(owned, allies, a.cls)) return 'class';
  const rival = raidRefitRival(a, allies);
  return rival !== undefined && owned.includes(rival.id) ? 'rival' : null;
}
/** 点があっても交換できない（raidAllyGate の有る無しだけ） */
export function raidAllyLocked(owned: readonly string[], a: RaidAlly, cleared: number, allies?: readonly RaidAlly[]): boolean {
  return raidAllyGate(owned, a, cleared, allies) !== null;
}

/** 交換できないわけ（stage はまだ開いていない面の品。v0.14.0） */
export type RaidAllyRefusal = PurchaseRefusal | 'locked' | 'stage';

/**
 * 交換: 表にある・まだ持っていない・面が開いている（cleared 面まで勝った）・前の品を持っている・点が足りる品だけ。成り立てば点を引いて持ち物に足す（off は触らない＝装着の入り切りは無い）。
 * 新しい物を返す（s は変えない。点を引くのと持ち物に足すのは systems/store-storage が 1 回の setItem で書く）
 */
export function purchaseAlly(s: StoreState, a: RaidAlly | undefined, cleared: number, allies?: readonly RaidAlly[]): { ok: true; state: StoreState } | { ok: false; reason: RaidAllyRefusal } {
  if (!a) return { ok: false, reason: 'unknown' };
  if (s.owned.includes(a.id)) return { ok: false, reason: 'owned' };
  const gate = raidAllyGate(s.owned, a, cleared, allies);
  if (gate !== null) return { ok: false, reason: gate === 'stage' ? 'stage' : 'locked' };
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
   * v0.13.9（設計の既定。ユーザー未確認）: 駆逐艦の大型弾頭が旗艦に余計に数えた本数（flagWarheadExtra＝板の「弾頭 N 本ぶん」）も足す。数えないと、弾頭を買った夜は
   * 少ない魚雷で旗艦が沈むぶん点が下がった（模擬 14 面で −150）＝U-A24 の「強化を買って点が下がることが無くなる」に合わせる
   */
  readonly gunHits: number;
  readonly escortsSunk: number;
  readonly won: boolean;
}

/** 世界の記録から 1 夜の数（決着の後に 1 回。結果の板の「命中」「うち砲爆撃 K・弾頭 N 本ぶん」「撃沈した護衛」と同じ数＝不発は数えない） */
export function raidNightCountsOf(w: { readonly torpedoHits: number; readonly flagGunTorpedoes: number; readonly flagWarheadExtra: number; readonly escortsSunk: number; readonly end: number }): RaidNightCounts {
  return { hits: w.torpedoHits, gunHits: w.flagGunTorpedoes + w.flagWarheadExtra, escortsSunk: w.escortsSunk, won: w.end === RAID_END_WIN };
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
 * 1 夜の得点（倍率の前）: （魚雷の命中 ＋ 旗艦への砲と爆弾〔v0.13.1 IP3-3b・U-A24〕と大型弾頭〔v0.13.9〕の魚雷 1 本ぶん）× hit ＋ 撃沈した護衛 × escortSunk ＋ 勝てば win。
 * 負・NaN の数は 0 として数える（駆逐艦だけの夜は gunHits 0＝前と同じ点）
 */
export function raidNightScore(rule: RaidPointsRule, c: RaidNightCounts): number {
  const n = (v: number): number => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return (n(c.hits) + n(c.gunHits)) * rule.hit + n(c.escortsSunk) * rule.escortSunk + (c.won ? rule.win : 0);
}
