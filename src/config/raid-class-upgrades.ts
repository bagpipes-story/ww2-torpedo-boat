// 殴り込みの艦級の補強（v0.13.1 IP3。ユーザーの決め U-A22「艦級ごとの改良」＝軽巡 速射・重巡 超重量弾・戦艦 射撃レーダー・水上機母艦 搭載機数と、どの艦級も応急修理。
// U-A23「艦級ごと」＝1 回買えばその艦級のどのドックの艦にも効く）を出撃の data の写しに当てる。効くのは (艦級, 効きの形) ごとに一番強い段だけ（重ねて掛けない）。
// 当てる所: 艦級の記録（raid.json の allies.refits.<段>.enemy_id の enemies.json の記録）の hull_hp・砲 gun_id の rof_per_min・damage・dispersion_m と、
// 搭載機数は allies.refits.av.black_cats と allies.refits.black_cat.stagger_s（stagger × 今の機数 ÷ 新しい機数＝母艦ごとの最初の機は今と同じ秒に飛ぶ）。
// v0.13.1 IP3-3b（ユーザーの決め U-A25）: 応急修理の torpedo_hits_to_sink は allies.refits.<段>.torpedo_hits_to_sink（今は水上機母艦の鎖だけ）。
// 世界のコードは変えない（systems/raid-ally-setup が写しの記録から kit・観測の砲・母艦の機の数を組む）。駆逐艦の段（tier dd）の遠距離雷撃と応急修理は config/raid-loadout の今の当て方のまま。
// v0.13.9（ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 艦級ごとの追加装備 15 品もここで当てる（駆逐艦の 3 品も）。
//   世界が新しく読む値は allies.fittings（買っていない値で置いてある＝V-G12。core/raid-fittings）へ、今ある値を替える品は記録の砲・allies.torpedo_spread_deg・allies.refits.<段>・
//   allies.refits.black_cat へ。値の向き（小さいほど強い形）は core/raid-ally-effects の RAID_LOWER_IS_BETTER。
// base は書き換えない（copy-on-write。替えない記録は同じ物）。window を読まない（tests と scripts から読める）。呼ぶのは出撃の時とストアの画面の create だけ。
import type { GameData } from './game-data';
import { getRaidRules, raidHullHp } from './raid-data';
import { raidBoatUpgradeBase, raidBoatUpgradeSecondBase, raidBoatUpgradeSecondValue, raidBoatUpgradeValue } from './raid-boat-upgrades';
import { raidUpgradeStrength, raidUpgradesOwned, type RaidAlly } from '../core/raid-allies';
import { isRaidBoatEffect } from '../core/raid-boat-effects';
import { raidEffectNumber } from '../core/raid-ally-effects';
import type { RaidRules } from '../core/raid-data';
import { raidPowerKept } from '../core/raid-fittings';
import { RAID_TIER_IDS, type RaidTierId } from '../core/raid-refit';
import { mpsToKt } from '../core/units';

type Rec = Record<string, unknown>;

/** 1 つの砲の 1 つの値に掛ける効きの形 → 記録の砲の鍵（v0.13.9: CIC は主砲の散布・即応弾は両用砲の毎分の発） */
const GUN_FIELD = { ally_gun_rate: 'rof_per_min', ally_gun_damage: 'damage', ally_gun_dispersion: 'dispersion_m', ally_cic: 'dispersion_m', ally_ready_ammo: 'rof_per_min' } as const;
/** 傷みの段の番号（core/raid-damage の 0〜2）の大破 */
const HEAVY = 2;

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

/**
 * 補強の段が替える値の今（買っていない夜）の値: 船体・照らされた時の撃つ距離・砲の毎分の発・1 発の被害・散布 m・母艦 1 隻の機の数。
 * v0.13.9: 追加装備は 命中 1 本の本数・受ける敵弾 %・星弾の散布 %・砲の届く距離 m・沈む九三式の本数・大破の砲の速さ %・発進の秒・爆弾の被害。
 * 買うまで無い働き（水中聴音・排水ポンプ・VT 信管・両用砲の別の組・旗艦を照らす求め）は null＝画面は前の値と矢印を出さない
 */
export function raidUpgradeBase(data: GameData, rules: RaidRules, a: RaidAlly): number | null {
  const e = a.effect!;
  if (isRaidBoatEffect(e)) return raidBoatUpgradeBase(data, rules, e); // v0.14.0: 魚雷艇の補強
  const tier = a.tier ?? 'dd';
  const al = rules.allies;
  switch (e.kind) {
    case 'ally_hull_factor':
      return raidHullHp(data, raidTierRecordId(rules, tier));
    case 'ally_torpedo_range':
      return al.litTorpedoRangeM;
    case 'ally_black_cats':
      return al.refits.av.blackCats;
    case 'ally_sonar':
    case 'ally_pump':
    case 'ally_ship_aa':
    case 'ally_second_battery':
    case 'ally_cat_call':
      return null;
    case 'ally_warhead':
      return al.fittings.warheadFactor;
    case 'ally_flashless':
      return Math.round(100 * al.fittings.flashlessHitLength);
    case 'ally_star_shell':
      return Math.round(100 * al.fittings.star.dispersionFactor);
    case 'ally_gun_reach':
      return gunOf(data, raidTierRecordId(rules, tier), e.gunId)['effective_night_m'] as number;
    case 'ally_torpedo_hits':
      return tier === 'dd' ? rules.enemy.torpedoAttack.hitsToSinkAlly : al.refits[tier].torpedoHitsToSink;
    case 'ally_power':
      return Math.round(100 * rules.damage.allies.gunRate[HEAVY]!);
    case 'ally_cat_radar':
      return al.refits.blackCat.launchS;
    case 'ally_cat_bomb':
      return al.refits.blackCat.bombDamage;
    default:
      return gunOf(data, raidTierRecordId(rules, tier), e.gunId)[GUN_FIELD[e.kind]] as number;
  }
}

/** 補強の段の値（船体・被害・散布・% は四捨五入・毎分の発と本数の倍率はそのまま・距離と数と秒は data の値） */
export function raidUpgradeValue(data: GameData, rules: RaidRules, a: RaidAlly): number {
  const e = a.effect!;
  if (isRaidBoatEffect(e)) return raidBoatUpgradeValue(data, rules, e);
  switch (e.kind) {
    case 'ally_flashless':
    case 'ally_star_shell':
      return Math.round(100 * e.factor);
    case 'ally_gun_reach':
      return raidUpgradeBase(data, rules, a)! + e.addM;
    case 'ally_power':
      return Math.round(100 * raidPowerKept(rules.damage.allies.gunRate[HEAVY]!, e.keep));
    case 'ally_gun_rate':
    case 'ally_ready_ammo':
      return raidUpgradeBase(data, rules, a)! * e.factor;
    case 'ally_hull_factor':
    case 'ally_gun_damage':
    case 'ally_gun_dispersion':
    case 'ally_cic':
      return Math.round(raidUpgradeBase(data, rules, a)! * e.factor);
    default:
      return raidEffectNumber(e);
  }
}

/**
 * 2 つ目の数（v0.13.9。ストアの説明の列の 2 つ目の升）の今の値と段の値: CIC＝10 本の魚雷の隣どうしの間隔 度（扇の全体の幅ではない）・応急電源＝大破の速力 %・対水上レーダー＝機の速さ kt・九三式の本数を持つ応急修理
 * （水上機母艦。ユーザーの決め U-A25）＝沈む本数・v0.14.0 の魚雷艇は煙幕の次までの秒とロケット弾の止まる秒。無い形は null（どちらも）
 */
export function raidUpgradeSecondBase(data: GameData, rules: RaidRules, a: RaidAlly): number | null {
  const e = a.effect!;
  if (isRaidBoatEffect(e)) return raidBoatUpgradeSecondBase(data, rules, e);
  const al = rules.allies;
  if (e.kind === 'ally_cic') return al.torpedoSpreadDeg;
  if (e.kind === 'ally_power') return Math.round(100 * rules.damage.allies.speed[HEAVY]!);
  if (e.kind === 'ally_cat_radar') return Math.round(mpsToKt(al.refits.blackCat.speedMps));
  return e.kind === 'ally_hull_factor' && e.torpedoHitsToSink !== undefined && a.tier !== null && a.tier !== 'dd' ? al.refits[a.tier].torpedoHitsToSink : null;
}
export function raidUpgradeSecondValue(rules: RaidRules, a: RaidAlly): number | null {
  const e = a.effect!;
  if (isRaidBoatEffect(e)) return raidBoatUpgradeSecondValue(e);
  if (e.kind === 'ally_cic') return e.spreadDeg;
  if (e.kind === 'ally_power') return Math.round(100 * raidPowerKept(rules.damage.allies.speed[HEAVY]!, e.keep));
  if (e.kind === 'ally_cat_radar') return Math.round(mpsToKt(e.speedMps));
  return e.kind === 'ally_hull_factor' ? (e.torpedoHitsToSink ?? null) : null;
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
    if (!u.effect || u.tier === null || isRaidBoatEffect(u.effect)) continue; // 魚雷艇の補強は config/raid-boat-upgrades
    const key = `${u.tier}:${u.effect.kind}`;
    const p = top.get(key);
    if (!p || raidUpgradeStrength(u) > raidUpgradeStrength(p)) top.set(key, u);
  }
  const rules = getRaidRules(d);
  const raid0 = d.raid as unknown as Rec;
  const allies0 = raid0['allies'] as Rec;
  let allies = allies0;
  const recs = new Map<string, Rec>();
  /** 艦級の記録の写し（前に当てた段の上に重ねる） */
  const recOf = (t: RaidTierId): Rec => recs.get(raidTierRecordId(rules, t)) ?? recordOf(d, raidTierRecordId(rules, t));
  const setGuns = (t: RaidTierId, of: (g: Rec) => Rec): void => {
    const r0 = recOf(t);
    recs.set(raidTierRecordId(rules, t), { ...r0, guns: (r0['guns'] as readonly Rec[]).map(of) });
  };
  /** allies.refits.<鍵> と allies.fittings の写しに足す */
  const setRefit = (key: string, p: Rec): void => {
    const refits = allies['refits'] as Rec;
    allies = { ...allies, refits: { ...refits, [key]: { ...(refits[key] as Rec), ...p } } };
  };
  const setFit = (p: Rec): void => {
    allies = { ...allies, fittings: { ...(allies['fittings'] as Rec), ...p } };
  };
  const fitOf = (key: string): Rec => (allies['fittings'] as Rec)[key] as Rec;
  const refitOf = (key: string): Rec => (allies['refits'] as Rec)[key] as Rec;
  for (const u of top.values()) {
    const e = u.effect!;
    const t = u.tier!;
    if (isRaidBoatEffect(e)) continue;
    switch (e.kind) {
      case 'ally_torpedo_range':
        allies = { ...allies, lit_torpedo_range_m: e.rangeM };
        break;
      case 'ally_black_cats': {
        const stagger = ((refitOf('black_cat')['stagger_s'] as number) * (refitOf('av')['black_cats'] as number)) / e.count;
        setRefit('av', { black_cats: e.count });
        setRefit('black_cat', { stagger_s: stagger });
        break;
      }
      case 'ally_hull_factor':
        recs.set(raidTierRecordId(rules, t), { ...recOf(t), hull_hp: raidUpgradeValue(d, rules, u) });
        // v0.13.1 IP3-3b（U-A25「魚雷にも耐える」）: 段の艦を沈める九三式の本数（今と同じ値なら raid.json は同じ物のまま）
        if (t !== 'dd' && e.torpedoHitsToSink !== undefined && e.torpedoHitsToSink !== refitOf(t)['torpedo_hits_to_sink']) setRefit(t, { torpedo_hits_to_sink: e.torpedoHitsToSink });
        break;
      // v0.13.9: 追加装備。世界が新しく読む値は fittings へ
      case 'ally_sonar':
        setFit({ sonar_hear_m: e.hearM });
        break;
      case 'ally_warhead':
        setFit({ warhead_factor: e.factor });
        break;
      case 'ally_flashless':
        setFit({ flashless_hit_length: e.factor });
        break;
      case 'ally_star_shell':
        setFit({ star_shell: { ...fitOf('star_shell'), dispersion_factor: e.factor } });
        break;
      case 'ally_pump':
        setFit({ pump_hull_per_min: e.pctPerMin });
        break;
      case 'ally_ship_aa':
        setFit({ aa_range_m: e.rangeM });
        break;
      case 'ally_second_battery':
        setFit({ second_battery: { ...fitOf('second_battery'), mounts: e.mounts } });
        break;
      case 'ally_power':
        setFit({ power_keep: e.keep });
        break;
      case 'ally_cat_call':
        setFit({ flag_call_s: e.everyS });
        break;
      // 今ある値を替える品
      case 'ally_torpedo_hits':
        setRefit(t, { torpedo_hits_to_sink: e.hits });
        break;
      case 'ally_cat_radar':
        setRefit('black_cat', { launch_s: e.launchS, speed_mps: e.speedMps });
        break;
      case 'ally_cat_bomb':
        setRefit('black_cat', { bomb_damage: e.damage });
        break;
      case 'ally_gun_reach':
        // Mk 8 レーダー: 砲を撃つ距離・見張り・記録の砲みなの夜の有効射程を同じだけ延ばし、散布は射程の比で広げる（同じ距離の当たりやすさは今のまま）
        setRefit(t, { sight_m: (refitOf(t)['sight_m'] as number) + e.addM, gun_range_m: (refitOf(t)['gun_range_m'] as number) + e.addM });
        setGuns(t, (g) => {
          const m = g['effective_night_m'] as number;
          return { ...g, effective_night_m: m + e.addM, dispersion_m: Math.round(((g['dispersion_m'] as number) * (m + e.addM)) / m) };
        });
        break;
      default: {
        if (e.kind === 'ally_cic') allies = { ...allies, torpedo_spread_deg: e.spreadDeg };
        const v = raidUpgradeValue(d, rules, u);
        const field = GUN_FIELD[e.kind];
        setGuns(t, (g) => (g['id'] === e.gunId ? { ...g, [field]: v } : g));
      }
    }
  }
  if (allies === allies0 && recs.size === 0) return d;
  const raid = allies === allies0 ? d.raid : { ...raid0, allies };
  const enemies = recs.size === 0 ? d.enemies : { ...d.enemies, enemies: (d.enemies.enemies as readonly Rec[]).map((r) => recs.get(r['id'] as string) ?? r) };
  return { ...d, raid, enemies } as unknown as GameData;
}
