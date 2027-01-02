// 殴り込みの出撃の data（config/raid-loadout）: 買った補強だけを raid.json・boats.json・torpedoes.json・enemies.json の写しに当てる。補強が無ければ base そのもの＝世界は 1 ビットも同じ・写しは base を書き換えない。
// v0.14.0（ユーザーの要望「シナリオと殴り込みは別にしましょう。シナリオ購入分はシナリオでのみ装備可能。殴り込みはまた新しく購入」）: 任務の装備（ストアの「艇の装備」）は殴り込みに効かない。
//   帯を測る raid.json の sim.gear は魚雷艇の補強の最初の段 3 つ＝前の版で任務の機関の整備・大型煙幕・Mk 13 を積んだ夜と 1 ビットも同じ。魚雷艇の補強の表・値・鎖・時代は tests/raid-boat-upgrades。
// v0.10.3 S2（ユーザーの決め U-A9）: 駆逐艦の補強（遠距離雷撃＝raid.json の allies.lit_torpedo_range_m〔v0.10.3 IP1〕・応急修理＝味方の駆逐艦の hull_hp）。配線（raid-scene・raid-hud-scene・編成の画面）も確かめる。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boatWithStoreEffect } from '../src/config/custom-loadout';
import { gameData, type GameData } from '../src/config/game-data';
import { raidHullHp, validateRaid } from '../src/config/raid-data';
import { raidSimData, raidSimGear, raidSortieData, raidUpgradeIds } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { getStoreCatalogue, storeItemById } from '../src/config/store-data';
import { runRaidNight } from '../src/core/raid-sim';
import { RAID_END_NONE, type RaidSetup } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

type Rec = Record<string, unknown>;
const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const CAT = getStoreCatalogue(gameData);
const ALL = CAT.items.map((x) => x.id);
const GEAR3 = ['raid_pt_engine', 'raid_pt_smoke', 'raid_pt_mk13'];
const boatOf = (d: GameData, id: string): Rec => (d.boats.boats as readonly Rec[]).find((b) => b['id'] === id)!;
function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Rec)) deepFreeze(v);
  }
  return o;
}
const FROZEN = deepFreeze(JSON.parse(JSON.stringify(gameData)) as GameData);

describe('任務の装備は殴り込みに効かない（v0.14.0）', () => {
  it('ストアの艇の装備の 9 品はどれも殴り込みの補強でない＝出撃の data は base そのもの（同じ参照）・夜も 1 ビットも同じ', () => {
    expect(ALL).toHaveLength(9);
    expect(raidUpgradeIds(gameData, ALL)).toEqual([]);
    expect(raidSortieData(gameData, ALL)).toBe(gameData);
    expect(raidSortieData(gameData, [])).toBe(gameData);
    const a = runRaidNight(buildRaidSetup(gameData, 1), raidForceOf(2, 0, 'auto'), 7);
    const b = runRaidNight(buildRaidSetup(raidSortieData(gameData, ALL), 1), raidForceOf(2, 0, 'auto'), 7);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    // 一緒に持っていても、効くのは殴り込みの補強だけ
    expect(JSON.stringify(raidSortieData(gameData, [...ALL, 'raid_pt_engine']))).toBe(JSON.stringify(raidSortieData(gameData, ['raid_pt_engine'])));
  });
});

describe('帯を測る装備（raid.json の sim.gear。v0.10.3 S3・ユーザーの決め U-A10。v0.14.0 から魚雷艇の補強の最初の段）', () => {
  const withSimGear = (gear: unknown): GameData => {
    const raid = JSON.parse(JSON.stringify(gameData.raid)) as Rec;
    (raid['sim'] as Rec)['gear'] = gear;
    return { ...gameData, raid } as unknown as GameData;
  };
  it('魚雷艇の補強 3 つ（機関・大型煙幕・Mk 13 の最初の段）＝前の版が任務の装備 3 品で作った写しと 1 バイトも同じ（Elco 80 は 41 kt・加速 ×1.1・煙幕 8 秒／15 秒・魚雷は 4 本のまま・型は Mk 13）', () => {
    expect(raidSimGear(gameData)).toEqual(GEAR3);
    const d = raidSimData(FROZEN); // 深く freeze した base を書き換えない
    // 前の版（v0.10.3〜v0.13.20 の applyRaidGear）の当て方: 表の順に 煙幕 → 魚雷の型 → 機関
    const eff = (id: string) => storeItemById(CAT, id)!.effect;
    const raid0 = gameData.raid as unknown as Rec;
    const b0 = boatOf(gameData, 'us_elco80');
    const b1 = boatWithStoreEffect(boatWithStoreEffect(b0, eff('smoke_large')), eff('engine_tuned'));
    const mk13 = eff('torp_mk13');
    expect(mk13).toEqual({ kind: 'mission_torpedo', torpedoId: 'us_mk13' });
    const want = {
      ...gameData,
      boats: { ...gameData.boats, boats: (gameData.boats.boats as readonly Rec[]).map((b) => (b === b0 ? b1 : b)) },
      raid: { ...raid0, player: { ...(raid0['player'] as Rec), torpedo_id: 'us_mk13' } },
    };
    expect(JSON.stringify(d)).toBe(JSON.stringify(want));
    expect([boatOf(d, 'us_elco80')['speed_max_kt'], (boatOf(d, 'us_elco80')['torpedoes'] as Rec)['count']]).toEqual([41, 4]);
    expect(d.torpedoes).toBe(FROZEN.torpedoes);
    expect(d.missionsSeed).toBe(FROZEN.missionsSeed); // 任務の data は触らない
    expect(boatOf(d, 'us_elco77')).toBe(boatOf(FROZEN, 'us_elco77'));
    const empty = withSimGear([]);
    expect(raidSimData(empty)).toBe(empty); // 空なら写しを作らない（装備なしで測る）
  });
  it('壊れた sim.gear は止まる: 殴り込みの補強でない品（任務の装備・隊）・表に無い品（raidSimGear）・重なり・文字でない（V-G の形）', () => {
    for (const bad of ['engine_tuned', 'raid_squad_2', 'nope']) expect(() => raidSimGear(withSimGear(['raid_pt_engine', bad])), bad).toThrow(`殴り込みの補強でない品がある（${bad}）`);
    expect(() => validateRaid(withSimGear(['raid_pt_engine', 'raid_pt_engine']))).toThrow('sim.gear');
    expect(() => validateRaid(withSimGear([1]))).toThrow('sim.gear');
    expect(() => validateRaid(withSimGear('raid_pt_engine'))).toThrow('sim.gear');
  });
});

describe('駆逐艦の補強（v0.10.3 S2）', () => {
  const UPS = ['raid_dd_far', 'raid_dd_repair'];
  const ALLY_IDS = getRaidAllyCatalogue(gameData).allies.map((a) => a.id);
  const REPAIRS = ['raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4', 'raid_dd_repair_5'];
  const lvIds = (head: string, n: number): string[] => Array.from({ length: n }, (_, k) => (k === 0 ? head : `${head}_${k + 1}`));
  const CLASS_UPS = [
    ...lvIds('raid_cl_rapid', 3), ...lvIds('raid_cl_repair', 5), ...lvIds('raid_ca_shell', 3), ...lvIds('raid_ca_repair', 5),
    ...lvIds('raid_bb_radar', 3), ...lvIds('raid_bb_repair', 5), ...lvIds('raid_av_cats', 5), ...lvIds('raid_av_repair', 5),
  ];
  const FIT_UPS = [
    'dd_sonar', 'dd_cic', 'dd_warhead', 'cl_flashless', 'cl_star', 'cl_reach', 'ca_ready', 'ca_pump', 'ca_vt', 'bb_tds', 'bb_battery', 'bb_power', 'av_radar', 'av_call', 'av_bomb',
  ].flatMap((k) => lvIds(`raid_${k}`, k === 'bb_tds' ? 2 : 3));
  const PT_UPS = ['engine', 'smoke', 'mk13', 'hull', 'rocket'].flatMap((k) => lvIds(`raid_pt_${k}`, 3));
  const enemyOf = (d: GameData, id: string): Rec => (d.enemies.enemies as readonly Rec[]).find((r) => r['id'] === id)!;
  it('補強の id は表の順（補強でない品・表に無い id は落とす）。補強なしは base そのもの', () => {
    expect(raidUpgradeIds(gameData, ALLY_IDS)).toEqual(['raid_dd_far', ...REPAIRS, ...CLASS_UPS, ...FIT_UPS, ...PT_UPS]); // v0.13.0 IP1: 応急修理 Lv1〜5・v0.13.1 IP3: 艦級の補強 34 品・v0.13.9: 追加装備 44 品・v0.14.0: 魚雷艇の補強 15 品（表の順）
    expect(raidUpgradeIds(gameData, ['raid_dd_repair', 'nope', 'raid_destroyer_1', 'engine_tuned', 'raid_dd_far'])).toEqual(UPS);
    expect(raidSortieData(gameData, [])).toBe(gameData);
    expect(raidSortieData(gameData, ['raid_destroyer_1', 'raid_squad_2', 'engine_tuned'])).toBe(gameData);
  });
  it('写し: 照らされている時の撃つ距離 3,300 → 3,800 m（照らされていない時の 3,300 m は同じ。v0.10.3 IP1）・味方の駆逐艦の船体 300 → 450。base（深く freeze）は書き換えない・ほかの艦の記録は同じ物・検査（V-G4 の射程の内）を通る', () => {
    const d = raidSortieData(FROZEN, UPS);
    const r0 = validateRaid(FROZEN);
    const r = validateRaid(d);
    expect([r0.allies.litTorpedoRangeM, r.allies.litTorpedoRangeM, r0.allies.torpedoRangeM, r.allies.torpedoRangeM]).toEqual([3300, 3800, 3300, 3300]);
    expect([raidHullHp(FROZEN, r0.allies.enemyId), raidHullHp(d, r.allies.enemyId)]).toEqual([300, 450]);
    expect(enemyOf(d, 'ijn_destroyer')).toBe(enemyOf(FROZEN, 'ijn_destroyer'));
    expect(d.boats).toBe(FROZEN.boats);
    // 1 つずつも効く・魚雷艇の補強と重ねる（raidSortieData＝魚雷艇 → 友軍艦）
    expect(validateRaid(raidSortieData(FROZEN, ['raid_dd_far'])).allies.litTorpedoRangeM).toBe(3800);
    expect(raidHullHp(raidSortieData(FROZEN, ['raid_dd_far']), 'us_destroyer')).toBe(300);
    expect(raidHullHp(raidSortieData(FROZEN, ['raid_dd_repair']), 'us_destroyer')).toBe(450);
    const both = raidSortieData(FROZEN, ['raid_pt_engine', ...UPS]);
    expect([validateRaid(both).allies.litTorpedoRangeM, raidHullHp(both, 'us_destroyer'), boatOf(both, 'us_elco80')['speed_max_kt']]).toEqual([3800, 450, (boatOf(FROZEN, 'us_elco80')['speed_max_kt'] as number) + 2]);
    // 夜の設定に入る
    const su = buildRaidSetup(d, 1);
    expect([su.rules.allies.litTorpedoRangeM, su.rules.allies.torpedoRangeM, su.ally.hullHp]).toEqual([3800, 3300, 450]);
  });
  it('駆逐艦を出さない夜は補強があっても 1 ビットも同じ。出す夜は効く（全戦力の 1 面で砲で沈む駆逐艦が減る）', () => {
    const base = buildRaidSetup(gameData, 1);
    const su = buildRaidSetup(raidSortieData(gameData, UPS), 1);
    for (const seed of [3, 11]) expect(JSON.stringify(runRaidNight(su, raidForceOf(2, 0, 'auto'), seed)), `${seed}`).toBe(JSON.stringify(runRaidNight(base, raidForceOf(2, 0, 'auto'), seed)));
    // v0.10.3 IP3 から砲で沈むのは主砲 2〜3 発（応急修理で 3〜4 発）だけで、多くは九三式 1 本で沈む（応急修理は九三式に効かない）＝沈む数の全部ではなく、砲で沈んだ数を比べる
    const gunLost = (setup: RaidSetup): number => {
      let n = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const w = createRaidWorld(setup, raidForceOf(4, 3, 'auto'), seed);
        while (stepRaidWorld(w) === RAID_END_NONE);
        for (const a of w.allies) if (!a.afloat && a.torpedoHitsTaken === 0) n++;
      }
      return n;
    };
    expect(gunLost(su)).toBeLessThan(gunLost(base));
  }, 60_000);
  it('応急修理 Lv1〜5（v0.13.0 IP1・IP2）: 1 段ごとに元の船体の 0.5 倍を足す（300 → 450・600・750・900・1,050）・効くのは持っている一番上の段だけ（掛け合わせない）・並びに依らない', () => {
    expect(REPAIRS.map((id) => raidHullHp(raidSortieData(FROZEN, [id]), 'us_destroyer'))).toEqual([450, 600, 750, 900, 1050]);
    expect(raidHullHp(raidSortieData(FROZEN, REPAIRS), 'us_destroyer')).toBe(1050);
    expect(raidHullHp(raidSortieData(FROZEN, ['raid_dd_repair_5', 'raid_dd_repair', 'raid_dd_far']), 'us_destroyer')).toBe(1050);
    expect(raidHullHp(raidSortieData(FROZEN, ['raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3']), 'us_destroyer')).toBe(750);
    const d = raidSortieData(FROZEN, ['raid_dd_far', 'raid_dd_repair_5']);
    expect(validateRaid(d).allies.litTorpedoRangeM).toBe(3800);
    expect(buildRaidSetup(d, 1)).toBeTruthy();
  });
});

describe('配線（ソース）', () => {
  it('戦闘: 持っている補強だけを写しに当ててから規則と夜を組む（?debug の all は補強の表の全部）・HUD に「［カスタム］」は出ない', () => {
    const r = src('scenes/raid-scene.ts');
    const u = r.indexOf('    const upgrades = raidUpgradeIds(base, r0.upgrades.includes(DEBUG_CUSTOM_ALL) ? getRaidAllyCatalogue(base).allies.map((x) => x.id) : r0.upgrades);\n');
    expect(u).toBeGreaterThan(0);
    const sd = r.indexOf('    const sortie = raidSortieData(base, upgrades);\n');
    expect(sd).toBeGreaterThan(u);
    // v0.10.4 S2a: ?debug&raid の &noair は夜の水上機を切った写し（ふだんは sortie そのもの）
    const dd = r.indexOf('    const data = DEBUG_RAID_NOAIR ? raidDataNoAir(sortie) : sortie;');
    expect(dd).toBeGreaterThan(sd);
    expect(r.indexOf('    const rules = validateRaid(data);\n')).toBeGreaterThan(dd);
    expect(r).toContain('raidStartChecked(rules, r0.stage, r0.squads, r0.destroyers, r0.doctrine, r0.seed, r0.reseed, upgrades, r0.docks, r0.dockTiers));'); // v0.13.1 S2: ドックの段
    // 直行の夜の &ups= と前からの &custom= は同じ口（任務の装備の id は補強の表で落ちる）
    expect(r).toContain('upgrades: [...(DEBUG_CUSTOM_ITEMS ?? []), ...(DEBUG_RAID_UPS ?? [])],');
    expect(src('scenes/raid-hud-scene.ts')).not.toContain('CARD_BADGE');
  });
  it('編成の画面: 「装備」の入り切りは無い。補強は持っていればいつも出撃の値へ（?debug&ups の写しも。systems/raid-entry）', () => {
    const m = src('scenes/raid-menu-scene.ts');
    expect(m).toContain('    const ups = raidUpgradesHeld(this.data0);\n');
    expect(m).toContain('reseed: true, upgrades: this.upgradeIds, docks, dockTiers: this.dockTiers };'); // v0.13.1 S2: ドックの段
    for (const f of ['scenes/raid-menu-scene.ts', 'scenes/raid-scene.ts', 'scenes/raid-hud-scene.ts', 'systems/raid-start.ts', 'systems/raid-storage.ts', 'core/raid-progress.ts', 'config/raid-loadout.ts']) {
      const code = src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      for (const word of ['equippedStoreItems', 'getStoreCatalogue', 'loadoutBtn', 'gearIds', 'applyRaidGear']) expect(code.includes(word), `${f} ${word}`).toBe(false);
    }
  });
});
