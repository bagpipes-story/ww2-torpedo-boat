// 殴り込みの味方（v0.10.2）の表と殴り込みの夜の点（data/store.json の allies・raid_points）の読み出しと Boot の検査 V-S5〜V-S7。例外は鍵を名指す日本語（config/store-data と同じ作法）。
// V-S5 形（鍵はちょうど id・kind・name_ja・desc_ja・price・requires・source／id は空でなく重複せず、任務の装備の品 items の id とも重ならない＝持ち物 owned は 1 つの財布で分け合う／
//      kind は squad・destroyer／値段は正の整数／source は design）・V-S6 数と順（隊の品は raid.json の squads_max − squads_start 個・駆逐艦の品は destroyers_max 個＝全部買うとちょうど全戦力。
//      種類ごとに 1 本の鎖: 最初の品は requires が null、次の品は同じ種類の 1 つ前の品）・V-S7 raid_points（hit・escort_sunk・win は 0 以上の整数・source は design）。
// v0.10.3（ユーザーの決め U-A9）: kind upgrade（駆逐艦の補強）は鍵に short_ja・effect を足す。V-S8 補強（前の品は駆逐艦の品・効きの形は 2 つで 1 つずつ・
//      ally_torpedo_range の range_m は今の allies.lit_torpedo_range_m〔照らされている時の撃つ距離。v0.10.3 IP1〕より遠く味方の駆逐艦の魚雷の射程〔既定の速さ〕の内・ally_hull_factor の factor は 1 より大きく hull_hp × factor が整数）。
// v0.13.0 IP1（ユーザーの要望「駆逐艦の耐久力も1.5倍ずつ増えるように追加購入できるように…上限は5段階」）: 同じ効きの補強は段の鎖（応急修理 Lv1〜Lv5）にできる＝V-S8 は
//      効きの形ごとに 1 本の鎖（最初の段の前の品は駆逐艦の品・次の段は同じ効きの 1 つ前の段）で、段が上がるほど強い（range_m・factor が増える）。factor の船体は四捨五入
//      （config/raid-loadout の applyRaidUpgrades。300 × 3.375 = 1,012.5 → 1,013）なので「整数」の決まりは「hull_hp × factor が hull_hp より大きい有限の数」に替えた。
// v0.13.1 S2（ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください」）: kind refit（ドックの艦の改装）は鍵に dock・tier を足す。
//      V-S9 改装（ドックごとにちょうど cl・ca・bb・av の 4 品・dock は 1〜destroyers_max・前の品は cl が駆逐艦 dock 番艦・ca が cl・bb と av がどちらも ca＝最終段はどちらか 1 つ）。
// v0.13.1 IP3（ユーザーの決め U-A22・U-A23）: 補強は鍵に tier（効く艦級 dd・cl・ca・bb・av）を足す。V-S8 は (艦級, 効きの形) が RAID_TIER_UPGRADE_KINDS にあり、効きの値は
//      その艦級の記録（駆逐艦は allies.enemy_id・ほかは allies.refits.<段>.enemy_id）に照らす（砲の効きは記録の guns にある gun_id・倍率の値が今より強くなる・機の数は
//      今の black_cats より多く RAID_BLACK_CATS_MAX 以下）。鎖の最初の段の前の品は駆逐艦は駆逐艦の品・ほかは null（その艦級へ届けば交換できる）。
//      V-S10 艦級ごとの鎖の並びはちょうど RAID_TIER_UPGRADE_KINDS（特別の強化 → 応急修理）・1 本は RAID_UPGRADE_LEVELS_MAX 段まで。
//      IP3-2c（規則の見直し）: 効くのは鎖の一番上の段だけ（config/raid-class-upgrades）なので、砲の鎖の段はみな同じ gun_id（違えば上の段を買うと下の段の砲の効きが消える）、
//      段の値はゲームが使う値（raidUpgradeValue＝船体・被害・散布は四捨五入）で 1 つ前の段より強い（同じ値に丸まる段は値段だけ高く何も効かない）。
// v0.13.1 IP3-3b（ユーザーの決め U-A25「魚雷にも耐える」）: 軽巡から上の段の応急修理（ally_hull_factor）は effect に torpedo_hits_to_sink（その段の艦を沈める九三式の本数）を
//      持てる（V-S8: 駆逐艦の段は持てない・今の allies.refits.<段>.torpedo_hits_to_sink 以上 RAID_TORPEDO_HITS_MAX 以下の整数・鎖の全部の段に置き、段が上がって減らず、
//      一番上の段は今の本数より多い）。今は水上機母艦の鎖だけ（2・2・3・3・4 本）。
// v0.13.9（ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 追加装備 15 形の効きは config/raid-fittings-store-data（V-S8 の続き）。
//      V-S10 は「艦級ごとにちょうどこの 5 本がこの順」（特別の強化 → 応急修理 → 追加装備 3 本）。段の値の向き（小さいほど強い形）は core/raid-ally-effects の RAID_LOWER_IS_BETTER。
// 任務の装備の検査（V-S1〜V-S4）と組み立て（config/custom-loadout）はこの表を読まない＝任務の世界は変わらない。window を読まない（tests と scripts から読める）。
import type { GameData } from './game-data';
import { getTorpedoRecord } from './game-data';
import { getRaidRules, raidHullHp } from './raid-data';
import { getStoreCatalogue } from './store-data';
import { raidUpgradeValue } from './raid-class-upgrades';
import { FITTING_EFFECT_KEYS, checkFittingChains, isFittingKind, readFittingEffect } from './raid-fittings-store-data';
import { RAID_BLACK_CATS_MAX, RAID_REFIT_TIERS, RAID_TIER_BEFORE, RAID_TIER_IDS, RAID_TORPEDO_HITS_MAX, type RaidTierId } from '../core/raid-refit';
import {
  RAID_ALLY_COUNT_KINDS, RAID_ALLY_EFFECT_KINDS, RAID_ALLY_KINDS, RAID_LOWER_IS_BETTER, RAID_TIER_UPGRADE_KINDS, RAID_UPGRADE_LEVELS_MAX, raidUpgradeChains, raidUpgradeStrength, type RaidAlly,
  type RaidAllyCatalogue, type RaidAllyEffect, type RaidAllyKind, type RaidPointsRule,
} from '../core/raid-allies';
import type { RaidRules } from '../core/raid-data';

type Rec = Record<string, unknown>;

const ALLY_KEYS = ['id', 'kind', 'name_ja', 'desc_ja', 'price', 'requires', 'source'] as const;
/** 補強（kind upgrade。v0.10.3）は短い名と効きも持つ。v0.13.1 IP3: 効く艦級 tier も */
const UPGRADE_KEYS = [...ALLY_KEYS, 'short_ja', 'effect', 'tier'] as const;
/** 改装（kind refit。v0.13.1 S2）はドックの番号と段も持つ */
const REFIT_KEYS = [...ALLY_KEYS, 'dock', 'tier'] as const;
/** 効きの形ごとの鍵（kind を除く） */
const EFFECT_KEYS: Readonly<Record<RaidAllyEffect['kind'], readonly string[]>> = {
  ally_torpedo_range: ['range_m'], ally_hull_factor: ['factor'], ally_gun_rate: ['gun_id', 'factor'], ally_gun_damage: ['gun_id', 'factor'], ally_gun_dispersion: ['gun_id', 'factor'], ally_black_cats: ['count'],
  ...FITTING_EFFECT_KEYS,
};
const POINT_KEYS = ['hit', 'escort_sunk', 'win', 'source'] as const;

const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isDesign = (v: unknown): boolean => isStr(v) && v.startsWith('design');
const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

function bad(code: string, msg: string): never {
  throw new Error(`store.json ${code}: ${msg}（v0.10.2 殴り込みの味方）`);
}

function exactKeys(r: Rec, keys: readonly string[], at: string, code: string): void {
  const ks = Object.keys(r);
  const extra = ks.filter((k) => !keys.includes(k));
  const missing = keys.filter((k) => !(k in r));
  if (extra.length > 0 || missing.length > 0) bad(code, `${at} の鍵はちょうど ${keys.join('・')}（余り ${extra.join('・') || 'なし'}・欠け ${missing.join('・') || 'なし'}）`);
}

/** 艦級の記録の砲の並びと、その 1 門（gun_id）。無ければ V-S8 */
function recordGuns(data: GameData, enemyId: string): Rec[] {
  const guns = (data.enemies.enemies as readonly Rec[]).find((e) => e['id'] === enemyId)?.['guns'];
  return Array.isArray(guns) ? (guns as unknown[]).filter(isObj) : [];
}
function recordGun(data: GameData, enemyId: string, gunId: unknown, L: string): Rec {
  return recordGuns(data, enemyId).find((x) => x['id'] === gunId) ?? bad('V-S8', `${L}.effect.gun_id（${String(gunId)}）は ${enemyId} の guns の砲`);
}

/** 補強の効き（V-S8。範囲は data の今の値に照らす。v0.13.1 IP3: 効きの形は艦級ごとの表にある物・値はその艦級の記録に照らす） */
function readEffect(data: GameData, rules: RaidRules, raw: unknown, L: string, tier: RaidTierId): RaidAllyEffect {
  if (!isObj(raw)) return bad('V-S8', `${L}.effect は object`);
  const kind = raw['kind'];
  if (!(RAID_ALLY_EFFECT_KINDS as readonly unknown[]).includes(kind)) return bad('V-S8', `${L}.effect.kind は ${RAID_ALLY_EFFECT_KINDS.join('・')}（${String(kind)}）`);
  const k = kind as RaidAllyEffect['kind'];
  if (!RAID_TIER_UPGRADE_KINDS[tier].includes(k)) bad('V-S8', `${L}.effect.kind は ${tier} の ${RAID_TIER_UPGRADE_KINDS[tier].join('・')}（${k}）`);
  // v0.13.1 IP3-3b（U-A25）: 応急修理だけは九三式の本数 torpedo_hits_to_sink を持ってよい（無ければ今の本数）
  const opt = k === 'ally_hull_factor' && 'torpedo_hits_to_sink' in raw ? ['torpedo_hits_to_sink'] : [];
  exactKeys(raw, ['kind', ...EFFECT_KEYS[k], ...opt], `${L}.effect`, 'V-S8');
  const al = rules.allies;
  const enemyId = tier === 'dd' ? al.enemyId : al.refits[tier].enemyId;
  if (isFittingKind(k)) return readFittingEffect(raw, k, `${L}.effect`, { rules, tier, gun: (id) => recordGun(data, enemyId, id, L), guns: recordGuns(data, enemyId), bad: (msg) => bad('V-S8', msg) });
  if (k === 'ally_black_cats') {
    const c = raw['count'];
    const now = al.refits.av.blackCats;
    if (!(isNonNegInt(c) && c > now && c <= RAID_BLACK_CATS_MAX)) bad('V-S8', `${L}.effect.count は今の allies.refits.av.black_cats（${now}）より多く ${RAID_BLACK_CATS_MAX} 以下の整数`);
    return { kind: k, count: c as number };
  }
  if (k === 'ally_gun_rate' || k === 'ally_gun_damage' || k === 'ally_gun_dispersion') {
    const g = recordGun(data, enemyId, raw['gun_id'], L);
    const f = raw['factor'];
    const ok = typeof f === 'number' && Number.isFinite(f);
    if (k === 'ally_gun_rate' && !(ok && f > 1 && f <= 3)) bad('V-S8', `${L}.effect.factor は 1 より大きく 3 以下（毎分の発の倍率）`);
    const dmg = g['damage'] as number;
    if (k === 'ally_gun_damage' && !(ok && f > 1 && f <= 3 && Math.round(dmg * f) > dmg)) bad('V-S8', `${L}.effect.factor は 1 より大きく 3 以下で、damage（${dmg}）× factor の四捨五入が damage より大きい`);
    const disp = g['dispersion_m'] as number;
    if (k === 'ally_gun_dispersion' && !(ok && f > 0 && f < 1 && Math.round(disp * f) < disp)) bad('V-S8', `${L}.effect.factor は 0 より大きく 1 より小さく、dispersion_m（${disp}）× factor の四捨五入が dispersion_m より小さい`);
    return { kind: k, gunId: raw['gun_id'] as string, factor: f as number };
  }
  if (k === 'ally_torpedo_range') {
    const torp = getTorpedoRecord(data, al.torpedoId);
    const maxM = torp.settings[torp.default_setting]!.range_m;
    const r = raw['range_m'];
    if (!(typeof r === 'number' && Number.isFinite(r) && r > al.litTorpedoRangeM && r <= maxM)) bad('V-S8', `${L}.effect.range_m は今の allies.lit_torpedo_range_m（${al.litTorpedoRangeM}）より遠く ${al.torpedoId} の射程（${maxM}）の内`);
    return { kind: k, rangeM: r as number };
  }
  const f = raw['factor'];
  const hp = raidHullHp(data, enemyId);
  if (!(typeof f === 'number' && Number.isFinite(f) && f > 1 && Math.round(hp * f) > hp)) bad('V-S8', `${L}.effect.factor は 1 より大きく、hull_hp（${hp}）× factor の四捨五入が hull_hp より大きい`);
  if (opt.length === 0) return { kind: k, factor: f as number };
  if (tier === 'dd') return bad('V-S8', `${L}.effect.torpedo_hits_to_sink は軽巡から上の段だけ（駆逐艦を沈める九三式の本数は raid.json の enemy.torpedo_attack）`);
  const th = raw['torpedo_hits_to_sink'];
  const now = al.refits[tier].torpedoHitsToSink;
  if (!(isNonNegInt(th) && th >= now && th <= RAID_TORPEDO_HITS_MAX)) bad('V-S8', `${L}.effect.torpedo_hits_to_sink は今の allies.refits.${tier}.torpedo_hits_to_sink（${now}）以上 ${RAID_TORPEDO_HITS_MAX} 以下の整数`);
  return { kind: k, factor: f as number, torpedoHitsToSink: th as number };
}

/** 応急修理の鎖の九三式の本数（V-S8。v0.13.1 IP3-3b・U-A25）: 置くなら全部の段・段が上がって減らない・一番上の段は今の本数より多い */
function checkTorpedoHits(rules: RaidRules, chain: readonly RaidAlly[]): void {
  const hits = chain.map((u) => (u.effect?.kind === 'ally_hull_factor' ? u.effect.torpedoHitsToSink : undefined));
  if (hits.every((h) => h === undefined)) return;
  const head = chain[0]!;
  const miss = chain.find((_, k) => hits[k] === undefined);
  if (miss) bad('V-S8', `allies.${miss.id}.effect.torpedo_hits_to_sink が無い（${head.id} の鎖は全部の段に置く＝効くのは一番上の段だけ）`);
  for (let k = 1; k < chain.length; k++) if (hits[k]! < hits[k - 1]!) bad('V-S8', `allies.${chain[k]!.id}.effect.torpedo_hits_to_sink（${hits[k]!}）は 1 つ前の段の ${hits[k - 1]!} 以上`);
  const now = rules.allies.refits[head.tier as Exclude<RaidTierId, 'dd'>].torpedoHitsToSink;
  if (!(hits[hits.length - 1]! > now)) bad('V-S8', `${head.id} の鎖の torpedo_hits_to_sink は一番上の段で今の本数（${now}）より多い（全部同じなら置かない）`);
}

function readAlly(data: GameData, rules: RaidRules, raw: unknown, i: number, seen: Set<string>, itemIds: ReadonlySet<string>): RaidAlly {
  const at = `allies[${i}]`;
  if (!isObj(raw)) return bad('V-S5', `${at} は object`);
  exactKeys(raw, raw['kind'] === 'upgrade' ? UPGRADE_KEYS : raw['kind'] === 'refit' ? REFIT_KEYS : ALLY_KEYS, at, 'V-S5');
  const id = raw['id'];
  if (!isStr(id)) return bad('V-S5', `${at}.id は空でない文字列`);
  if (seen.has(id)) bad('V-S5', `allies の id（${id}）が重複している`);
  if (itemIds.has(id)) bad('V-S5', `allies の id（${id}）が items の品と重なる（持ち物は 1 つの財布で分け合う）`);
  seen.add(id);
  const L = `allies.${id}`;
  const kind = raw['kind'];
  if (!(RAID_ALLY_KINDS as readonly unknown[]).includes(kind)) bad('V-S5', `${L}.kind は ${RAID_ALLY_KINDS.join('・')}（${String(kind)}）`);
  for (const k of ['name_ja', 'desc_ja']) if (!isStr(raw[k])) bad('V-S5', `${L}.${k} は空でない文字列`);
  if (!(isNonNegInt(raw['price']) && raw['price'] > 0)) bad('V-S5', `${L}.price は正の整数（点）`);
  const req = raw['requires'];
  if (!(req === null || isStr(req))) bad('V-S5', `${L}.requires は前の品の id か null`);
  if (!isDesign(raw['source'])) bad('V-S5', `${L}.source は design で始める（味方の値はみな設計値）`);
  const upgrade = kind === 'upgrade';
  if (upgrade && !isStr(raw['short_ja'])) bad('V-S5', `${L}.short_ja は空でない文字列`);
  const refit = kind === 'refit';
  const dmax = rules.allies.destroyersMax;
  if (refit && !(isNonNegInt(raw['dock']) && raw['dock'] >= 1 && raw['dock'] <= dmax)) bad('V-S9', `${L}.dock は 1〜${dmax}（raid.json の allies.destroyers_max）の整数`);
  if (refit && !(RAID_REFIT_TIERS as readonly unknown[]).includes(raw['tier'])) bad('V-S9', `${L}.tier は ${RAID_REFIT_TIERS.join('・')}`);
  if (upgrade && !(RAID_TIER_IDS as readonly unknown[]).includes(raw['tier'])) bad('V-S8', `${L}.tier は ${RAID_TIER_IDS.join('・')}（効く艦級。v0.13.1 IP3）`);
  const tier = refit || upgrade ? (raw['tier'] as RaidTierId) : null;
  return {
    id, kind: kind as RaidAllyKind, nameJa: raw['name_ja'] as string, descJa: raw['desc_ja'] as string, price: raw['price'] as number, requires: req as string | null,
    shortJa: upgrade ? (raw['short_ja'] as string) : (raw['name_ja'] as string), effect: upgrade ? readEffect(data, rules, raw['effect'], L, tier!) : null,
    dock: refit ? (raw['dock'] as number) : 0, tier,
  };
}

function readPoints(raw: unknown): RaidPointsRule {
  if (!isObj(raw)) return bad('V-S7', 'raid_points は object');
  exactKeys(raw, POINT_KEYS, 'raid_points', 'V-S7');
  for (const k of ['hit', 'escort_sunk', 'win']) if (!isNonNegInt(raw[k])) bad('V-S7', `raid_points.${k} は 0 以上の整数（点）`);
  if (!isDesign(raw['source'])) bad('V-S7', 'raid_points.source は design で始める');
  return { hit: raw['hit'] as number, escortSunk: raw['escort_sunk'] as number, win: raw['win'] as number };
}

/**
 * V-S6: 数を足す種類ごとの数（全部買うとちょうど全戦力）と 1 本の鎖（最初は null・次は同じ種類の 1 つ前）。その後に V-S8: 補強は (艦級, 効きの形) ごとに 1 本の段の鎖
 * （v0.13.0 IP1・v0.13.1 IP3。最初の段の前の品は駆逐艦は駆逐艦の品・ほかは null）と V-S10: 艦級ごとの鎖の並び（RAID_TIER_UPGRADE_KINDS）と段の数
 */
function checkChains(data: GameData, rules: RaidRules, allies: readonly RaidAlly[], want: Readonly<Partial<Record<RaidAllyKind, number>>>): void {
  for (const kind of RAID_ALLY_COUNT_KINDS) {
    const list = allies.filter((a) => a.kind === kind);
    if (list.length !== want[kind]) bad('V-S6', `${kind} の品は ${want[kind]} 個（raid.json の上限まで。今 ${list.length} 個）`);
    list.forEach((a, k) => {
      const prev = k === 0 ? null : list[k - 1]!.id;
      if (a.requires !== prev) bad('V-S6', `allies.${a.id}.requires は ${prev === null ? 'null（最初の品）' : `${prev}（同じ種類の 1 つ前）`}（${String(a.requires)}）`);
    });
  }
  const chains = raidUpgradeChains(allies);
  checkFittingChains(chains, (msg) => bad('V-S8', msg));
  for (const chain of chains) {
    checkTorpedoHits(rules, chain);
    chain.forEach((u, k) => {
      if (k === 0 && u.tier !== 'dd') {
        if (u.requires !== null) bad('V-S8', `allies.${u.id}.requires は null（${u.tier} の最初の段＝その艦級へ改装すれば交換できる。今 ${String(u.requires)}）`);
        return;
      }
      if (k === 0) {
        const req = allies.find((a) => a.id === u.requires);
        if (!req || req.kind !== 'destroyer') bad('V-S8', `allies.${u.id}.requires は駆逐艦の品（${String(u.requires)}）`);
        return;
      }
      const prev = chain[k - 1]!;
      if (u.requires !== prev.id) bad('V-S8', `allies.${u.id}.requires は同じ効き（${u.effect!.kind}）の 1 つ前の段 ${prev.id}（${String(u.requires)}）`);
      const e = u.effect!;
      const e0 = chain[0]!.effect!;
      if ('gunId' in e && 'gunId' in e0 && e.gunId !== e0.gunId) bad('V-S8', `allies.${u.id}.effect.gun_id は鎖の最初の段 ${chain[0]!.id} と同じ砲 ${e0.gunId}（効くのは一番上の段だけ＝違う砲なら下の段の効きが消える。今 ${e.gunId}）`);
      if (!(raidUpgradeStrength(u) > raidUpgradeStrength(prev))) bad('V-S8', `allies.${u.id} は 1 つ前の段 ${prev.id} より強い（range_m・count・factor が増える・散布などの小さいほど強い形は減る）`);
      const v = raidUpgradeValue(data, rules, u);
      const v0 = raidUpgradeValue(data, rules, prev);
      if (!(RAID_LOWER_IS_BETTER.has(e.kind) ? v < v0 : v > v0)) bad('V-S8', `allies.${u.id} の値 ${v} は 1 つ前の段 ${prev.id} の ${v0} より強い（散布などは小さく・ほかは大きく。船体・被害・散布は四捨五入した値で比べる）`);
    });
  }
  // V-S10（v0.13.1 IP3・v0.13.9）: 艦級ごとにちょうど表の 5 本（特別の強化 → 応急修理 → 追加装備 3 本の順）・1 本は RAID_UPGRADE_LEVELS_MAX 段まで
  for (const t of RAID_TIER_IDS) {
    const kinds = chains.filter((c) => c[0]!.tier === t).map((c) => c[0]!.effect!.kind);
    const want = RAID_TIER_UPGRADE_KINDS[t];
    if (!(kinds.length === want.length && kinds.every((k, i) => k === want[i]))) bad('V-S10', `${t} の補強の鎖はちょうど ${want.join(' → ')} の順（今 ${kinds.join(' → ') || 'なし'}）`);
  }
  for (const chain of chains) if (chain.length > RAID_UPGRADE_LEVELS_MAX) bad('V-S10', `allies.${chain[0]!.id} の鎖は ${RAID_UPGRADE_LEVELS_MAX} 段まで（今 ${chain.length} 段）`);
}

/** V-S9: ドックごとにちょうど cl・ca・bb・av の 4 品（v0.13.1 S2）。前の品は段の前（cl は駆逐艦 dock 番艦＝ドックの配備・ca は cl・bb と av は ca） */
function checkRefits(allies: readonly RaidAlly[], docks: number): void {
  const destroyers = allies.filter((a) => a.kind === 'destroyer');
  for (let n = 1; n <= docks; n++) {
    const list = allies.filter((a) => a.kind === 'refit' && a.dock === n);
    const tiers = list.map((a) => a.tier);
    if (!(list.length === RAID_REFIT_TIERS.length && RAID_REFIT_TIERS.every((t) => tiers.includes(t)))) bad('V-S9', `第 ${n} ドックの改装はちょうど ${RAID_REFIT_TIERS.join('・')} の 4 品（今 ${tiers.join('・') || 'なし'}）`);
    for (const a of list) {
      const before = RAID_TIER_BEFORE[a.tier as Exclude<RaidTierId, 'dd'>];
      const want = before === 'dd' ? destroyers[n - 1]?.id : list.find((b) => b.tier === before)?.id;
      if (a.requires !== want) bad('V-S9', `allies.${a.id}.requires は ${String(want)}（${before === 'dd' ? `駆逐艦 ${n} 番艦＝ドックの配備` : `同じドックの ${before}`}。今 ${String(a.requires)}）`);
    }
  }
  const stray = allies.find((a) => a.kind === 'refit' && a.dock > docks);
  if (stray) bad('V-S9', `allies.${stray.id}.dock は 1〜${docks}`);
}

let cache: { src: unknown; cat: RaidAllyCatalogue } | null = null;

/** 殴り込みの味方の表と夜の点（検査込み。同じ data の物は 1 回だけ読む）。壊れていれば例外 */
export function getRaidAllyCatalogue(data: GameData): RaidAllyCatalogue {
  const raw = (data as unknown as Rec)['store'];
  if (cache && cache.src === raw) return cache.cat;
  if (!isObj(raw)) return bad('V-S5', 'gameData に store が無い（data/store.json）');
  const list = raw['allies'];
  if (!Array.isArray(list)) return bad('V-S5', 'allies は配列');
  const itemIds = new Set(getStoreCatalogue(data).items.map((x) => x.id));
  const seen = new Set<string>();
  const rules = getRaidRules(data);
  const allies = list.map((x, i) => readAlly(data, rules, x, i, seen, itemIds));
  const pl = rules.player;
  checkChains(data, rules, allies, { squad: pl.squadsMax - pl.squadsStart, destroyer: rules.allies.destroyersMax });
  checkRefits(allies, rules.allies.destroyersMax);
  const cat: RaidAllyCatalogue = { allies, points: readPoints(raw['raid_points']) };
  cache = { src: raw, cat };
  return cat;
}

/** Boot の検査（1 回。壊れていれば Boot で止まる） */
export function validateRaidAllies(data: GameData): void {
  getRaidAllyCatalogue(data);
}

export function raidAllyById(cat: RaidAllyCatalogue, id: string): RaidAlly | undefined {
  return cat.allies.find((a) => a.id === id);
}
