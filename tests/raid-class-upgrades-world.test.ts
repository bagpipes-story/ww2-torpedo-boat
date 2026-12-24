// 殴り込みの艦級の補強（v0.13.1 IP3。ユーザーの決め U-A22・U-A23）の出撃の写しと世界: 出撃の写し（config/raid-class-upgrades。copy-on-write）・ストアの説明の値（raidStoreShipStats）・
// 夜の設定と世界・駆逐艦だけの夜と、搭載機数の無い母艦の夜は今と 1 ビットも同じ（v0.13.1 IP3 の見直しで tests/raid-class-upgrades から分けた。同じ確かめ）。
// 値段と倍率は設計の既定（CLAUDE.md §2「殴り込みモード」。v0.13.1 IP3 の較正で替われば data と一緒にここも替える）。
import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../src/config/game-data';
import { applyRaidClassUpgrades, raidStoreShipStats, raidTierRecordId, raidUpgradeBase, raidUpgradeValue } from '../src/config/raid-class-upgrades';
import { getRaidRules, raidHullHp, validateRaid } from '../src/config/raid-data';
import { applyRaidUpgrades, raidUpgradeIds } from '../src/config/raid-loadout';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { runRaidNight } from '../src/core/raid-sim';
import { createRaidWorld } from '../src/core/raid-world';
import { SeededRng } from '../src/core/rng';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { ALLIES, CLASS_IDS, DD_UPS, FIT_IDS, RULES, ally, enemyOf, gunOf, lvIds, type Rec } from './raid-class-kit';

/** 駆逐艦でない艦級の追加装備（v0.13.9） */
const CLASS_FITS = FIT_IDS.filter((id) => !id.startsWith('raid_dd_'));

function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Rec)) deepFreeze(v);
  }
  return o;
}
const FROZEN = deepFreeze(JSON.parse(JSON.stringify(gameData)) as GameData);

describe('出撃の写し（config/raid-class-upgrades・raid-loadout の applyRaidUpgrades）', () => {
  const hullOf = (ids: readonly string[], t: RaidTierId): number => raidHullHp(applyRaidUpgrades(FROZEN, ids), raidTierRecordId(RULES, t));
  it('応急修理 Lv1〜5 は艦級の記録の船体（軽巡・重巡・戦艦は元の 1.2〜2 倍・水上機母艦は 1.5〜3.5 倍＝v0.13.1 IP3-3 の較正・四捨五入）。駆逐艦には効かない', () => {
    const want: Record<Exclude<RaidTierId, 'dd'>, number[]> = { cl: [1080, 1260, 1440, 1620, 1800], ca: [1320, 1540, 1760, 1980, 2200], bb: [2640, 3080, 3520, 3960, 4400], av: [1200, 1600, 2000, 2400, 2800] };
    for (const t of ['cl', 'ca', 'bb', 'av'] as const) {
      expect(lvIds(`raid_${t}_repair`, 5).map((id) => hullOf([id], t)), t).toEqual(want[t]);
      expect(hullOf(lvIds(`raid_${t}_repair`, 5), t), t).toBe(want[t][4]); // 重ねて掛けない
      expect(hullOf(lvIds(`raid_${t}_repair`, 5), 'dd'), t).toBe(300); // v0.13.1 IP3 の前は us_destroyer に掛かっていた
    }
    expect(hullOf(['raid_dd_repair_3', 'raid_cl_repair_5'], 'dd')).toBe(750);
    expect(hullOf(['raid_dd_repair_3', 'raid_cl_repair_5'], 'cl')).toBe(1800);
  });
  it('速射・超重量弾・射撃レーダー・搭載機数（ほかの砲と値はそのまま）', () => {
    const rof = (id: string, gun: string) => gunOf(applyRaidUpgrades(FROZEN, [id]), 'us_cruiser_cleveland', gun)['rof_per_min'];
    expect(lvIds('raid_cl_rapid', 3).map((id) => rof(id, 'main_152mm'))).toEqual([9, 10, 12]);
    expect(rof('raid_cl_rapid_3', 'sec_127mm')).toBe(10);
    const dmg = (id: string) => gunOf(applyRaidUpgrades(FROZEN, [id]), 'us_cruiser_baltimore', 'main_203mm')['damage'];
    expect(lvIds('raid_ca_shell', 3).map(dmg)).toEqual([105, 114, 124]);
    const disp = (id: string) => gunOf(applyRaidUpgrades(FROZEN, [id]), 'us_battleship_north_carolina', 'main_406mm')['dispersion_m'];
    expect(lvIds('raid_bb_radar', 3).map(disp)).toEqual([276, 258, 240]); // v0.13.1 IP3-3 の較正（270・240・210 から）
    expect(gunOf(applyRaidUpgrades(FROZEN, ['raid_bb_radar_3']), 'us_battleship_north_carolina', 'main_406mm')['damage']).toBe(150);
    for (const [k, id] of lvIds('raid_av_cats', 5).entries()) {
      const r = getRaidRules(applyRaidUpgrades(FROZEN, [id])).allies.refits;
      expect([r.av.blackCats, r.blackCat.staggerS], id).toEqual([k + 3, (12 * 2) / (k + 3)]);
      expect(r.blackCat.launchS).toBe(20);
    }
    // 値の読み口（ストアの行が使う）
    expect([raidUpgradeBase(gameData, RULES, ally('raid_cl_rapid')), raidUpgradeValue(gameData, RULES, ally('raid_cl_rapid_2'))]).toEqual([8, 10]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_bb_radar')), raidUpgradeValue(gameData, RULES, ally('raid_bb_radar_3'))]).toEqual([300, 240]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_av_cats')), raidUpgradeValue(gameData, RULES, ally('raid_av_cats_5'))]).toEqual([2, 7]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_dd_far')), raidUpgradeValue(gameData, RULES, ally('raid_dd_far'))]).toEqual([3300, 3800]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_ca_repair')), raidUpgradeValue(gameData, RULES, ally('raid_ca_repair_5'))]).toEqual([1100, 2200]);
  });
  it('copy-on-write: base（深く freeze）は書き換えない・替えない記録は同じ物・駆逐艦の補強が無ければ us_destroyer も同じ物・検査を通る', () => {
    const d = applyRaidUpgrades(FROZEN, CLASS_IDS);
    const classRecs = (['cl', 'ca', 'bb', 'av'] as const).map((t) => raidTierRecordId(RULES, t));
    expect(classRecs).toEqual(['us_cruiser_cleveland', 'us_cruiser_baltimore', 'us_battleship_north_carolina', 'us_seaplane_tender_curtiss']);
    (FROZEN.enemies.enemies as readonly Rec[]).forEach((r, i) => {
      const got = (d.enemies.enemies as readonly Rec[])[i]!;
      if (classRecs.includes(r['id'] as string)) expect(got, String(r['id'])).not.toBe(r);
      else expect(got, String(r['id'])).toBe(r); // us_destroyer も同じ物（駆逐艦の補強が無い）
    });
    // 替えた砲の外の砲は同じ物
    expect(gunOf(d, 'us_cruiser_cleveland', 'sec_127mm')).toBe(gunOf(FROZEN, 'us_cruiser_cleveland', 'sec_127mm'));
    expect(d.boats).toBe(FROZEN.boats);
    expect(() => validateRaid(d)).not.toThrow();
    // 船体だけなら raid.json は同じ物・搭載機数だけなら enemies は同じ物
    const hullOnly = applyRaidUpgrades(FROZEN, ['raid_ca_repair']);
    expect(hullOnly.raid).toBe(FROZEN.raid);
    const catsOnly = applyRaidUpgrades(FROZEN, ['raid_av_cats_2']);
    expect(catsOnly.enemies).toBe(FROZEN.enemies);
    expect(applyRaidClassUpgrades(FROZEN, [])).toBe(FROZEN);
    // 艦級の補強は id の表にある（?debug&custom=all・scripts の UPS）
    expect(raidUpgradeIds(gameData, CLASS_IDS)).toEqual(CLASS_IDS);
  });
  it('駆逐艦の補強だけの写しは前（v0.13.1 IP2）と同じ当て方＝同じ JSON（艦級の補強を足しても駆逐艦の値は同じ）', () => {
    for (const ids of [['raid_dd_far'], ['raid_dd_repair_3'], DD_UPS, ['raid_dd_far', 'raid_dd_repair']]) {
      const got = applyRaidUpgrades(gameData, ids);
      // 前の当て方（v0.13.0 IP2 の applyRaidUpgrades の本体＝一番遠い距離と一番大きい倍率を us_destroyer へ）
      const ups = ALLIES.filter((a) => ids.includes(a.id));
      let range = 0;
      let factor = 1;
      for (const u of ups) {
        const e = u.effect!;
        if (e.kind === 'ally_torpedo_range') range = Math.max(range, e.rangeM);
        else if (e.kind === 'ally_hull_factor') factor = Math.max(factor, e.factor);
      }
      const raid0 = gameData.raid as unknown as Rec;
      let allies = raid0['allies'] as Rec;
      if (range > 0) allies = { ...allies, lit_torpedo_range_m: range };
      const enemies = (gameData.enemies.enemies as readonly Rec[]).map((r) => (factor > 1 && r['id'] === allies['enemy_id'] ? { ...r, hull_hp: Math.round((r['hull_hp'] as number) * factor) } : r));
      const want = { ...gameData, raid: { ...raid0, allies }, enemies: { ...gameData.enemies, enemies } };
      expect(JSON.stringify(got), ids.join(',')).toBe(JSON.stringify(want));
      const withClass = applyRaidUpgrades(gameData, [...ids, ...CLASS_IDS]);
      expect(enemyOf(withClass, 'us_destroyer')).toEqual(enemyOf(got, 'us_destroyer'));
      expect(getRaidRules(withClass).allies.litTorpedoRangeM).toBe(getRaidRules(got).allies.litTorpedoRangeM);
    }
  });
  it('ストアの説明の値（raidStoreShipStats）は出撃の写しの値と同じ（200 の持ち物）', () => {
    const rng = new SeededRng(13);
    const ups = ALLIES.filter((a) => a.kind === 'upgrade').map((a) => a.id);
    for (let i = 0; i < 200; i++) {
      const owned = ups.filter(() => rng.next() < 0.3);
      const d = applyRaidUpgrades(gameData, owned);
      const st = raidStoreShipStats(gameData, owned, ALLIES, RULES);
      const r = getRaidRules(d);
      for (const t of RAID_TIER_IDS) expect(st.hull[t], `${t} ${owned.join(',')}`).toBe(raidHullHp(d, raidTierRecordId(r, t)));
      expect(st.cats, owned.join(',')).toBe(r.allies.refits.av.blackCats);
    }
    expect(raidStoreShipStats(gameData, [], ALLIES, RULES)).toEqual({ hull: { dd: 300, cl: 900, ca: 1100, bb: 2200, av: 800 }, cats: 2 });
  });
});

describe('夜の設定と世界（世界のコードは変えない）', () => {
  it('軽巡の主砲は毎分 12 発/門・戦艦の主砲の散布 240 m（観測の下 180 m）・母艦 1 隻の機 7・軽巡の船体 1,800', () => {
    const d = applyRaidUpgrades(gameData, ['raid_cl_rapid_3', 'raid_bb_radar_3', 'raid_av_cats_5', 'raid_cl_repair_5']);
    const s = buildRaidSetup(d, 1);
    const g = (k: number, id: string) => s.allyKits[k]!.gunnery.guns.find((x) => x.id === id)!;
    expect([g(RAID_TIER_CL, 'main_152mm').roundsPerMinPerGun, g(RAID_TIER_CL, 'sec_127mm').roundsPerMinPerGun]).toEqual([12, 10]);
    expect(g(RAID_TIER_BB, 'main_406mm').dispersionM).toBe(240);
    expect(s.allySpotted[RAID_TIER_BB]!.guns.find((x) => x.id === 'main_406mm')!.dispersionM).toBeCloseTo(180, 9);
    expect(g(RAID_TIER_CA, 'main_203mm').damage).toBe(95);
    expect(s.allyTiers[RAID_TIER_AV]!.blackCats).toBe(7);
    expect(s.allyKits[RAID_TIER_CL]!.hullHp).toBe(1800);
    const w = createRaidWorld(s, raidForceOf(1, 1, 'auto', [1], [RAID_TIER_CL]), 1);
    expect(w.allies[0]!.maxHp).toBe(1800);
  });
  it('搭載機数 Lv5: 母艦 1 隻は 20 + k·24/7 秒・母艦 t の最初の機は今と同じ 20 + 24t 秒', () => {
    const s = buildRaidSetup(applyRaidUpgrades(gameData, ['raid_av_cats_5']), 1);
    const one = createRaidWorld(s, raidForceOf(1, 1, 'auto', [1], [RAID_TIER_AV]), 5);
    expect(one.cats!.cats.length).toBe(7);
    one.cats!.cats.forEach((c, k) => expect(c.launchS, `${k}`).toBeCloseTo(20 + (k * 24) / 7, 9));
    const two = createRaidWorld(s, raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_AV, RAID_TIER_AV]), 5);
    expect(two.cats!.cats.length).toBe(14);
    expect([two.cats!.cats[0]!.launchS, two.cats!.cats[7]!.launchS, two.cats!.cats[7]!.tender]).toEqual([20, expect.closeTo(44, 9), 1]);
    expect(two.cats!.perTender).toBe(7);
    const base = createRaidWorld(buildRaidSetup(gameData, 1), raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_AV, RAID_TIER_AV]), 5);
    expect(base.cats!.cats.map((c) => c.launchS)).toEqual([20, 32, 44, 56]);
  });
  it('駆逐艦だけの夜は艦級の補強と軽巡から上の追加装備（v0.13.9）を全部持っても 1 ビットも同じ（1・10・18 面・4 隊＋駆逐艦 2・8 隊＋駆逐艦 4・3 夜）', () => {
    const d = applyRaidUpgrades(gameData, [...CLASS_IDS, ...CLASS_FITS]);
    for (const stage of [1, 10, 18]) {
      const a = buildRaidSetup(gameData, stage);
      const b = buildRaidSetup(d, stage);
      expect([b.allyKits[RAID_TIER_CL]!.hullHp, b.allyTiers[RAID_TIER_AV]!.blackCats, b.allyKits[0]!.hullHp]).toEqual([1800, 7, a.allyKits[0]!.hullHp]); // 写しは替わっている（駆逐艦の段だけ同じ）
      for (const [sq, dd] of [[4, 2], [8, 4]] as const) {
        const force = raidForceOf(sq, dd, 'auto', Array.from({ length: dd }, (_, k) => k + 1), Array.from({ length: dd }, () => 0));
        for (const seed of [1, 2, 3]) expect(JSON.stringify(runRaidNight(b, force, seed)), `${stage} ${sq}+${dd} ${seed}`).toBe(JSON.stringify(runRaidNight(a, force, seed)));
      }
    }
  }, 600000);
  it('母艦の夜も搭載機数と母艦の応急修理と母艦の追加装備が無ければ同じ（軽巡・重巡・戦艦の補強と追加装備は効かない）', () => {
    const d = applyRaidUpgrades(gameData, [...CLASS_IDS, ...CLASS_FITS].filter((id) => !id.startsWith('raid_av_')));
    for (const stage of [1, 10]) {
      const a = buildRaidSetup(gameData, stage);
      const b = buildRaidSetup(d, stage);
      const force = raidForceOf(4, 2, 'auto', [1, 2], [0, RAID_TIER_AV]);
      for (const seed of [1, 2]) expect(JSON.stringify(runRaidNight(b, force, seed)), `${stage} ${seed}`).toBe(JSON.stringify(runRaidNight(a, force, seed)));
    }
  }, 600000);
});
