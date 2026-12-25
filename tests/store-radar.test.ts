// v0.9.2 S0: ストアの 8 つ目の交換の品「SO レーダー」（data/store.json の radar_so・効きの形 mission_radar）。
// - 効く任務はレーダーの block の無い艦の夜（us_01・us_02 とハード）だけ。us_03（大発だけ）・us_04〜us_06（史実で積む）・us_07（Higgins）・日本の艇には効かない。
// - カスタムの写しが任務の block（store_item の印）と自艇の radar（Elco 77 の range_m 0 にも型と射程）を足し、base は変えない（深く freeze して当てる）。デフォルトは base そのもの。
// - 組み立て: レーダーの値は us_04 と同じ so_early の型。レーダーの鍵を除けば世界の setup は品の無い夜と 1 ビットも同じ（レーダーは目とは別の感覚＝D-R1）。
// - V-R2 の日付は store_item の block だけ見ない（missions_seed に store_item を置けば Boot が止める・印の無い同じ block は日付で止まる）。
// - Boot の検査 V-S1・V-S2 が壊れたレーダーの品を止める。
import { describe, expect, it } from 'vitest';
import { gameData, getBoatRecord, getPrototypeMission, type GameData } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import { applyStoreItems, effectiveStoreItems, sortieGameData, withCustomLoadout } from '../src/config/custom-loadout';
import { getStoreCatalogue, storeItemById, validateStore } from '../src/config/store-data';
import { getRadarData, getRadarParams, validateRadarMissions } from '../src/config/radar-mission-data';
import { directSortie } from '../src/core/sortie';
import { buildWorldSetup } from '../src/systems/world-setup';
import { storeGains } from '../src/ui/store-gains';
import { storeItemMissionIds, loadoutSubJa } from '../src/ui/store-texts';

type Rec = Record<string, unknown>;
const clone = (): GameData => JSON.parse(JSON.stringify(gameData)) as GameData;
function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Rec)) deepFreeze(v);
  }
  return o;
}
const FROZEN = deepFreeze(clone());
const ID = 'radar_so';
const TARGETS = ['us_01', 'us_02'];
const protoOf = (d: GameData, id: string): Rec => (d.missionsSeed.missions as readonly Rec[]).find((m) => m['id'] === id)!['v0_1_prototype'] as Rec;
const itemRaw = (d: GameData): Rec => ((d as unknown as Rec)['store'] as { items: Rec[] }).items.find((x) => x['id'] === ID)!;
const withItem = (f: (it: Rec, d: GameData) => void): GameData => {
  const d = clone();
  f(itemRaw(d), d);
  return d;
};

describe('品の表（data/store.json の radar_so）', () => {
  it('交換の品・10,000 点・名「SO レーダー」・短い名「レーダー」・ご褒美の前（ご褒美は最後の枠のまま）。効きは so_early・own・自艇に SO 31,000 m', () => {
    const cat = getStoreCatalogue(gameData);
    const it = storeItemById(cat, ID)!;
    expect([it.reward, it.price, it.nameJa, it.shortJa]).toEqual([false, 10000, 'SO レーダー', 'レーダー']);
    expect(it.effect).toEqual({ kind: 'mission_radar', model: 'so_early', fit: 'own', boatRadarType: 'SO', boatRadarRangeM: 31000 });
    expect(cat.items.map((x) => x.id).slice(-2)).toEqual([ID, 'crew_veteran']);
    // 自艇に写す型と射程は Elco 80 の史実の記録と同じ値
    const r80 = getBoatRecord(gameData, 'us_elco80') as unknown as { radar: Rec };
    expect([r80.radar['type'], r80.radar['range_m']]).toEqual(['SO', 31000]);
    // 説明は時代外れを正直に書く
    expect(it.descJa).toContain('1943 年半ば');
    expect(it.descJa).toContain('us_01・us_02');
  });
  it('効きの升は型の値から（映る距離・掃引）・Briefing の 2 行目は「レーダー」', () => {
    const it = storeItemById(getStoreCatalogue(gameData), ID)!;
    const m = getRadarData(gameData).models['so_early']!;
    expect(storeGains(gameData, it).map((s) => [s.label, s.to, s.unit])).toEqual([['映る距離', m.ship_range_m, 'm'], ['掃引', m.sweep_s, '秒']]);
    expect(loadoutSubJa([it.shortJa], 336, 17)).toBe('レーダー');
  });
});

describe('効く任務', () => {
  it('レーダーの block の無い艦の夜だけ（us_01・us_02）。us_03・us_04〜us_07・日本の艇は効かない', () => {
    const it = storeItemById(getStoreCatalogue(gameData), ID)!;
    expect(storeItemMissionIds(gameData, it)).toEqual(TARGETS);
    for (const id of getStoreCatalogue(gameData).openMissionIds) expect(effectiveStoreItems(gameData, id, [ID]), id).toEqual(TARGETS.includes(id) ? [ID] : []);
    for (const id of ['us_04', 'us_05', 'us_06']) expect(protoOf(gameData, id)['radar'], id).toBeDefined(); // 史実で積む
    expect(protoOf(gameData, 'us_03')['enemy_start']).toBeUndefined(); // 大発だけ＝レーダーの掃引する艦の隊が無い
  });
});

describe('カスタムの写し（config/custom-loadout）', () => {
  it.each(TARGETS)('%s: 任務の block（store_item の印）と自艇の radar。base は変わらない（freeze）・ほかの艇と任務は同じ物', (id) => {
    const d = applyStoreItems(FROZEN, id, [ID]);
    expect(d).not.toBe(FROZEN);
    expect(protoOf(d, id)['radar']).toEqual({ model: 'so_early', fit: 'own', source: `design (ストアの品 ${ID}。config/custom-loadout)`, store_item: ID });
    expect(protoOf(FROZEN, id)['radar']).toBeUndefined();
    const boatId = getPrototypeMission(FROZEN, id).playerBoatId;
    const b0 = getBoatRecord(FROZEN, boatId) as unknown as { radar: Rec };
    const b1 = getBoatRecord(d, boatId) as unknown as { radar: Rec };
    expect(b1.radar).toEqual({ ...b0.radar, type: 'SO', range_m: 31000 });
    for (const b of d.boats.boats as readonly Rec[]) if (b['id'] !== boatId) expect((FROZEN.boats.boats as readonly Rec[]).includes(b), String(b['id'])).toBe(true);
    for (const m of d.missionsSeed.missions as readonly Rec[]) if (m['id'] !== id) expect((FROZEN.missionsSeed.missions as readonly Rec[]).includes(m), String(m['id'])).toBe(true);
    // 自艇の radar 以外の鍵は同じ値
    expect({ ...(b1 as unknown as Rec), radar: null }).toEqual({ ...(b0 as unknown as Rec), radar: null });
  });
  it('us_01 の Elco 77（base は range_m 0・型なし）にも SO 31,000 m を積む。base の記録はそのまま（デフォルトの世界が読む）', () => {
    const r0 = (getBoatRecord(FROZEN, 'us_elco77') as unknown as { radar: Rec }).radar;
    expect(r0).toEqual({ available_from: null, range_m: 0 });
    const r1 = (getBoatRecord(applyStoreItems(FROZEN, 'us_01', [ID]), 'us_elco77') as unknown as { radar: Rec }).radar;
    expect(r1).toEqual({ available_from: null, range_m: 31000, type: 'SO' });
  });
  it.each(TARGETS)('%s: デフォルト（custom の鍵なし）は base そのもの・カスタムの印は効く品だけ', (id) => {
    for (const hard of [false, true]) {
      const s = directSortie(id, 1, 'none', hard);
      expect(sortieGameData(FROZEN, s)).toBe(FROZEN);
      expect(withCustomLoadout(s, FROZEN, [ID]).custom).toEqual({ items: [ID] });
      expect(withCustomLoadout(directSortie('us_03', 1, 'none', hard), FROZEN, [ID]).custom).toBeUndefined();
    }
  });
});

describe('組み立て（systems/world-setup）', () => {
  it.each(TARGETS.flatMap((id) => [false, true].map((hard) => ({ id, hard }))))('$id hard=$hard: レーダーは us_04 と同じ so_early の値（付き方 own）。レーダーの鍵を除けば setup は品の無い夜と同じ（目とは別の感覚＝D-R1）', ({ id, hard }) => {
    expect(hasHardVariant(gameData, id)).toBe(true);
    const base = buildWorldSetup(FROZEN, id, { hard });
    expect('radar' in base).toBe(false);
    const d = applyStoreItems(FROZEN, id, [ID]);
    const a = buildWorldSetup(d, id, { hard });
    const us04 = buildWorldSetup(FROZEN, 'us_04').radar!;
    expect(a.radar).toEqual({ ...us04, fit: 'own' });
    const { radar: _r, ...rest } = a;
    expect(JSON.stringify(rest)).toBe(JSON.stringify(base));
    // 全部の品でも、レーダーの品の有る無しはレーダーの鍵だけ
    const all = getStoreCatalogue(gameData).items.map((x) => x.id);
    const withAll = buildWorldSetup(applyStoreItems(FROZEN, id, all), id, { hard });
    const without = buildWorldSetup(applyStoreItems(FROZEN, id, all.filter((x) => x !== ID)), id, { hard });
    const { radar: _r2, ...rest2 } = withAll;
    expect(JSON.stringify(rest2)).toBe(JSON.stringify(without));
  });
  it('全部の米の任務（ハードも）× 全部の品で組み立てが投げない', () => {
    const all = getStoreCatalogue(gameData).items.map((x) => x.id);
    for (const id of getStoreCatalogue(gameData).openMissionIds) {
      for (const hard of hasHardVariant(gameData, id) ? [false, true] : [false]) expect(() => buildWorldSetup(applyStoreItems(FROZEN, id, all), id, { hard }), `${id} ${hard}`).not.toThrow();
    }
  });
});

describe('V-R2 の日付と store_item（config/radar-mission-data）', () => {
  it('store_item の block は日付を見ない（us_01 は 1942-03・SO は 1943-07 から）。印の無い同じ block は日付で止まる', () => {
    const d = applyStoreItems(FROZEN, 'us_01', [ID]);
    expect(getRadarParams(d, getPrototypeMission(d, 'us_01'))).not.toBeNull();
    const noMark = clone();
    const elco77 = (noMark.boats.boats as Rec[]).find((b) => b['id'] === 'us_elco77')!;
    elco77['radar'] = { available_from: '1943-07', range_m: 31000, type: 'SO' };
    protoOf(noMark, 'us_01')['radar'] = { model: 'so_early', fit: 'own', source: 'x' };
    expect(() => getRadarParams(noMark, getPrototypeMission(noMark, 'us_01'))).toThrow(/V-R2/);
    // 艇の型と射程は印があっても見る（写しが積まなければ止まる）
    const noBoat = clone();
    protoOf(noBoat, 'us_01')['radar'] = { model: 'so_early', fit: 'own', source: 'x', store_item: ID };
    expect(() => getRadarParams(noBoat, getPrototypeMission(noBoat, 'us_01'))).toThrow(/range_m は正/);
  });
  it('missions_seed の block に store_item を置けば Boot が止める・空の store_item は形で止まる・今の data は通る', () => {
    expect(() => validateRadarMissions(gameData)).not.toThrow();
    const d = clone();
    (protoOf(d, 'us_04')['radar'] as Rec)['store_item'] = ID;
    expect(() => validateRadarMissions(d)).toThrow(/store_item はストアの写し/);
    const e = clone();
    protoOf(e, 'us_01')['radar'] = { model: 'so_early', fit: 'own', source: 'x', store_item: '' };
    expect(() => getRadarParams(e, getPrototypeMission(e, 'us_01'))).toThrow(/store_item は空でない文字列/);
  });
});

describe('Boot の検査（validateStore の V-S1・V-S2）', () => {
  it('今の data は通る', () => expect(() => validateStore(gameData)).not.toThrow());
  it.each([
    ['us_03 を外さない（艦の隊が無い）', (it: Rec) => (it['exclude_missions'] = ['us_04', 'us_05', 'us_06']), /V-S2: items\.radar_so: us_03 にはレーダーが映す艦の隊/],
    ['us_04 を外さない（既にレーダー）', (it: Rec) => (it['exclude_missions'] = ['us_03', 'us_05', 'us_06']), /V-S2: items\.radar_so: us_04 には既にレーダー/],
    ['型が radar.models に無い', (it: Rec) => ((it['effect'] as Rec)['model'] = 'so_mk2'), /V-S2: items\.radar_so\.effect\.model（so_mk2）が hit_rate_model\.json の radar\.models/],
    ['付き方が leader・own でない', (it: Rec) => ((it['effect'] as Rec)['fit'] = 'all'), /V-S1: items\.radar_so\.effect\.fit は leader・own/],
    ['boat_radar の鍵が足りない', (it: Rec) => delete ((it['effect'] as Rec)['boat_radar'] as Rec)['range_m'], /V-S1: items\.radar_so\.effect\.boat_radar の鍵はちょうど type・range_m/],
    ['boat_radar の射程が 0', (it: Rec) => (((it['effect'] as Rec)['boat_radar'] as Rec)['range_m'] = 0), /V-S1: items\.radar_so\.effect\.boat_radar: type は空でない文字列、range_m は正/],
    ['effect の鍵が余る', (it: Rec) => ((it['effect'] as Rec)['sweep_s'] = 2), /V-S1: items\.radar_so\.effect（mission_radar）の鍵はちょうど kind・model・fit・boat_radar/],
  ])('%s → 止める', (_label, f, re) => {
    expect(() => validateStore(withItem((it) => f(it)))).toThrow(re);
  });
});
