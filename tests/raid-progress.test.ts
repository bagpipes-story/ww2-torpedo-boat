// 殴り込みモード（v0.10.1 S1b）の面の進みと編成の覚え（core/raid-progress）と保存（systems/raid-storage）と結果の板の面の進みの行（ui/raid-lines の raidProgressLineJa）。
// 設計の既定（CLAUDE.md §2「殴り込みモード」）: 届いた面を保存・負けた面はやり直せる・面を勝つと次の面が開く（ユーザーの決め U-A4）・?debug の上書きは写し（保存しない）。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  RAID_PROGRESS_DEFAULT, RAID_STAGE_CAP, parseRaidProgress, raidNextOpen, raidProgressAfterWin, raidProgressWithChoice, serializeRaidProgress, type RaidEndNote,
} from '../src/core/raid-progress';
import { clearRaidMemory, enableRaidMemory, loadRaidProgress, raidMemoryOn, recordRaidChoice, recordRaidNight } from '../src/systems/raid-storage';
import { raidProgressLineJa } from '../src/ui/raid-lines';

/** 偽の localStorage（throwGet・throwSet で読めない・書けない端末） */
class FakeStorage {
  readonly map = new Map<string, string>();
  throwGet = false;
  throwSet = false;
  writes = 0;
  getItem(k: string): string | null {
    if (this.throwGet) throw new Error('blocked');
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.throwSet) throw new Error('quota');
    this.writes++;
    this.map.set(k, v);
  }
}

const KEY = 'night-hunters.raid';
let store: FakeStorage;
const g = globalThis as unknown as { localStorage?: FakeStorage };
const before = g.localStorage;

beforeEach(() => {
  clearRaidMemory();
  store = new FakeStorage();
  g.localStorage = store;
});
afterEach(() => {
  clearRaidMemory();
  if (before === undefined) delete g.localStorage;
  else g.localStorage = before;
});

describe('形と読み（core/raid-progress）', () => {
  it('何も無い・壊れた・形の違う保存は既定（1 面だけ・自動・1 隊・駆逐艦なし）', () => {
    expect(RAID_PROGRESS_DEFAULT).toEqual({ reached: 1, stage: 1, doctrine: 'auto', squads: 1, docks: 0, chosen: false, ownedSquads: 1, ownedDestroyers: 0 });
    for (const j of [null, '', '{', '[]', '"x"', '7', 'null']) expect(parseRaidProgress(j), String(j)).toEqual(RAID_PROGRESS_DEFAULT);
  });
  it('項目ごとに壊れた値だけ既定・届いた面より先の面は届いた面へ・天井 999', () => {
    // v0.13.1 S1: 前の版の destroyers（駆逐艦の数 n）は第 1〜n ドック（ビット）へ
    expect(parseRaidProgress(JSON.stringify({ reached: 3, stage: 2, doctrine: 'envelop', squads: 2, destroyers: 1, chosen: true }))).toEqual({ reached: 3, stage: 2, doctrine: 'envelop', squads: 2, docks: 0b1, chosen: true, ownedSquads: 1, ownedDestroyers: 0 });
    expect(parseRaidProgress(JSON.stringify({ destroyers: 3 })).docks).toBe(0b111);
    expect(parseRaidProgress(JSON.stringify({ docks: 0b1010, destroyers: 4 })).docks).toBe(0b1010); // docks があれば docks
    expect(parseRaidProgress(JSON.stringify({ docks: -1, destroyers: 2 })).docks).toBe(0b11); // 壊れた docks は destroyers から
    expect(parseRaidProgress(JSON.stringify({ docks: 1.5 })).docks).toBe(0);
    // v0.10.3〜v0.13.20 の「装備」の選び loadout: 前の保存は読めて捨てる（ほかの項目はそのまま・書き戻さない。v0.14.0 で殴り込みは任務の装備を読まなくなった）
    for (const loadout of ['default', 'custom', 'x', 3]) {
      const p = parseRaidProgress(JSON.stringify({ v: 1, reached: 12, stage: 11, doctrine: 'waves', squads: 8, docks: 0b1111, destroyers: 4, chosen: true, ownedSquads: 8, ownedDestroyers: 4, loadout }));
      expect(p).toEqual({ reached: 12, stage: 11, doctrine: 'waves', squads: 8, docks: 0b1111, chosen: true, ownedSquads: 8, ownedDestroyers: 4 });
      expect(Object.keys(JSON.parse(serializeRaidProgress(p)))).toEqual(['v', 'reached', 'stage', 'doctrine', 'squads', 'docks', 'destroyers', 'chosen', 'ownedSquads', 'ownedDestroyers']);
    }
    expect(parseRaidProgress(JSON.stringify({ reached: 3, ownedSquads: 4, ownedDestroyers: 2 }))).toMatchObject({ ownedSquads: 4, ownedDestroyers: 2 }); // v0.10.2
    expect(parseRaidProgress(JSON.stringify({ reached: 3, ownedSquads: 0, ownedDestroyers: -1 }))).toMatchObject({ ownedSquads: 1, ownedDestroyers: 0 });
    expect(parseRaidProgress(JSON.stringify({ reached: 0, stage: 5, doctrine: 3, squads: 1.5, destroyers: -1 }))).toEqual(RAID_PROGRESS_DEFAULT);
    expect(parseRaidProgress(JSON.stringify({ reached: 2, stage: 9 })).stage).toBe(2);
    expect(parseRaidProgress(JSON.stringify({ reached: RAID_STAGE_CAP + 1 })).reached).toBe(1);
    expect(parseRaidProgress(JSON.stringify({ reached: RAID_STAGE_CAP })).reached).toBe(RAID_STAGE_CAP);
  });
  it('書いて読めば同じ（形の版つき）', () => {
    const p = { reached: 4, stage: 3, doctrine: 'waves', squads: 3, docks: 0b101, chosen: true, ownedSquads: 4, ownedDestroyers: 3 };
    const j = serializeRaidProgress(p);
    expect(JSON.parse(j).v).toBe(1);
    expect(JSON.parse(j).destroyers).toBe(2); // 前の版のために選んだドックの数も書く
    expect(parseRaidProgress(j)).toEqual(p);
  });
  it('勝った夜: 届いた面の面を勝てば次の面が開く・前の面を勝っても開かない・天井で止まる', () => {
    const a = raidProgressAfterWin(RAID_PROGRESS_DEFAULT, 1);
    expect([a.opened, a.progress.reached]).toEqual([true, 2]);
    const b = raidProgressAfterWin({ ...RAID_PROGRESS_DEFAULT, reached: 3 }, 1);
    expect([b.opened, b.progress.reached]).toEqual([false, 3]);
    const c = raidProgressAfterWin({ ...RAID_PROGRESS_DEFAULT, reached: 3 }, 3);
    expect([c.opened, c.progress.reached]).toEqual([true, 4]);
    expect(raidProgressAfterWin({ ...RAID_PROGRESS_DEFAULT, reached: RAID_STAGE_CAP }, RAID_STAGE_CAP).opened).toBe(false);
  });
  it('出撃の選びとその時の手持ちを覚える（届いた面は変えない・先の面は届いた面へ）', () => {
    const p = raidProgressWithChoice({ ...RAID_PROGRESS_DEFAULT, reached: 2 }, 5, 'assault', 4, 0b10, { squads: 4, destroyers: 2 });
    expect(p).toEqual({ reached: 2, stage: 2, doctrine: 'assault', squads: 4, docks: 0b10, chosen: true, ownedSquads: 4, ownedDestroyers: 2 });
  });
  it('「次の面へ」は次の面まで届いている時だけ', () => {
    const n = (stage: number, reached: number): RaidEndNote => ({ won: false, stage, reached, opened: false, memory: false, saveFailed: false });
    expect(raidNextOpen(n(1, 1))).toBe(false);
    expect(raidNextOpen(n(1, 2))).toBe(true);
    expect(raidNextOpen(n(3, 3))).toBe(false);
  });
});

describe('保存（systems/raid-storage）', () => {
  it('勝てば届いた面が進み、localStorage の night-hunters.raid に 1 回書く。負けた夜と開いていた面の勝ちは書かない', () => {
    expect(loadRaidProgress()).toEqual(RAID_PROGRESS_DEFAULT);
    const lose = recordRaidNight(1, false);
    expect(lose).toEqual({ won: false, stage: 1, reached: 1, opened: false, memory: false, saveFailed: false });
    expect(store.writes).toBe(0);
    const win = recordRaidNight(1, true);
    expect(win).toEqual({ won: true, stage: 1, reached: 2, opened: true, memory: false, saveFailed: false });
    expect(store.writes).toBe(1);
    expect(JSON.parse(store.map.get(KEY)!).reached).toBe(2);
    const again = recordRaidNight(1, true);
    expect([again.opened, again.reached, store.writes]).toEqual([false, 2, 1]);
    expect(loadRaidProgress().reached).toBe(2);
  });
  it('出撃の選びを覚える（届いた面はそのまま）', () => {
    recordRaidNight(1, true);
    expect(recordRaidChoice(2, 'envelop', 1, 0, { squads: 2, destroyers: 1 })).toBe(true);
    expect(loadRaidProgress()).toEqual({ reached: 2, stage: 2, doctrine: 'envelop', squads: 1, docks: 0, chosen: true, ownedSquads: 2, ownedDestroyers: 1 });
  });
  it('?debug の写し: 保存の値から始め、勝っても localStorage は書かない（写しの中では開く）', () => {
    store.map.set(KEY, serializeRaidProgress({ ...RAID_PROGRESS_DEFAULT, reached: 2 }));
    enableRaidMemory();
    expect(raidMemoryOn()).toBe(true);
    const win = recordRaidNight(2, true);
    expect(win).toEqual({ won: true, stage: 2, reached: 3, opened: true, memory: true, saveFailed: false });
    expect(loadRaidProgress().reached).toBe(3);
    expect(store.writes).toBe(0);
    expect(JSON.parse(store.map.get(KEY)!).reached).toBe(2);
    clearRaidMemory();
    expect(loadRaidProgress().reached).toBe(2);
  });
  it('読めない端末は既定・書けない端末は勝っても「保存できなかった」（例外を外へ出さない）', () => {
    store.throwGet = true;
    expect(loadRaidProgress()).toEqual(RAID_PROGRESS_DEFAULT);
    store.throwGet = false;
    store.throwSet = true;
    const win = recordRaidNight(1, true);
    expect([win.opened, win.saveFailed]).toEqual([true, true]);
    expect(recordRaidChoice(1, 'auto', 1, 0, { squads: 1, destroyers: 0 })).toBe(false);
    delete g.localStorage;
    expect(loadRaidProgress()).toEqual(RAID_PROGRESS_DEFAULT);
    expect(recordRaidNight(1, true).saveFailed).toBe(true);
  });
});

describe('結果の板の面の進みの行（ui/raid-lines）', () => {
  const note = (o: Partial<RaidEndNote>): RaidEndNote => ({ won: true, stage: 1, reached: 2, opened: true, memory: false, saveFailed: false, ...o });
  it('開いた・勝利済み・負け・写し・保存できなかった', () => {
    expect(raidProgressLineJa(note({}))).toBe('2 面が開いた');
    expect(raidProgressLineJa(note({ stage: 1, reached: 3, opened: false }))).toBe('勝利（届いた面 3 面）');
    expect(raidProgressLineJa(note({ won: false, stage: 1, reached: 1, opened: false }))).toBe('届いた面 1 面（もう一度挑める）');
    expect(raidProgressLineJa(note({ memory: true }))).toBe('2 面が開いた ・ 試し（保存しない）');
    expect(raidProgressLineJa(note({ saveFailed: true }))).toBe('2 面が開いた ・ 保存できなかった');
  });
});
