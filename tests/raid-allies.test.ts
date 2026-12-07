// 殴り込みの味方（v0.10.2）: 表と夜の点の検査（config/raid-store-data の V-S5〜V-S7）・純粋な規則（core/raid-allies＝手持ち・前の品の鎖・交換・夜の点）・保存（systems/store-storage の
// purchaseStoreAlly・recordStoreRaid・読みで味方の id を落とさない）・任務の装備の世界に入らない（custom-loadout は味方の id を読まない）。
// 設計の既定（CLAUDE.md §2「殴り込みモード」）: 隊は最大 4 つ・買った駆逐艦は最大 2 隻・買った味方は沈んでも失わない。ユーザーの決め U-A7（2026-12-07）「殴り込みでも貯める」。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { effectiveStoreItems } from '../src/config/custom-loadout';
import { gameData, type GameData } from '../src/config/game-data';
import { getRaidAllyCatalogue, raidAllyById, validateRaidAllies } from '../src/config/raid-store-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { purchaseAlly, raidAllyLocked, raidNightCountsOf, raidNightScore, raidOwnedFromAllies } from '../src/core/raid-allies';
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

describe('表（data/store.json の allies・raid_points）', () => {
  it('5 品: 左の列に隊・右の列に駆逐艦（格子の順）・値段 7,500〜17,500（ユーザーの決め U-A8「約2.5倍」＝v0.10.2 の 2.5 倍）・前の品の鎖・夜の点は 命中 100・護衛の撃沈 300・勝利 1,000', () => {
    expect(CAT.allies.map((a) => [a.id, a.kind, a.nameJa, a.price, a.requires])).toEqual([
      ['raid_squad_2', 'squad', '第 2 隊', 7500, null],
      ['raid_destroyer_1', 'destroyer', '駆逐艦 1 番艦', 12500, null],
      ['raid_squad_3', 'squad', '第 3 隊', 12500, 'raid_squad_2'],
      ['raid_destroyer_2', 'destroyer', '駆逐艦 2 番艦', 17500, 'raid_destroyer_1'],
      ['raid_squad_4', 'squad', '第 4 隊', 17500, 'raid_squad_3'],
    ]);
    expect(CAT.allies.reduce((s, a) => s + a.price, 0)).toBe(67500); // v0.10.2 の 27,000 の 2.5 倍
    expect(CAT.points).toEqual({ hit: 100, escortSunk: 300, win: 1000 });
    // 全部買うとちょうど全戦力（raid.json の上限）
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
  });
  it('交換: 表に無い・持っている・前の品がまだ・点が足りない品は断る。成り立てば点を引いて持ち物に足す（装着の入り切り off は触らない）', () => {
    const s = { ...emptyStoreState(), points: 10000, owned: ['fuel_tank'], off: ['fuel_tank'] };
    expect(purchaseAlly(s, undefined)).toEqual({ ok: false, reason: 'unknown' });
    expect(raidAllyLocked(s.owned, ally('raid_squad_3'))).toBe(true);
    expect(purchaseAlly(s, ally('raid_squad_3'))).toEqual({ ok: false, reason: 'locked' });
    expect(purchaseAlly({ ...s, points: 7499 }, ally('raid_squad_2'))).toEqual({ ok: false, reason: 'short' });
    const r = purchaseAlly(s, ally('raid_squad_2'));
    expect(r).toEqual({ ok: true, state: { ...s, points: 2500, owned: ['fuel_tank', 'raid_squad_2'], off: ['fuel_tank'] } });
    if (!r.ok) return;
    expect(purchaseAlly(r.state, ally('raid_squad_2'))).toEqual({ ok: false, reason: 'owned' });
    expect(raidAllyLocked(r.state.owned, ally('raid_squad_3'))).toBe(false);
    expect(s.owned).toEqual(['fuel_tank']); // 元の物は変えない
  });
  it('夜の点: 命中 × 100 ＋ 撃沈した護衛 × 300 ＋ 勝てば 1,000（負・NaN は 0）。世界の数は結果の板と同じ（命中・撃沈・勝ち）', () => {
    const p = CAT.points;
    expect(raidNightScore(p, { hits: 7, escortsSunk: 1, won: true })).toBe(700 + 300 + 1000);
    expect(raidNightScore(p, { hits: 1, escortsSunk: 0, won: false })).toBe(100);
    expect(raidNightScore(p, { hits: -3, escortsSunk: Number.NaN, won: false })).toBe(0);
    expect(raidNightCountsOf({ torpedoHits: 4, escortsSunk: 2, end: RAID_END_WIN })).toEqual({ hits: 4, escortsSunk: 2, won: true });
    expect(raidNightCountsOf({ torpedoHits: 4, escortsSunk: 2, end: RAID_END_DAWN }).won).toBe(false);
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
    expect(loadStoreState(gameData)).toMatchObject({ points: 1000, owned: ['raid_squad_2', 'raid_squad_3'] });
    // 表に無い id は落とす（v0.9 の作法のまま。味方の id は表にある）
    expect(parseStoreState(ls.map.get('night-hunters.store')!, new Set(['raid_squad_2'])).owned).toEqual(['raid_squad_2']);
  });
  it('殴り込みの夜の点: 足して 1 回の setItem（倍率は normal＝1）。書けなければ saved false で例外を出さない', () => {
    ls.map.set('night-hunters.store', serializeStoreState({ ...emptyStoreState(), points: 500, granted: true }));
    const n = recordStoreRaid(gameData, { hits: 3, escortsSunk: 1, won: false });
    expect(n).toEqual({ credited: 600, granted: 0, total: 1100, saved: true, memory: false });
    expect(ls.writes).toBe(1);
    ls.failWrites = true;
    expect(recordStoreRaid(gameData, { hits: 0, escortsSunk: 0, won: true })).toEqual({ credited: 1000, granted: 0, total: 2100, saved: false, memory: false });
    expect(loadStoreState(gameData).points).toBe(1100);
  });
  it('?debug の財布の写し（Boot の殴り込みの試し）: 足しても localStorage は書かない・memory の印', () => {
    ls.map.set('night-hunters.store', serializeStoreState({ ...emptyStoreState(), points: 500, granted: true }));
    expect(storeMemoryOn()).toBe(false);
    enableStoreMemory(gameData, null);
    expect(storeMemoryOn()).toBe(true);
    expect(recordStoreRaid(gameData, { hits: 1, escortsSunk: 0, won: false })).toEqual({ credited: 100, granted: 0, total: 600, saved: true, memory: true });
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
