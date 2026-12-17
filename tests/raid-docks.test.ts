// v0.13.1 S1: 殴り込みの友軍艦のドック（ユーザーの要望「4隻を1隻ずつスロットで管理するようにしてください。スロットの見た目はドック風に」）。
// ドックの並びと配備（core/raid-docks）・選びのビット（core/raid-progress）・世界の味方の艦のドックの番号と知らせ（core/raid-world・systems/raid-fx-bridge）・
// 選び方で夜が変わらない（出発点は艦の順のまま＝ドックの番号は知らせにだけ）・編成の画面の配線（ソース）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { raidMenuDockRect, raidMenuDockTitlePx, raidMenuForceRects, RAID_MENU_DOCK_PAD_X, RAID_MENU_DOCK_PX, RAID_MENU_DOCK_SUB_JA, RAID_MENU_DOCK_SUB_PX } from '../src/config/raid-menu-config';
import { DOCK_ALTAR_STEP, DOCK_BASIN_W, DOCK_CLASS_JA, DOCK_EMPTY_JA, DOCK_PX_PER_M, DOCK_SHIP_GAP } from '../src/config/store-dock-config';
import { raidDockOfItem, raidDocksOfStore } from '../src/core/raid-docks';
import { createRaidEventLog, RAID_EV_ALLY_SUNK, RAID_EV_ALLY_TORPEDOED } from '../src/core/raid-events';
import { raidDockCount, raidDockMask, raidDocksOf } from '../src/core/raid-progress';
import { RAID_END_NONE } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RaidFxBridge } from '../src/systems/raid-fx-bridge';
import { raidForceOf } from '../src/systems/raid-setup';
import { raidEventJa } from '../src/ui/raid-lines';
import { RAID_RULES, RAID_SETUP } from './raid-kit';
import { textWidthPx } from './pt-ui-kit';

const ALLIES = getRaidAllyCatalogue(gameData).allies;
const src = (p: string): string => readFileSync(join(__dirname, '../src', p), 'utf8');

describe('ドックの並びと配備（core/raid-docks）', () => {
  it('第 1〜4 ドック＝駆逐艦 1〜4 番艦（表の順）。配備は持ち物の id・艦の級は駆逐艦（S1）', () => {
    const none = raidDocksOfStore([], ALLIES);
    expect(none.map((d) => [d.n, d.item.id, d.deployed, d.ship])).toEqual([
      [1, 'raid_destroyer_1', false, null], [2, 'raid_destroyer_2', false, null], [3, 'raid_destroyer_3', false, null], [4, 'raid_destroyer_4', false, null],
    ]);
    expect(none).toHaveLength(RAID_RULES.allies.destroyersMax); // ドックの数は data の上限（V-S6: 全部買うとちょうど全戦力）
    const two = raidDocksOfStore(['raid_destroyer_1', 'raid_destroyer_2', 'raid_squad_2'], ALLIES);
    expect(two.map((d) => [d.deployed, d.ship])).toEqual([[true, 'dd'], [true, 'dd'], [false, null], [false, null]]);
    expect(['raid_destroyer_1', 'raid_destroyer_4', 'raid_squad_2', 'raid_dd_far', 'x'].map((id) => raidDockOfItem(id, ALLIES))).toEqual([1, 4, 0, 0, 0]);
  });
  it('選びのビット: 第 1〜n ドック・数・番号（1 から昇順）', () => {
    expect([0, 1, 2, 4, -1, 1.7].map(raidDockMask)).toEqual([0, 0b1, 0b11, 0b1111, 0, 0b1]);
    expect([0, 0b1, 0b1010, 0b1111].map(raidDockCount)).toEqual([0, 1, 2, 4]);
    expect(raidDocksOf(0b1010)).toEqual([2, 4]);
    expect(raidDocksOf(0)).toEqual([]);
  });
});

describe('ストアのドックの絵の縮尺（v0.13.1 IP1「ドッグの絵で戦艦がはみ出してしまってる」）', () => {
  it('どの段の艦も扉船の後の間から渠の奥の段の手前までに収まり、改装ごとに長くなる（駆逐艦 < 軽巡 < 重巡 < 戦艦）', () => {
    const al = RAID_RULES.allies;
    const ids = [al.enemyId, al.refits.cl.enemyId, al.refits.ca.enemyId, al.refits.bb.enemyId, al.refits.av.enemyId];
    const px = ids.map((id) => getEnemyRecord(gameData, id).length_m * DOCK_PX_PER_M);
    for (const [i, l] of px.entries()) expect(DOCK_SHIP_GAP + l, ids[i]).toBeLessThanOrEqual(DOCK_BASIN_W - 2 * DOCK_ALTAR_STEP - 16);
    expect(px[0]!).toBeLessThan(px[1]!);
    expect(px[1]!).toBeLessThan(px[2]!);
    expect(px[2]!).toBeLessThan(px[3]!);
  });
});

describe('世界の味方の艦のドックの番号（知らせにだけ使う）', () => {
  it('ドックを渡せば艦の順にその番号・渡さなければ 1, 2, …（前の版の夜と同じ）', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [2, 4]), 3);
    expect(w.allies.map((a) => a.dock)).toEqual([2, 4]);
    expect(createRaidWorld(RAID_SETUP, raidForceOf(2, 3, 'auto'), 3).allies.map((a) => a.dock)).toEqual([1, 2, 3]);
  });
  it('どのドックを選んでも夜は同じ（出発点は艦の順の start_x_m・乱数も同じ）＝第 2・第 4 ドックの夜は 2 隻の夜と 1 ビットも同じ', () => {
    const a = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [2, 4]), 11);
    const b = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto'), 11);
    expect(a.allies.map((x) => x.state.x)).toEqual(b.allies.map((x) => x.state.x));
    expect(a.allies.map((x) => x.state.x)).toEqual(RAID_RULES.allies.startXM.slice(0, 2));
    for (let i = 0; i < 2400; i++) {
      const ea = stepRaidWorld(a);
      const eb = stepRaidWorld(b);
      expect(ea, `${i}`).toBe(eb);
      if (ea !== RAID_END_NONE) break;
    }
    expect(a.allies.map((x) => [x.state.x, x.state.y, x.hp, x.afloat, x.torpedoesLeft])).toEqual(b.allies.map((x) => [x.state.x, x.state.y, x.hp, x.afloat, x.torpedoesLeft]));
    expect([a.nowS, a.torpedoHits, a.escortsSunk]).toEqual([b.nowS, b.torpedoHits, b.escortsSunk]);
  });
  it('検査: ドックは艦の数だけ・1〜destroyers_max・重ならない（ほかは投げる）', () => {
    const bad = (d: number[], n: number) => () => createRaidWorld(RAID_SETUP, raidForceOf(1, n, 'auto', d), 1);
    expect(bad([1, 1], 2)).toThrow();
    expect(bad([0], 1)).toThrow();
    expect(bad([RAID_RULES.allies.destroyersMax + 1], 1)).toThrow();
    expect(bad([1, 2], 1)).toThrow();
    expect(bad([1.5], 1)).toThrow();
    expect(bad([4, 1], 2)).not.toThrow(); // 並びは艦の順（昇順でなくてよい）
  });
  it('知らせ「味方の駆逐艦 N 番艦が沈没／に魚雷が命中」の N はドックの番号', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(1, 2, 'auto', [2, 4]), 5);
    const log = createRaidEventLog(16);
    const fx = new RaidFxBridge(log, 1);
    fx.w = w;
    fx.onUnitSunk(w.allies[1]!.unit);
    fx.onAllyTorpedoed(0, 0, 0, false);
    expect([log.kind[0], log.a[0], log.kind[1], log.a[1]]).toEqual([RAID_EV_ALLY_SUNK, 3, RAID_EV_ALLY_TORPEDOED, 1]);
    expect(raidEventJa(log.kind[0]!, log.a[0]!, log.b[0]!)).toBe('味方の駆逐艦 4 番艦が沈没');
    expect(raidEventJa(log.kind[1]!, log.a[1]!, log.b[1]!)).toBe('味方の駆逐艦 2 番艦に魚雷が命中');
  });
});

describe('編成の画面のドックの入り切り（v0.13.1 S1）', () => {
  it('駆逐艦の数の組（◀ 札 ▶）と同じ所を data の数で分ける・重ならず・字（題 24 px・2 行目 18 px）が余白の内', () => {
    const g = raidMenuForceRects(1);
    const n = RAID_RULES.allies.destroyersMax;
    const rs = Array.from({ length: n }, (_, k) => raidMenuDockRect(k, n));
    expect(rs[0]!.x).toBe(g.prev.x);
    expect(rs[n - 1]!.x + rs[n - 1]!.w).toBeCloseTo(g.next.x + g.next.w, 6);
    for (const r of rs) expect([r.y, r.h]).toEqual([g.card.y, g.card.h]);
    for (let k = 1; k < n; k++) expect(rs[k]!.x).toBeGreaterThan(rs[k - 1]!.x + rs[k - 1]!.w);
    const inner = rs[0]!.w - 2 * RAID_MENU_DOCK_PAD_X;
    for (const t of [DOCK_CLASS_JA.dd, DOCK_EMPTY_JA]) expect(textWidthPx(t, RAID_MENU_DOCK_PX), t).toBeLessThanOrEqual(inner);
    // v0.13.1 IP1: 艦の級はみな入り切りの内に収まる（「水上機母艦」は縮める。ほかは 24 px のまま）
    for (const t of Object.values(DOCK_CLASS_JA)) {
      const px = raidMenuDockTitlePx(t, 0, 4);
      expect(textWidthPx(t, px), t).toBeLessThanOrEqual(inner);
      expect(px, t).toBeGreaterThanOrEqual(t === DOCK_CLASS_JA.av ? 16 : RAID_MENU_DOCK_PX);
    }
    for (let k = 1; k <= n; k++) expect(textWidthPx(RAID_MENU_DOCK_SUB_JA(k), RAID_MENU_DOCK_SUB_PX)).toBeLessThanOrEqual(inner);
  });
  it('配線: 配備したドックだけ押せる・押すとビットを入れ替え・出撃はドックの番号と数を渡す', () => {
    const m = src('scenes/raid-menu-scene.ts');
    expect(m).toContain('      const on = k < this.owned.destroyers;\n');
    expect(m).toContain('        () => this.setDocks(this.docks ^ (1 << k)),\n');
    expect(m).toContain('      b.setEnabled(on);\n');
    expect(m).toContain('    const v = mask & ((1 << this.owned.destroyers) - 1);\n');
    expect(m).toContain('    const docks = raidDocksOf(this.docks);\n');
    expect(m).not.toContain('setDestroyers');
    const r = src('scenes/raid-scene.ts');
    expect(r).toContain('raidForceOf(s.squads, s.destroyers, s.doctrine, s.docks, s.tiers)'); // v0.13.1 S2: 艦の順の段も
  });
});
