// 殴り込みの味方（v0.10.2）: 表と夜の点の検査（config/raid-store-data の V-S5〜V-S7）・純粋な規則（core/raid-allies＝手持ち・前の品の鎖・交換・夜の点）・保存（systems/store-storage の
// purchaseStoreAlly・recordStoreRaid・読みで味方の id を落とさない）・任務の装備の世界に入らない（custom-loadout は味方の id を読まない）。
// 設計の既定（CLAUDE.md §2「殴り込みモード」）: 隊は最大 4 つ・買った駆逐艦は最大 2 隻・買った味方は沈んでも失わない。ユーザーの決め U-A7（2026-12-07）「殴り込みでも貯める」。
// v0.10.3（ユーザーの決め U-A9「遠い雷撃、3隻目、応急処置全て入れましょう」）: 駆逐艦は最大 3 隻（3 番艦）・駆逐艦の補強 2 品（kind upgrade。V-S8）。補強は手持ちの数に入らない。
// v0.10.3 IP1（実機 1 回目のユーザーの要望「味方の魚雷艇チームを現在の四チームから8チームくらいまでストアで順に購入できるように」）: 隊は最大 8 つ（第 5〜8 隊を表の後ろに）・
//   補強の遠い雷撃は「駆逐艦の遠距離雷撃」（照らされた時だけ 3,800 m）・ストアの札は種類ごとに次の品 1 枚（raidAllyCards）。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { effectiveStoreItems } from '../src/config/custom-loadout';
import { gameData, type GameData } from '../src/config/game-data';
import { getRaidAllyCatalogue, raidAllyById, validateRaidAllies } from '../src/config/raid-store-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { purchaseAlly, raidAllyLocked, raidNightCountsOf, raidNightScore, raidOwnedFromAllies, raidUpgradesOwned, raidAllyCards } from '../src/core/raid-allies';
import { RAID_END_DAWN, RAID_END_WIN } from '../src/core/raid-types';
import { emptyStoreState, parseStoreState, serializeStoreState } from '../src/core/store';
import { clearStoreMemory, enableStoreMemory, loadStoreState, purchaseStoreAlly, recordStoreRaid, storeMemoryOn } from '../src/systems/store-storage';
import { RAID_RULES } from './raid-kit';

class FakeStorage {
  readonly map = new Map<string, string>();
  writes = 0;
  failWrites = false;
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.writes++;
    this.map.set(k, v);
  }
}

const g = globalThis as unknown as { localStorage?: unknown };
let ls: FakeStorage;
beforeEach(() => {
  clearStoreMemory();
  ls = new FakeStorage();
  g.localStorage = ls;
});
afterEach(() => {
  clearStoreMemory();
  delete g.localStorage;
});

const CAT = getRaidAllyCatalogue(gameData);
const ally = (id: string) => raidAllyById(CAT, id)!;
const LIMITS = { squadsStart: RAID_RULES.player.squadsStart, squadsMax: RAID_RULES.player.squadsMax, destroyersMax: RAID_RULES.allies.destroyersMax };

/** store.json を写して直した data（壊れた表の検査） */
function withStore(mut: (s: Record<string, unknown>) => void): GameData {
  const store = JSON.parse(JSON.stringify((gameData as unknown as Record<string, unknown>)['store'])) as Record<string, unknown>;
  mut(store);
  return { ...gameData, store } as unknown as GameData;
}
const allies = (s: Record<string, unknown>) => s['allies'] as Record<string, unknown>[];

describe('ストアの殴り込みのタブの札（v0.10.3 IP1: 種類ごとに次の品 1 枚）', () => {
  it('隊と駆逐艦は鎖の順で最初に持っていない品（みな持っていれば最後の品）・補強は段の鎖ごとに次の段（v0.13.0 IP1）・並びは 隊 → 駆逐艦 → 補強', () => {
    const ids = (owned: readonly string[]) => raidAllyCards(owned, CAT.allies).map((a) => a.id);
    // v0.13.1 IP3（ユーザーの決め U-A22・U-A23）: 艦級の補強の鎖が後ろに 8 本（軽巡 速射・応急修理 → 重巡 → 戦艦 → 水上機母艦）
    const OLD8 = ['raid_cl_rapid', 'raid_cl_repair', 'raid_ca_shell', 'raid_ca_repair', 'raid_bb_radar', 'raid_bb_repair', 'raid_av_cats', 'raid_av_repair'];
    // v0.13.9: 追加装備の鎖が表の後ろに 15 本（駆逐艦から）
    const FIT = [
      'raid_dd_sonar', 'raid_dd_cic', 'raid_dd_warhead', 'raid_cl_flashless', 'raid_cl_star', 'raid_cl_reach',
      'raid_ca_ready', 'raid_ca_pump', 'raid_ca_vt', 'raid_bb_tds', 'raid_bb_battery', 'raid_bb_power', 'raid_av_radar', 'raid_av_call', 'raid_av_bomb',
    ];
    // v0.14.0: 魚雷艇の補強の鎖が一番後ろに 5 本
    const PT = ['raid_pt_engine', 'raid_pt_smoke', 'raid_pt_mk13', 'raid_pt_hull', 'raid_pt_rocket'];
    const CLASS = [...OLD8, ...FIT, ...PT];
    expect(ids([])).toEqual(['raid_squad_2', 'raid_destroyer_1', 'raid_dd_far', 'raid_dd_repair', ...CLASS]);
    expect(ids(['raid_squad_2', 'raid_squad_3', 'raid_destroyer_1', 'raid_dd_far'])).toEqual(['raid_squad_4', 'raid_destroyer_2', 'raid_dd_far', 'raid_dd_repair', ...CLASS]);
    expect(ids(['raid_squad_2', 'raid_squad_3', 'raid_squad_4', 'raid_squad_5', 'raid_squad_6', 'raid_squad_7'])).toEqual(['raid_squad_8', 'raid_destroyer_1', 'raid_dd_far', 'raid_dd_repair', ...CLASS]);
    expect(ids(['raid_destroyer_1', 'raid_dd_repair', 'raid_dd_repair_2'])).toEqual(['raid_squad_2', 'raid_destroyer_2', 'raid_dd_far', 'raid_dd_repair_3', ...CLASS]);
    expect(ids(['raid_cl_repair', 'raid_cl_repair_2', 'raid_av_cats'])).toEqual(['raid_squad_2', 'raid_destroyer_1', 'raid_dd_far', 'raid_dd_repair', 'raid_cl_rapid', 'raid_cl_repair_3', 'raid_ca_shell', 'raid_ca_repair', 'raid_bb_radar', 'raid_bb_repair', 'raid_av_cats_2', 'raid_av_repair', ...FIT, ...PT]);
    expect(ids(CAT.allies.map((a) => a.id))).toEqual([
      'raid_squad_8', 'raid_destroyer_4', 'raid_dd_far', 'raid_dd_repair_5', // v0.13.0 IP2: 駆逐艦 4 番艦
      'raid_cl_rapid_3', 'raid_cl_repair_5', 'raid_ca_shell_3', 'raid_ca_repair_5', 'raid_bb_radar_3', 'raid_bb_repair_5', 'raid_av_cats_5', 'raid_av_repair_5',
      ...[...FIT, ...PT].map((id) => `${id}_${id === 'raid_bb_tds' ? 2 : 3}`),
    ]);
    expect(raidAllyCards([], [])).toEqual([]);
  });
});

describe('表（data/store.json の allies・raid_points）', () => {
  it('126 品（v0.14.0 で魚雷艇の補強 15 品＝tests/raid-boat-upgrades・v0.13.1 S2 で改装 16 品・v0.13.1 IP3 で艦級の補強 34 品＝tests/raid-class-upgrades・v0.13.9 で追加装備 44 品＝tests/raid-fittings-store）: v0.10.3 の 8 品・応急修理の Lv2〜5（v0.13.0 IP1）・第 5〜8 隊（v0.10.3 IP1）・駆逐艦 4 番艦（v0.13.0 IP2）。値段は最初の品（第 2 隊・駆逐艦 1 番艦・補強）がそのままで次の品から +3,000 ずつ（v0.13.0 IP1 のユーザーの要望「伸び率を現在の60％」）・前の品の鎖・夜の点は 命中 100・護衛の撃沈 300・勝利 1,000', () => {
    expect(CAT.allies.length).toBe(126);
    expect(CAT.allies.slice(0, 33).map((a) => [a.id, a.kind, a.nameJa, a.price, a.requires])).toEqual([
      ['raid_squad_2', 'squad', '第 2 隊', 7500, null],
      ['raid_destroyer_1', 'destroyer', '駆逐艦 1 番艦', 12500, null],
      ['raid_squad_3', 'squad', '第 3 隊', 10500, 'raid_squad_2'],
      ['raid_destroyer_2', 'destroyer', '駆逐艦 2 番艦', 15500, 'raid_destroyer_1'],
      ['raid_squad_4', 'squad', '第 4 隊', 13500, 'raid_squad_3'],
      ['raid_destroyer_3', 'destroyer', '駆逐艦 3 番艦', 18500, 'raid_destroyer_2'],
      ['raid_dd_far', 'upgrade', '駆逐艦の遠距離雷撃', 10000, 'raid_destroyer_1'],
      ['raid_dd_repair', 'upgrade', '駆逐艦の応急修理 Lv1', 10000, 'raid_destroyer_1'],
      ['raid_dd_repair_2', 'upgrade', '駆逐艦の応急修理 Lv2', 13000, 'raid_dd_repair'],
      ['raid_dd_repair_3', 'upgrade', '駆逐艦の応急修理 Lv3', 16000, 'raid_dd_repair_2'],
      ['raid_dd_repair_4', 'upgrade', '駆逐艦の応急修理 Lv4', 19000, 'raid_dd_repair_3'],
      ['raid_dd_repair_5', 'upgrade', '駆逐艦の応急修理 Lv5', 22000, 'raid_dd_repair_4'],
      ['raid_squad_5', 'squad', '第 5 隊', 16500, 'raid_squad_4'],
      ['raid_squad_6', 'squad', '第 6 隊', 19500, 'raid_squad_5'],
      ['raid_squad_7', 'squad', '第 7 隊', 22500, 'raid_squad_6'],
      ['raid_squad_8', 'squad', '第 8 隊', 25500, 'raid_squad_7'],
      ['raid_destroyer_4', 'destroyer', '駆逐艦 4 番艦', 21500, 'raid_destroyer_3'], // v0.13.0 IP2（ユーザーの要望「4隻目も買えるように」）
      // v0.13.1 S2（ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップ」）: ドックごとの改装 4 品
      ['raid_dock_1_cl', 'refit', '第 1 ドック 軽巡へ改装', 12000, 'raid_destroyer_1'],
      ['raid_dock_1_ca', 'refit', '第 1 ドック 重巡へ改装', 25000, 'raid_dock_1_cl'],
      ['raid_dock_1_bb', 'refit', '第 1 ドック 戦艦へ改装', 42000, 'raid_dock_1_ca'],
      ['raid_dock_1_av', 'refit', '第 1 ドック 水上機母艦へ改装', 30000, 'raid_dock_1_ca'],
      ['raid_dock_2_cl', 'refit', '第 2 ドック 軽巡へ改装', 12000, 'raid_destroyer_2'],
      ['raid_dock_2_ca', 'refit', '第 2 ドック 重巡へ改装', 25000, 'raid_dock_2_cl'],
      ['raid_dock_2_bb', 'refit', '第 2 ドック 戦艦へ改装', 42000, 'raid_dock_2_ca'],
      ['raid_dock_2_av', 'refit', '第 2 ドック 水上機母艦へ改装', 30000, 'raid_dock_2_ca'],
      ['raid_dock_3_cl', 'refit', '第 3 ドック 軽巡へ改装', 12000, 'raid_destroyer_3'],
      ['raid_dock_3_ca', 'refit', '第 3 ドック 重巡へ改装', 25000, 'raid_dock_3_cl'],
      ['raid_dock_3_bb', 'refit', '第 3 ドック 戦艦へ改装', 42000, 'raid_dock_3_ca'],
      ['raid_dock_3_av', 'refit', '第 3 ドック 水上機母艦へ改装', 30000, 'raid_dock_3_ca'],
      ['raid_dock_4_cl', 'refit', '第 4 ドック 軽巡へ改装', 12000, 'raid_destroyer_4'],
      ['raid_dock_4_ca', 'refit', '第 4 ドック 重巡へ改装', 25000, 'raid_dock_4_cl'],
      ['raid_dock_4_bb', 'refit', '第 4 ドック 戦艦へ改装', 42000, 'raid_dock_4_ca'],
      ['raid_dock_4_av', 'refit', '第 4 ドック 水上機母艦へ改装', 30000, 'raid_dock_4_ca'],
    ]);
    // 鎖ごとの値上がり: 隊と駆逐艦は 1 つごとに +3,000（v0.10.3 IP1 までの +5,000 の 60%）・応急修理の段も +3,000（設計の既定）
    for (const kind of ['squad', 'destroyer'] as const) {
      const ps = CAT.allies.filter((a) => a.kind === kind).map((a) => a.price);
      for (let k = 1; k < ps.length; k++) expect(ps[k]! - ps[k - 1]!, `${kind} ${k}`).toBe(3000);
    }
    const sum = (ids: readonly string[]) => CAT.allies.filter((a) => ids.includes(a.id)).reduce((s, a) => s + a.price, 0);
    expect(sum(CAT.allies.filter((a) => a.kind !== 'upgrade' && a.kind !== 'refit').map((a) => a.id))).toBe(183500); // v0.10.3 IP1 の 210,000 → IP1 の 162,000 ＋ 4 番艦 21,500
    expect(CAT.allies.slice(0, 33).reduce((s, a) => s + a.price, 0)).toBe(709500); // ＋遠距離雷撃 10,000 ＋応急修理 Lv1〜5 80,000 ＋改装の表 4 ドック × 109,000（v0.13.1 IP2 のユーザーの決め 12,000・25,000・42,000・30,000。最終段はどちらか 1 つ＝戦艦の道で 1 ドック 79,000）
    expect(CAT.allies.slice(0, 67).reduce((s, a) => s + a.price, 0)).toBe(1388500); // v0.13.1 IP3: ＋艦級の補強 679,000（設計の既定。IP3-3 の較正で 525,000 から 573,000・IP3-3b で艦級の順に）
    expect(CAT.allies.reduce((s, a) => s + a.price, 0)).toBe(2081500); // v0.13.9: ＋追加装備 573,000（設計の既定）
    expect(CAT.allies.slice(0, 33).filter((a) => a.kind !== 'refit' && (a.tier ?? 'dd') === 'dd').map((a) => [a.shortJa, a.effect])).toEqual([
      ['第 2 隊', null], ['駆逐艦 1 番艦', null], ['第 3 隊', null], ['駆逐艦 2 番艦', null], ['第 4 隊', null], ['駆逐艦 3 番艦', null],
      ['遠距離雷撃', { kind: 'ally_torpedo_range', rangeM: 3800 }],
      ['応急修理 Lv1', { kind: 'ally_hull_factor', factor: 1.5 }],
      // v0.13.0 IP2（ユーザーの言葉「450, 600, 750, 900 and 1,050.という意味です」）: 1 段ごとに元の船体の 0.5 倍を足す
      ['応急修理 Lv2', { kind: 'ally_hull_factor', factor: 2 }],
      ['応急修理 Lv3', { kind: 'ally_hull_factor', factor: 2.5 }],
      ['応急修理 Lv4', { kind: 'ally_hull_factor', factor: 3 }],
      ['応急修理 Lv5', { kind: 'ally_hull_factor', factor: 3.5 }],
      ['第 5 隊', null], ['第 6 隊', null], ['第 7 隊', null], ['第 8 隊', null], ['駆逐艦 4 番艦', null],
    ]);
    expect(CAT.points).toEqual({ hit: 100, escortSunk: 300, win: 1000 });
    // 全部買うとちょうど全戦力（raid.json の上限＝隊 8〔v0.10.3 IP1〕・駆逐艦 4〔v0.13.0 IP2〕）
    expect([RAID_RULES.player.squadsMax, RAID_RULES.allies.destroyersMax]).toEqual([8, 4]);
    expect(raidOwnedFromAllies(LIMITS, CAT.allies.map((a) => a.id), CAT.allies)).toEqual({ squads: RAID_RULES.player.squadsMax, destroyers: RAID_RULES.allies.destroyersMax });
    // 任務の装備の品と id が重ならない（持ち物は 1 つの財布）
    const items = new Set(getStoreCatalogue(gameData).items.map((x) => x.id));
    for (const a of CAT.allies) expect(items.has(a.id), a.id).toBe(false);
    expect(() => validateRaidAllies(gameData)).not.toThrow();
  });
  it('壊れた表は Boot で止まる（鍵を名指す日本語）', () => {
    const cases: [string, (s: Record<string, unknown>) => void][] = [
      ['V-S5', (s) => delete s['allies']],
      ['V-S5', (s) => (allies(s)[0]!['extra'] = 1)],
      ['V-S5', (s) => (allies(s)[1]!['id'] = 'raid_squad_2')],
      ['V-S5', (s) => (allies(s)[0]!['id'] = 'fuel_tank')],
      ['V-S5', (s) => (allies(s)[0]!['kind'] = 'cruiser')],
      ['V-S5', (s) => (allies(s)[0]!['price'] = 0)],
      ['V-S5', (s) => (allies(s)[0]!['price'] = 2.5)],
      ['V-S5', (s) => (allies(s)[0]!['name_ja'] = '')],
      ['V-S5', (s) => (allies(s)[0]!['source'] = 'historical')],
      ['V-S5', (s) => (allies(s)[2]!['requires'] = 7)],
      ['V-S6', (s) => (allies(s)[2]!['requires'] = null)],
      ['V-S6', (s) => (allies(s)[4]!['requires'] = 'raid_squad_2')],
      ['V-S6', (s) => (allies(s)[0]!['requires'] = 'raid_squad_4')],
      ['V-S6', (s) => (s['allies'] = allies(s).slice(0, 4))],
      ['V-S6', (s) => (allies(s)[1]!['kind'] = 'squad')],
      ['V-S6', (s) => (allies(s)[5]!['requires'] = 'raid_destroyer_1')],
      ['V-S6', (s) => (s['allies'] = allies(s).filter((a) => a['id'] !== 'raid_destroyer_3'))],
      ['V-S6', (s) => (s['allies'] = allies(s).filter((a) => a['id'] !== 'raid_destroyer_4'))], // v0.13.0 IP2: 駆逐艦の品は destroyers_max＝4 個
      ['V-S6', (s) => (s['allies'] = allies(s).filter((a) => a['id'] !== 'raid_squad_8'))], // v0.10.3 IP1: 隊の品は squads_max − squads_start＝7 個
      ['V-S6', (s) => (allies(s)[13]!['requires'] = 'raid_squad_4')], // 第 6 隊の前の品は第 5 隊
      // 応急修理の段（v0.13.0 IP1）: 次の段の前の品は 1 つ前の段・段が上がるほど強い
      ['V-S8', (s) => (allies(s)[9]!['requires'] = 'raid_dd_repair')],
      ['V-S8', (s) => (allies(s)[8]!['requires'] = 'raid_destroyer_1')],
      ['V-S8', (s) => ((allies(s)[10]!['effect'] as Record<string, unknown>)['factor'] = 2.5)], // Lv4 が Lv3（2.5）より強くない
      // 補強（v0.10.3）: 鍵は V-S5・効きと前の品は V-S8
      ['V-S5', (s) => delete allies(s)[6]!['short_ja']],
      ['V-S5', (s) => (allies(s)[6]!['short_ja'] = '')],
      ['V-S5', (s) => (allies(s)[0]!['effect'] = { kind: 'ally_hull_factor', factor: 2 })],
      ['V-S8', (s) => (allies(s)[6]!['effect'] = 1)],
      ['V-S8', (s) => ((allies(s)[6]!['effect'] as Record<string, unknown>)['kind'] = 'ally_speed')],
      ['V-S8', (s) => ((allies(s)[6]!['effect'] as Record<string, unknown>)['extra'] = 1)],
      ['V-S8', (s) => ((allies(s)[6]!['effect'] as Record<string, unknown>)['range_m'] = 3300)],
      ['V-S8', (s) => ((allies(s)[6]!['effect'] as Record<string, unknown>)['range_m'] = 6000)],
      ['V-S8', (s) => ((allies(s)[7]!['effect'] as Record<string, unknown>)['factor'] = 1)],
      ['V-S8', (s) => ((allies(s)[7]!['effect'] as Record<string, unknown>)['factor'] = 1.001)],
      ['V-S8', (s) => (allies(s)[6]!['requires'] = 'raid_squad_2')],
      ['V-S8', (s) => (allies(s)[6]!['requires'] = null)],
      ['V-S8', (s) => (allies(s)[7]!['effect'] = { kind: 'ally_torpedo_range', range_m: 4000 })],
      ['V-S7', (s) => delete s['raid_points']],
      ['V-S7', (s) => ((s['raid_points'] as Record<string, unknown>)['hit'] = -1)],
      ['V-S7', (s) => ((s['raid_points'] as Record<string, unknown>)['win'] = 1.5)],
      ['V-S7', (s) => ((s['raid_points'] as Record<string, unknown>)['bonus'] = 1)],
      ['V-S7', (s) => ((s['raid_points'] as Record<string, unknown>)['source'] = 'x')],
    ];
    for (const [code, mut] of cases) expect(() => getRaidAllyCatalogue(withStore(mut)), `${code} ${mut.toString()}`).toThrow(code);
  });
});

describe('規則（core/raid-allies）', () => {
  it('手持ち: 何も買っていなければ 1 隊・駆逐艦 0、買った分だけ足す（上限の内）', () => {
    expect(raidOwnedFromAllies(LIMITS, [], CAT.allies)).toEqual({ squads: 1, destroyers: 0 });
    expect(raidOwnedFromAllies(LIMITS, ['raid_squad_2', 'fuel_tank'], CAT.allies)).toEqual({ squads: 2, destroyers: 0 });
    expect(raidOwnedFromAllies(LIMITS, ['raid_squad_2', 'raid_destroyer_1', 'raid_squad_3'], CAT.allies)).toEqual({ squads: 3, destroyers: 1 });
    expect(raidOwnedFromAllies({ ...LIMITS, squadsMax: 2 }, ['raid_squad_2', 'raid_squad_3'], CAT.allies).squads).toBe(2);
    // 補強は手持ちの数に入らない（v0.10.3）。持っている補強は表の順
    const own = ['raid_dd_repair', 'raid_destroyer_1', 'raid_dd_far'];
    expect(raidOwnedFromAllies(LIMITS, own, CAT.allies)).toEqual({ squads: 1, destroyers: 1 });
    expect(raidUpgradesOwned(own, CAT.allies).map((a) => a.id)).toEqual(['raid_dd_far', 'raid_dd_repair']);
    expect(raidUpgradesOwned(['raid_destroyer_1'], CAT.allies)).toEqual([]);
    // 応急修理の段（v0.13.0 IP1）: 鎖ごとに持っている一番上の段だけ（効くのはその段）
    const lv = ['raid_destroyer_1', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_far'];
    expect(raidUpgradesOwned(lv, CAT.allies).map((a) => a.id)).toEqual(['raid_dd_far', 'raid_dd_repair_3']);
    // v0.13.1 IP3: 艦級ごとの 2 本の鎖（駆逐艦 → 軽巡 → 重巡 → 戦艦 → 水上機母艦）・v0.13.9: その後ろに追加装備の 15 本・v0.14.0: 魚雷艇の 5 本
    expect(raidUpgradesOwned(CAT.allies.map((a) => a.id), CAT.allies).map((a) => a.shortJa)).toEqual([
      '遠距離雷撃', '応急修理 Lv5', '軽巡 速射 Lv3', '軽巡 応急修理 Lv5', '重巡 超重量弾 Lv3', '重巡 応急修理 Lv5', '戦艦 射撃レーダー Lv3', '戦艦 応急修理 Lv5', '水上機母艦 搭載機数 Lv5', '水上機母艦 応急修理 Lv5',
      '駆逐艦 水中聴音 Lv3', '駆逐艦 CIC 戦闘指揮所 Lv3', '駆逐艦 大型弾頭 Lv3', '軽巡 無閃光火薬 Lv3', '軽巡 星弾 Lv3', '軽巡 Mk 8 レーダー Lv3', '重巡 即応弾 Lv3', '重巡 排水ポンプ Lv3', '重巡 VT 信管 Lv3',
      '戦艦 水中防御 Lv2', '戦艦 両用砲指揮装置 Lv3', '戦艦 応急電源 Lv3', '水上機母艦 対水上レーダー Lv3', '水上機母艦 魚雷艇の誘導 Lv3', '水上機母艦 1,000ポンド爆弾 Lv3',
      '魚雷艇 機関の整備 Lv3', '魚雷艇 大型煙幕 Lv3', '魚雷艇 Mk 13 魚雷 Lv3', '魚雷艇 船体の補強 Lv3', '魚雷艇 ロケット弾 Lv3',
    ]);
  });
  it('交換: 表に無い・持っている・前の品がまだ・点が足りない品は断る。成り立てば点を引いて持ち物に足す（装着の入り切り off は触らない）', () => {
    const s = { ...emptyStoreState(), points: 10000, owned: ['fuel_tank'], off: ['fuel_tank'] };
    expect(purchaseAlly(s, undefined, 0)).toEqual({ ok: false, reason: 'unknown' });
    expect(raidAllyLocked(s.owned, ally('raid_squad_3'), 0)).toBe(true);
    expect(purchaseAlly(s, ally('raid_squad_3'), 0)).toEqual({ ok: false, reason: 'locked' });
    expect(purchaseAlly({ ...s, points: 7499 }, ally('raid_squad_2'), 0)).toEqual({ ok: false, reason: 'short' });
    const r = purchaseAlly(s, ally('raid_squad_2'), 0);
    expect(r).toEqual({ ok: true, state: { ...s, points: 2500, owned: ['fuel_tank', 'raid_squad_2'], off: ['fuel_tank'] } });
    if (!r.ok) return;
    expect(purchaseAlly(r.state, ally('raid_squad_2'), 0)).toEqual({ ok: false, reason: 'owned' });
    expect(raidAllyLocked(r.state.owned, ally('raid_squad_3'), 0)).toBe(false);
    expect(s.owned).toEqual(['fuel_tank']); // 元の物は変えない
    // 補強は駆逐艦 1 番艦の後（v0.10.3）
    expect(purchaseAlly({ ...s, points: 30000 }, ally('raid_dd_far'), 0)).toEqual({ ok: false, reason: 'locked' });
    const d = purchaseAlly({ ...s, points: 30000, owned: ['raid_destroyer_1'] }, ally('raid_dd_far'), 0);
    expect(d.ok && d.state.points).toBe(20000);
  });
  it('夜の点: 命中 × 100 ＋ 撃沈した護衛 × 300 ＋ 勝てば 1,000（負・NaN は 0）。世界の数は結果の板と同じ（命中・撃沈・勝ち）', () => {
    const p = CAT.points;
    expect(raidNightScore(p, { hits: 7, gunHits: 0, escortsSunk: 1, won: true })).toBe(700 + 300 + 1000);
    expect(raidNightScore(p, { hits: 1, gunHits: 0, escortsSunk: 0, won: false })).toBe(100);
    expect(raidNightScore(p, { hits: -3, gunHits: Number.NaN, escortsSunk: Number.NaN, won: false })).toBe(0);
    expect(raidNightCountsOf({ torpedoHits: 4, flagGunTorpedoes: 0, flagWarheadExtra: 0, escortsSunk: 2, end: RAID_END_WIN })).toEqual({ hits: 4, gunHits: 0, escortsSunk: 2, won: true });
    expect(raidNightCountsOf({ torpedoHits: 4, flagGunTorpedoes: 0, flagWarheadExtra: 0, escortsSunk: 2, end: RAID_END_DAWN }).won).toBe(false);
  });
  it('v0.13.1 IP3-3b（ユーザーの決め U-A24「砲撃と爆弾も数える」）: 旗艦への砲と爆弾の魚雷 1 本ぶんも 1 命中 100 点（結果の板の「うち砲爆撃 K 本ぶん」と同じ数）', () => {
    const p = CAT.points;
    expect(raidNightScore(p, { hits: 7, gunHits: 5, escortsSunk: 1, won: true })).toBe(1200 + 300 + 1000);
    expect(raidNightScore(p, { hits: 0, gunHits: 3, escortsSunk: 0, won: false })).toBe(300);
    expect(raidNightScore(p, { hits: 2, gunHits: -1, escortsSunk: 0, won: false })).toBe(200);
    expect(raidNightCountsOf({ torpedoHits: 9, flagGunTorpedoes: 6, flagWarheadExtra: 0, escortsSunk: 1, end: RAID_END_DAWN })).toEqual({ hits: 9, gunHits: 6, escortsSunk: 1, won: false });
    // v0.13.9: 大型弾頭が旗艦に余計に数えた本数も同じ 1 本ぶん（買って点が下がらないように）
    expect(raidNightCountsOf({ torpedoHits: 9, flagGunTorpedoes: 6, flagWarheadExtra: 3, escortsSunk: 1, end: RAID_END_DAWN })).toEqual({ hits: 9, gunHits: 9, escortsSunk: 1, won: false });
  });
});

describe('保存（systems/store-storage）', () => {
  it('味方の交換は 1 回の setItem（点と持ち物）。読み直しても味方の id を落とさない', () => {
    ls.map.set('night-hunters.store', serializeStoreState({ ...emptyStoreState(), points: 21000 }));
    expect(purchaseStoreAlly(gameData, 'raid_squad_3')).toEqual({ ok: false, reason: 'locked' });
    expect(ls.writes).toBe(0);
    const r = purchaseStoreAlly(gameData, 'raid_squad_2');
    expect(r.ok && r.saved).toBe(true);
    expect(ls.writes).toBe(1);
    expect(loadStoreState(gameData)).toMatchObject({ points: 13500, owned: ['raid_squad_2'] });
    expect(purchaseStoreAlly(gameData, 'raid_squad_3').ok).toBe(true);
    expect(loadStoreState(gameData)).toMatchObject({ points: 3000, owned: ['raid_squad_2', 'raid_squad_3'] }); // 21,000 − 7,500 − 10,500（v0.13.0 IP1）
    // 表に無い id は落とす（v0.9 の作法のまま。味方の id は表にある）
    expect(parseStoreState(ls.map.get('night-hunters.store')!, new Set(['raid_squad_2'])).owned).toEqual(['raid_squad_2']);
  });
  it('殴り込みの夜の点: 足して 1 回の setItem（倍率は normal＝1）。書けなければ saved false で例外を出さない', () => {
    ls.map.set('night-hunters.store', serializeStoreState({ ...emptyStoreState(), points: 500, granted: true }));
    const n = recordStoreRaid(gameData, { hits: 3, gunHits: 0, escortsSunk: 1, won: false });
    expect(n).toEqual({ credited: 600, granted: 0, total: 1100, saved: true, memory: false });
    expect(ls.writes).toBe(1);
    ls.failWrites = true;
    expect(recordStoreRaid(gameData, { hits: 0, gunHits: 0, escortsSunk: 0, won: true })).toEqual({ credited: 1000, granted: 0, total: 2100, saved: false, memory: false });
    expect(loadStoreState(gameData).points).toBe(1100);
  });
  it('?debug の財布の写し（Boot の殴り込みの試し）: 足しても localStorage は書かない・memory の印', () => {
    ls.map.set('night-hunters.store', serializeStoreState({ ...emptyStoreState(), points: 500, granted: true }));
    expect(storeMemoryOn()).toBe(false);
    enableStoreMemory(gameData, null);
    expect(storeMemoryOn()).toBe(true);
    expect(recordStoreRaid(gameData, { hits: 1, gunHits: 0, escortsSunk: 0, won: false })).toEqual({ credited: 100, granted: 0, total: 600, saved: true, memory: true });
    expect(purchaseStoreAlly(gameData, 'raid_squad_2')).toMatchObject({ ok: false, reason: 'short' });
    expect(ls.writes).toBe(0);
    clearStoreMemory();
    expect(loadStoreState(gameData).points).toBe(500);
  });
});

describe('任務の世界に入らない', () => {
  it('任務の装備の組み立て（custom-loadout）は味方の id を読まない＝持っていても任務の data は base のまま', () => {
    for (const id of getStoreCatalogue(gameData).openMissionIds) expect(effectiveStoreItems(gameData, id, CAT.allies.map((a) => a.id)), id).toEqual([]);
  });
});
