// 殴り込みの出撃の data（v0.10.3 S1。config/raid-loadout）: ユーザーの決め U1「買った装備は全任務（やり直し）と後の殴り込みで使える」。ストアの艇の装備のうち殴り込みの艇（Elco 80）に
// 効くのは 3 品（機関の整備・大型煙幕・Mk 13。v0.10.3 IP1 で魚雷架台 6 基を外した＝殴り込みの艇は 4 本固定）だけ・デフォルト（効く品なし）は base そのもの＝世界は 1 ビットも同じ・写しは base を書き換えない・夜が組めて効きが出る。
// 編成の画面の「装備」の文の幅と、配線（raid-scene・raid-hud-scene）も確かめる。
// v0.10.3 S2（ユーザーの決め U-A9）: 駆逐艦の補強（遠距離雷撃＝raid.json の allies.lit_torpedo_range_m〔v0.10.3 IP1〕・応急修理＝味方の駆逐艦の hull_hp）も写しに当てる（raidSortieData＝装備 → 補強）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boatWithStoreEffect } from '../src/config/custom-loadout';
import { gameData, type GameData } from '../src/config/game-data';
import { raidHullHp, validateRaid } from '../src/config/raid-data';
import { RAID_GEAR_KINDS, applyRaidGear, applyRaidUpgrades, raidEffectiveGear, raidSimData, raidSimGear, raidSortieData, raidUpgradeIds } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { RAID_MENU_LOADOUT_DEFAULT_SUB_JA, RAID_MENU_LOADOUT_PX, RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX, RAID_MENU_LOADOUT_W } from '../src/config/raid-menu-config';
import { BRIEF_LOADOUT_CUSTOM_JA, BRIEF_LOADOUT_DEFAULT_JA } from '../src/config/store-layout-config';
import { getStoreCatalogue, storeItemById } from '../src/config/store-data';
import { runRaidNight } from '../src/core/raid-sim';
import { RAID_END_NONE, type RaidSetup } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { loadoutSubJa } from '../src/ui/store-texts';
import { textWidthPx } from './pt-ui-kit';

type Rec = Record<string, unknown>;
const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const CAT = getStoreCatalogue(gameData);
const ALL = CAT.items.map((x) => x.id);
const GEAR3 = ['smoke_large', 'torp_mk13', 'engine_tuned'];
const boatOf = (d: GameData, id: string): Rec => (d.boats.boats as readonly Rec[]).find((b) => b['id'] === id)!;
function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Rec)) deepFreeze(v);
  }
  return o;
}
const FROZEN = deepFreeze(JSON.parse(JSON.stringify(gameData)) as GameData);

describe('殴り込みで効く艇の装備（config/raid-loadout）', () => {
  it('効く形は 3 つ（機関・煙幕・魚雷の型）＝ストアの 9 品のうち 3 品（品の表の順）。燃料・魚雷架台 6 基（v0.10.3 IP1）・37mm・40mm・レーダー・乗員は効かない', () => {
    expect(RAID_GEAR_KINDS).toEqual(['boat_engine', 'boat_smoke', 'mission_torpedo']);
    expect(validateRaid(gameData).player.boatId).toBe('us_elco80');
    expect(raidEffectiveGear(gameData, ALL)).toEqual(GEAR3);
    for (const id of ['fuel_tank', 'torp_rack6', 'gun_37mm', 'gun_40mm', 'radar_so', 'crew_veteran']) expect(raidEffectiveGear(gameData, [id]), id).toEqual([]);
    expect(raidEffectiveGear(gameData, ['nope', 'engine_tuned', 'engine_tuned'])).toEqual(['engine_tuned']);
  });
  it('デフォルト（効く品なし）は base そのもの（同じ参照）＝夜の設定も世界も 1 ビットも同じ', () => {
    expect(applyRaidGear(gameData, [])).toBe(gameData);
    expect(applyRaidGear(gameData, ['fuel_tank', 'radar_so', 'crew_veteran'])).toBe(gameData);
    const a = runRaidNight(buildRaidSetup(gameData, 1), raidForceOf(2, 0, 'auto'), 7);
    const b = runRaidNight(buildRaidSetup(applyRaidGear(gameData, ['fuel_tank']), 1), raidForceOf(2, 0, 'auto'), 7);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it('3 品の写し: Elco 80 は 41 kt・加速 ×1.1・魚雷は 4 本のまま（架台 6 基は殴り込みで効かない。v0.10.3 IP1）・煙幕 8 秒／15 秒、殴り込みの魚雷は Mk 13。base（深く freeze）は書き換えない・ほかの艇は同じ物', () => {
    const d = applyRaidGear(FROZEN, ALL);
    const b0 = boatOf(FROZEN, 'us_elco80');
    const b = boatOf(d, 'us_elco80');
    expect(b['speed_max_kt']).toBe((b0['speed_max_kt'] as number) + 2);
    expect(b['accel_mps2']).toBeCloseTo((b0['accel_mps2'] as number) * 1.1, 10);
    expect((b['torpedoes'] as Rec)['count']).toBe(4);
    expect(b['torpedoes']).toBe(b0['torpedoes']); // 魚雷の記録は同じ物（写さない）
    expect([(b['smoke'] as Rec)['duration_s'], (b['smoke'] as Rec)['cooldown_s']]).toEqual([8, 15]);
    expect(((d.raid as unknown as Rec)['player'] as Rec)['torpedo_id']).toBe('us_mk13');
    expect(((FROZEN.raid as unknown as Rec)['player'] as Rec)['torpedo_id']).toBe('us_mk8');
    expect(boatOf(d, 'us_elco77')).toBe(boatOf(FROZEN, 'us_elco77'));
    expect(d.missionsSeed).toBe(FROZEN.missionsSeed); // 任務の data は触らない
    // 艇の直しは任務と同じ関数（config/custom-loadout の boatWithStoreEffect）
    const eng = storeItemById(CAT, 'engine_tuned')!.effect;
    expect(boatWithStoreEffect(b0, eng)['speed_max_kt']).toBe(b['speed_max_kt']);
  });
  it('写しで夜が組めて効きが出る: 魚雷は 4 本のまま（v0.10.3 IP1）・Mk 13（33.5 kt）・煙幕 8 秒・速い。全戦力の 1 面の夜は装備で変わるが、撃つ本数は 1 艇 4 本を超えない', () => {
    const d = applyRaidGear(gameData, ALL);
    const base = buildRaidSetup(gameData, 1);
    const su = buildRaidSetup(d, 1);
    expect([base.torpedoCount, su.torpedoCount]).toEqual([4, 4]);
    expect(su.smoke.durationS).toBe(8);
    expect(su.boat.speedMaxMps).toBeGreaterThan(base.boat.speedMaxMps);
    expect(su.torpedo.speedMps).not.toBe(base.torpedo.speedMps);
    const force = raidForceOf(4, 2, 'auto');
    const cap = 4 * 3 * 4 + 2 * su.rules.allies.torpedoes; // 艇 12 隻 × 4 本＋駆逐艦 2 隻 × 10 本
    let differs = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const a = runRaidNight(base, force, seed);
      const b = runRaidNight(su, force, seed);
      expect(b.fired, `${seed}`).toBeLessThanOrEqual(cap);
      if (JSON.stringify(a) !== JSON.stringify(b)) differs++;
    }
    expect(differs).toBeGreaterThan(0);
  }, 60_000);
});

describe('帯を測る装備（raid.json の sim.gear。v0.10.3 S3・ユーザーの決め U-A10）', () => {
  const withSimGear = (gear: unknown): GameData => {
    const raid = JSON.parse(JSON.stringify(gameData.raid)) as Rec;
    (raid['sim'] as Rec)['gear'] = gear;
    return { ...gameData, raid } as unknown as GameData;
  };
  it('殴り込みで効く 3 品の全部（品の表の順。v0.10.3 IP1 で魚雷架台 6 基を外した）。写しは raidSortieData の装備だけと同じ値', () => {
    expect(raidSimGear(gameData)).toEqual(GEAR3);
    const d = raidSimData(gameData);
    expect(JSON.stringify(d.boats)).toBe(JSON.stringify(applyRaidGear(gameData, GEAR3).boats));
    expect(((d.raid as unknown as Rec)['player'] as Rec)['torpedo_id']).toBe('us_mk13');
    const empty = withSimGear([]);
    expect(raidSimData(empty)).toBe(empty); // 空なら写しを作らない（装備なしで測る）
  });
  it('壊れた sim.gear は止まる: 殴り込みで効かない品・表に無い品（raidSimGear）・重なり・文字でない（V-G の形）', () => {
    expect(() => raidSimGear(withSimGear(['engine_tuned', 'fuel_tank']))).toThrow('殴り込みで効かない品');
    expect(() => raidSimGear(withSimGear(['nope']))).toThrow('殴り込みで効かない品');
    expect(() => validateRaid(withSimGear(['engine_tuned', 'engine_tuned']))).toThrow('sim.gear');
    expect(() => validateRaid(withSimGear([1]))).toThrow('sim.gear');
    expect(() => validateRaid(withSimGear('engine_tuned'))).toThrow('sim.gear');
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
  const enemyOf = (d: GameData, id: string): Rec => (d.enemies.enemies as readonly Rec[]).find((r) => r['id'] === id)!;
  it('補強の id は表の順（補強でない品・表に無い id は落とす）。補強なしは base そのもの', () => {
    expect(raidUpgradeIds(gameData, ALLY_IDS)).toEqual(['raid_dd_far', ...REPAIRS, ...CLASS_UPS, ...FIT_UPS]); // v0.13.0 IP1: 応急修理 Lv1〜5・v0.13.1 IP3: 艦級の補強 34 品・v0.13.9: 追加装備 44 品（表の順）
    expect(raidUpgradeIds(gameData, ['raid_dd_repair', 'nope', 'raid_destroyer_1', 'engine_tuned', 'raid_dd_far'])).toEqual(UPS);
    expect(applyRaidUpgrades(gameData, [])).toBe(gameData);
    expect(applyRaidUpgrades(gameData, ['raid_destroyer_1', 'raid_squad_2', 'engine_tuned'])).toBe(gameData);
    expect(raidSortieData(gameData, [], [])).toBe(gameData);
  });
  it('写し: 照らされている時の撃つ距離 3,300 → 3,800 m（照らされていない時の 3,300 m は同じ。v0.10.3 IP1）・味方の駆逐艦の船体 300 → 450。base（深く freeze）は書き換えない・ほかの艦の記録は同じ物・検査（V-G4 の射程の内）を通る', () => {
    const d = applyRaidUpgrades(FROZEN, UPS);
    const r0 = validateRaid(FROZEN);
    const r = validateRaid(d);
    expect([r0.allies.litTorpedoRangeM, r.allies.litTorpedoRangeM, r0.allies.torpedoRangeM, r.allies.torpedoRangeM]).toEqual([3300, 3800, 3300, 3300]);
    expect([raidHullHp(FROZEN, r0.allies.enemyId), raidHullHp(d, r.allies.enemyId)]).toEqual([300, 450]);
    expect(enemyOf(d, 'ijn_destroyer')).toBe(enemyOf(FROZEN, 'ijn_destroyer'));
    expect(d.boats).toBe(FROZEN.boats);
    // 1 つずつも効く・装備と重ねる（raidSortieData＝装備 → 補強）
    expect(validateRaid(applyRaidUpgrades(FROZEN, ['raid_dd_far'])).allies.litTorpedoRangeM).toBe(3800);
    expect(raidHullHp(applyRaidUpgrades(FROZEN, ['raid_dd_far']), 'us_destroyer')).toBe(300);
    expect(raidHullHp(applyRaidUpgrades(FROZEN, ['raid_dd_repair']), 'us_destroyer')).toBe(450);
    const both = raidSortieData(FROZEN, ['engine_tuned'], UPS);
    expect([validateRaid(both).allies.litTorpedoRangeM, raidHullHp(both, 'us_destroyer'), boatOf(both, 'us_elco80')['speed_max_kt']]).toEqual([3800, 450, (boatOf(FROZEN, 'us_elco80')['speed_max_kt'] as number) + 2]);
    // 夜の設定に入る
    const su = buildRaidSetup(d, 1);
    expect([su.rules.allies.litTorpedoRangeM, su.rules.allies.torpedoRangeM, su.ally.hullHp]).toEqual([3800, 3300, 450]);
  });
  it('駆逐艦を出さない夜は補強があっても 1 ビットも同じ。出す夜は効く（全戦力の 1 面で砲で沈む駆逐艦が減る）', () => {
    const base = buildRaidSetup(gameData, 1);
    const su = buildRaidSetup(applyRaidUpgrades(gameData, UPS), 1);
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
    expect(REPAIRS.map((id) => raidHullHp(applyRaidUpgrades(FROZEN, [id]), 'us_destroyer'))).toEqual([450, 600, 750, 900, 1050]);
    expect(raidHullHp(applyRaidUpgrades(FROZEN, REPAIRS), 'us_destroyer')).toBe(1050);
    expect(raidHullHp(applyRaidUpgrades(FROZEN, ['raid_dd_repair_5', 'raid_dd_repair', 'raid_dd_far']), 'us_destroyer')).toBe(1050);
    expect(raidHullHp(applyRaidUpgrades(FROZEN, ['raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3']), 'us_destroyer')).toBe(750);
    const d = applyRaidUpgrades(FROZEN, ['raid_dd_far', 'raid_dd_repair_5']);
    expect(validateRaid(d).allies.litTorpedoRangeM).toBe(3800);
    expect(buildRaidSetup(d, 1)).toBeTruthy();
  });
});

describe('編成の画面の「装備」の文（config/raid-menu-config）', () => {
  it('題（24 px）と 2 行目（18 px。3 品の短い名・デフォルトの語）は幅 300 の余白の内', () => {
    const inner = RAID_MENU_LOADOUT_W - 32;
    expect(RAID_MENU_LOADOUT_SUB_MAX_PX).toBe(inner);
    for (const t of [BRIEF_LOADOUT_CUSTOM_JA, BRIEF_LOADOUT_DEFAULT_JA]) expect(textWidthPx(t, RAID_MENU_LOADOUT_PX), t).toBeLessThanOrEqual(inner);
    expect(textWidthPx(RAID_MENU_LOADOUT_DEFAULT_SUB_JA, RAID_MENU_LOADOUT_SUB_PX)).toBeLessThanOrEqual(inner);
    const shorts = GEAR3.map((id) => storeItemById(CAT, id)!.shortJa);
    const sub = loadoutSubJa(shorts, RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX);
    expect(textWidthPx(sub, RAID_MENU_LOADOUT_SUB_PX)).toBeLessThanOrEqual(inner);
    expect(sub).toBe(shorts.join('・')); // 3 品は全部並ぶ
  });
});

describe('配線（ソース）', () => {
  it('戦闘: 効く装備だけを写しに当ててから規則と夜を組む（?debug の all は品の表の全部）・HUD は装備の夜だけ左上に「［カスタム］」', () => {
    const r = src('scenes/raid-scene.ts');
    const g = r.indexOf('    const gear = raidEffectiveGear(base, r0.gear.includes(DEBUG_CUSTOM_ALL) ? getStoreCatalogue(base).items.map((x) => x.id) : r0.gear);\n');
    expect(g).toBeGreaterThan(0);
    const u = r.indexOf('    const upgrades = raidUpgradeIds(base, r0.upgrades.includes(DEBUG_CUSTOM_ALL) ? getRaidAllyCatalogue(base).allies.map((x) => x.id) : r0.upgrades);\n');
    expect(u).toBeGreaterThan(g);
    const sd = r.indexOf('    const sortie = raidSortieData(base, gear, upgrades);\n');
    expect(sd).toBeGreaterThan(u);
    // v0.10.4 S2a: ?debug&raid の &noair は夜の水上機を切った写し（ふだんは sortie そのもの）
    const dd = r.indexOf('    const data = DEBUG_RAID_NOAIR ? raidDataNoAir(sortie) : sortie;');
    expect(dd).toBeGreaterThan(sd);
    expect(r.indexOf('    const rules = validateRaid(data);\n')).toBeGreaterThan(dd);
    expect(r).toContain('raidStartChecked(rules, r0.stage, r0.squads, r0.destroyers, r0.doctrine, r0.seed, r0.reseed, gear, upgrades, r0.docks, r0.dockTiers));'); // v0.13.1 S2: ドックの段
    expect(src('scenes/raid-hud-scene.ts')).toContain('    if (isRaidStart(start) && start.gear.length > 0) this.add.text(HUD_HIST_BADGE_X, HUD_MARGIN, pick(HUD_CUSTOM_BADGE_JA, HUD_BADGE_EN.custom),'); // v0.11.0 S6: 英語は今の言語で
    // 編成の画面: ストアが開いていて効く装着中の品がある時だけボタン・選びは出撃の時に覚える
    const m = src('scenes/raid-menu-scene.ts');
    expect(m).toContain('      this.gearIds = raidEffectiveGear(this.data0, equippedStoreItems(this.data0));\n');
    expect(m).toContain('      if (this.gearIds.length > 0) this.loadoutBtn = this.button(');
    // 補強は持っていればいつも出撃の値へ（編成の画面の「装備」の入り切りとは別）
    expect(m).toContain('reseed: true, gear, upgrades: this.upgradeIds, docks, dockTiers: this.dockTiers };'); // v0.13.1 S2: ドックの段
  });
});
