// 殴り込みの艦級の補強（v0.13.1 IP3。ユーザーの決め U-A22「艦級ごとの改良」＝軽巡 速射・重巡 超重量弾・戦艦 射撃レーダー・水上機母艦 搭載機数と、どの艦級も応急修理。
// U-A23「艦級ごと」＝1 回買えばその艦級のどのドックの艦にも効く）を出撃の data の写しに当てる。効くのは (艦級, 効きの形) ごとに一番強い段だけ（重ねて掛けない）。
// 当てる所: 艦級の記録（raid.json の allies.refits.<段>.enemy_id の enemies.json の記録）の hull_hp・砲 gun_id の rof_per_min・damage・dispersion_m と、
// 搭載機数は allies.refits.av.black_cats と allies.refits.black_cat.stagger_s（stagger × 今の機数 ÷ 新しい機数＝母艦ごとの最初の機は今と同じ秒に飛ぶ）。
// v0.13.1 IP3-3b（ユーザーの決め U-A25）: 応急修理の torpedo_hits_to_sink は allies.refits.<段>.torpedo_hits_to_sink（今は水上機母艦の鎖だけ）。
// 世界のコードは変えない（systems/raid-ally-setup が写しの記録から kit・観測の砲・母艦の機の数を組む）。駆逐艦の段（tier dd）は config/raid-loadout の今の当て方のまま。
// base は書き換えない（copy-on-write。替えない記録は同じ物）。window を読まない（tests と scripts から読める）。呼ぶのは出撃の時とストアの画面の create だけ。
import type { GameData } from './game-data';
import { getRaidRules, raidHullHp } from './raid-data';
import { raidUpgradeStrength, raidUpgradesOwned, type RaidAlly } from '../core/raid-allies';
import type { RaidRules } from '../core/raid-data';
import { RAID_TIER_IDS, type RaidTierId } from '../core/raid-refit';

type Rec = Record<string, unknown>;

/** 砲の効きの形 → 記録の砲の鍵 */
const GUN_FIELD = { ally_gun_rate: 'rof_per_min', ally_gun_damage: 'damage', ally_gun_dispersion: 'dispersion_m' } as const;

/** 艦級の記録の id（駆逐艦は allies.enemy_id・ほかは allies.refits.<段>.enemy_id） */
export function raidTierRecordId(rules: RaidRules, tier: RaidTierId): string {
  return tier === 'dd' ? rules.allies.enemyId : rules.allies.refits[tier].enemyId;
}

function recordOf(data: GameData, id: string): Rec {
  const r = (data.enemies.enemies as readonly Rec[]).find((e) => e['id'] === id);
  if (!r) throw new Error(`enemies.json に ${id} が無い（殴り込みの艦級の補強）`);
  return r;
}

function gunOf(data: GameData, enemyId: string, gunId: string): Rec {
  const g = (recordOf(data, enemyId)['guns'] as readonly Rec[]).find((x) => x['id'] === gunId);
  if (!g) throw new Error(`enemies.json の ${enemyId} に砲 ${gunId} が無い（殴り込みの艦級の補強）`);
  return g;
}

/** 補強の段が替える値の今（買っていない夜）の値: 船体・照らされた時の撃つ距離・砲の毎分の発・1 発の被害・散布 m・母艦 1 隻の機の数 */
export function raidUpgradeBase(data: GameData, rules: RaidRules, a: RaidAlly): number {
  const e = a.effect!;
  const tier = a.tier ?? 'dd';
  switch (e.kind) {
    case 'ally_hull_factor':
      return raidHullHp(data, raidTierRecordId(rules, tier));
    case 'ally_torpedo_range':
      return rules.allies.litTorpedoRangeM;
    case 'ally_black_cats':
      return rules.allies.refits.av.blackCats;
    default:
      return gunOf(data, raidTierRecordId(rules, tier), e.gunId)[GUN_FIELD[e.kind]] as number;
  }
}

/** 補強の段の値（船体・被害・散布は四捨五入・毎分の発はそのまま・距離と機の数は data の値） */
export function raidUpgradeValue(data: GameData, rules: RaidRules, a: RaidAlly): number {
  const e = a.effect!;
  if (e.kind === 'ally_torpedo_range') return e.rangeM;
  if (e.kind === 'ally_black_cats') return e.count;
  const base = raidUpgradeBase(data, rules, a);
  return e.kind === 'ally_gun_rate' ? base * e.factor : Math.round(base * e.factor);
}

/** ストアのドックの説明の値（艦級ごとの今の船体と母艦 1 隻の機の数。持っている一番上の段＝出撃の写しと同じ値。rules は呼ぶ側が 1 回読む） */
export function raidStoreShipStats(data: GameData, owned: readonly string[], allies: readonly RaidAlly[], rules: RaidRules): { hull: Record<RaidTierId, number>; cats: number } {
  const hull = {} as Record<RaidTierId, number>;
  for (const t of RAID_TIER_IDS) hull[t] = raidHullHp(data, raidTierRecordId(rules, t));
  let cats = rules.allies.refits.av.blackCats;
  for (const u of raidUpgradesOwned(owned, allies)) {
    if (u.tier === null || !u.effect) continue;
    if (u.effect.kind === 'ally_hull_factor') hull[u.tier] = raidUpgradeValue(data, rules, u);
    else if (u.effect.kind === 'ally_black_cats') cats = raidUpgradeValue(data, rules, u);
  }
  return { hull, cats };
}

/** 艦級の補強を当てた data（ups が空なら d そのもの）。(艦級, 効きの形) ごとに一番強い段だけ。d は書き換えない・替えない記録は同じ物 */
export function applyRaidClassUpgrades(d: GameData, ups: readonly RaidAlly[]): GameData {
  if (ups.length === 0) return d;
  const top = new Map<string, RaidAlly>();
  for (const u of ups) {
    if (!u.effect || u.tier === null) continue;
    const key = `${u.tier}:${u.effect.kind}`;
    const p = top.get(key);
    if (!p || raidUpgradeStrength(u) > raidUpgradeStrength(p)) top.set(key, u);
  }
  const rules = getRaidRules(d);
  const raid0 = d.raid as unknown as Rec;
  const allies0 = raid0['allies'] as Rec;
  let allies = allies0;
  const recs = new Map<string, Rec>();
  for (const u of top.values()) {
    const e = u.effect!;
    if (e.kind === 'ally_torpedo_range') {
      allies = { ...allies, lit_torpedo_range_m: e.rangeM };
      continue;
    }
    if (e.kind === 'ally_black_cats') {
      const refits = allies['refits'] as Rec;
      const av = refits['av'] as Rec;
      const bc = refits['black_cat'] as Rec;
      const stagger = ((bc['stagger_s'] as number) * (av['black_cats'] as number)) / e.count;
      allies = { ...allies, refits: { ...refits, av: { ...av, black_cats: e.count }, black_cat: { ...bc, stagger_s: stagger } } };
      continue;
    }
    const id = raidTierRecordId(rules, u.tier!);
    const r0 = recs.get(id) ?? recordOf(d, id);
    const v = raidUpgradeValue(d, rules, u);
    if (e.kind === 'ally_hull_factor') {
      recs.set(id, { ...r0, hull_hp: v });
      // v0.13.1 IP3-3b（U-A25「魚雷にも耐える」）: 段の艦を沈める九三式の本数（今と同じ値なら raid.json は同じ物のまま）
      const refits = allies['refits'] as Rec;
      const tr = u.tier === 'dd' ? undefined : (refits[u.tier!] as Rec);
      if (tr !== undefined && e.torpedoHitsToSink !== undefined && e.torpedoHitsToSink !== tr['torpedo_hits_to_sink']) {
        allies = { ...allies, refits: { ...refits, [u.tier!]: { ...tr, torpedo_hits_to_sink: e.torpedoHitsToSink } } };
      }
    } else {
      const field = GUN_FIELD[e.kind];
      recs.set(id, { ...r0, guns: (r0['guns'] as readonly Rec[]).map((g) => (g['id'] === e.gunId ? { ...g, [field]: v } : g)) });
    }
  }
  if (allies === allies0 && recs.size === 0) return d;
  const raid = allies === allies0 ? d.raid : { ...raid0, allies };
  const enemies = recs.size === 0 ? d.enemies : { ...d.enemies, enemies: (d.enemies.enemies as readonly Rec[]).map((r) => recs.get(r['id'] as string) ?? r) };
  return { ...d, raid, enemies } as unknown as GameData;
}
