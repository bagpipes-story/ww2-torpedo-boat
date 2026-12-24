// v0.13.1 S1: 殴り込みの友軍艦のドック（ユーザーの要望「4隻を1隻ずつスロットで管理するようにしてください。スロットの見た目はドック風に」）。
// ドックの並びと配備（core/raid-docks）・選びのビット（core/raid-progress）・世界の味方の艦のドックの番号と知らせ（core/raid-world・systems/raid-fx-bridge）・
// 選び方で夜が変わらない（出発点は艦の順のまま＝ドックの番号は知らせにだけ）・編成の画面の配線（ソース）。
// v0.13.1 IP4-1（ユーザーの要望「購入済みの艦種を選んだ場合はその艦種にチェンジできるように」）: 出撃する艦 fit・替えられる艦 fits・入れ替え raidDockSwitch（保存の off を使う）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { raidMenuDockRect, raidMenuDockTitlePx, raidMenuForceRects, RAID_MENU_DOCK_PAD_X, RAID_MENU_DOCK_PX, RAID_MENU_DOCK_SUB_JA, RAID_MENU_DOCK_SUB_PX } from '../src/config/raid-menu-config';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../src/config/store-dock-config';
import { PORT_DOCK, portGeo } from '../src/config/store-port-config';
import { raidDockClassOf, raidDockFitOf, raidDockFits, raidDockOfItem, raidDocksOfStore, raidDockSwitch, raidDockTiers, type RaidDockClass } from '../src/core/raid-docks';
import { purchaseAlly, raidTierReached } from '../src/core/raid-allies';
import { RAID_TIER_IDS } from '../src/core/raid-refit';
import { raidUpgradeTracks } from '../src/core/raid-upgrade-tracks';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState, equippedItemIds, parseStoreState, serializeStoreState, type StoreState } from '../src/core/store';
import { effectiveStoreItems } from '../src/config/custom-loadout';
import { raidEffectiveGear } from '../src/config/raid-loadout';
import { getStoreCatalogue } from '../src/config/store-data';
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

describe('ストアのドックの絵の縮尺（v0.13.1 IP1「ドッグの絵で戦艦がはみ出してしまってる」。v0.13.8 から画面の幅で 1.28〜1.62 px/m）', () => {
  it('どの段の艦も扉船の後の間から渠の奥の段（4 段・外から内へ 4 px ずつ）の手前までに収まり、改装ごとに長くなる（駆逐艦 < 軽巡 < 重巡 < 戦艦）', () => {
    const al = RAID_RULES.allies;
    const ids = [al.enemyId, al.refits.cl.enemyId, al.refits.ca.enemyId, al.refits.bb.enemyId, al.refits.av.enemyId];
    for (let W = 1280; W <= 1584; W += 8) {
      const g = portGeo(W);
      expect(g.k, `${W}`).toBeGreaterThanOrEqual(1.28);
      const px = ids.map((id) => getEnemyRecord(gameData, id).length_m * g.k);
      for (const [i, l] of px.entries()) expect(PORT_DOCK.bow + l, `${W} ${ids[i]}`).toBeLessThanOrEqual(g.basinW - 4 * 4 * 0.8);
      expect(px[0]!).toBeLessThan(px[1]!);
      expect(px[1]!).toBeLessThan(px[2]!);
      expect(px[2]!).toBeLessThan(px[3]!);
    }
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

describe('ドックの艦を買った艦級へ替える（v0.13.1 IP4-1）', () => {
  const IDS = ALLIES.map((a) => a.id);
  const GEAR = getStoreCatalogue(gameData).items.map((x) => x.id);
  const S = (owned: readonly string[], off: readonly string[] = [], points = 1234): StoreState => ({ ...emptyStoreState(), owned: [...owned], off: [...off], points });
  /** 第 1 ドックを重巡まで（戦艦も持つ）・第 2 ドックは軽巡まで */
  const OWN = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_bb', 'raid_destroyer_2', 'raid_dock_2_cl', 'torp_mk13'];
  it('off が空なら出撃する艦は持っている一番上（乱数の持ち物 500＝前の版の保存と同じ）', () => {
    const r = new SeededRng(401);
    for (let k = 0; k < 500; k++) {
      const owned = IDS.filter(() => r.next() < 0.5);
      for (const d of raidDocksOfStore(owned, ALLIES)) {
        expect(d.fit, `${k} ${d.n}`).toBe(d.ship);
        expect(d.fits.length > 0, `${k} ${d.n}`).toBe(d.deployed);
        if (d.ship !== null) expect(d.fits[d.fits.length - 1]).toBe(d.ship); // 一番上は fits の最後
      }
    }
  });
  it('替えられる艦は駆逐艦と持っている改装（表の順・最終段は 1 つ）・未配備は空', () => {
    expect(raidDockFits(1, OWN, ALLIES)).toEqual(['dd', 'cl', 'ca', 'bb']);
    expect(raidDockFits(2, OWN, ALLIES)).toEqual(['dd', 'cl']);
    expect(raidDockFits(3, OWN, ALLIES)).toEqual([]);
    expect(raidDockFits(1, [...OWN, 'raid_dock_1_av'], ALLIES)).toEqual(['dd', 'cl', 'ca', 'av']); // 壊れた保存で両方の最終段＝ship と同じ 1 つ
    expect(raidDockClassOf(1, [...OWN, 'raid_dock_1_av'], ALLIES)).toBe('av');
  });
  it('どの替えられる艦へ替えてもその艦になる・点・持ち物・艇の装備の off・ほかのドックは変えない（乱数の持ち物 300）', () => {
    const r = new SeededRng(409);
    for (let k = 0; k < 300; k++) {
      const owned = [...IDS, ...GEAR].filter(() => r.next() < 0.55);
      const gearOff = GEAR.filter((x) => owned.includes(x) && r.next() < 0.5);
      let s = S(owned, gearOff);
      for (const d0 of raidDocksOfStore(owned, ALLIES)) {
        for (const t of [...d0.fits].reverse()) {
          const before = raidDocksOfStore(s.owned, ALLIES, s.off);
          const n = raidDockSwitch(s, d0.n, t, ALLIES);
          if (raidDockFitOf(d0.n, s.owned, s.off, ALLIES) === t) {
            expect(n, `${k} ${d0.n} ${t}`).toBeNull();
            continue;
          }
          expect(n, `${k} ${d0.n} ${t}`).not.toBeNull();
          expect(raidDockFitOf(d0.n, n!.owned, n!.off, ALLIES)).toBe(t);
          expect([n!.points, n!.owned, n!.mode, n!.granted]).toEqual([s.points, s.owned, s.mode, s.granted]);
          expect(n!.off.filter((x) => GEAR.includes(x))).toEqual(s.off.filter((x) => GEAR.includes(x)));
          const after = raidDocksOfStore(n!.owned, ALLIES, n!.off);
          for (const [j, d] of after.entries()) {
            expect([d.ship, d.fits], `${k} ${d.n}`).toEqual([before[j]!.ship, before[j]!.fits]);
            if (d.n !== d0.n) expect(d.fit, `${k} ほかのドック ${d.n}`).toBe(before[j]!.fit);
          }
          expect(n!.off.every((x) => n!.owned.includes(x))).toBe(true); // off は持っている品だけ（読みで落とされない）
          s = n!;
        }
      }
    }
  });
  it('替えられない: 未配備・持っていない艦級・もう一方の最終段・今の艦（null・s は変えない）', () => {
    const s = S(OWN);
    const copy = JSON.stringify(s);
    const no: [number, RaidDockClass][] = [[3, 'dd'], [2, 'ca'], [1, 'av'], [1, 'bb'], [2, 'cl']];
    for (const [n, t] of no) expect(raidDockSwitch(s, n, t, ALLIES), `${n} ${t}`).toBeNull();
    expect(JSON.stringify(s)).toBe(copy);
    const dd = raidDockSwitch(s, 1, 'dd', ALLIES)!;
    expect(dd.off.sort()).toEqual(['raid_dock_1_bb', 'raid_dock_1_ca', 'raid_dock_1_cl']);
    expect(raidDockSwitch(dd, 1, 'dd', ALLIES)).toBeNull();
    expect(raidDockFitOf(1, dd.owned, dd.off, ALLIES)).toBe('dd');
    const ca = raidDockSwitch(dd, 1, 'ca', ALLIES)!;
    expect(ca.off).toEqual(['raid_dock_1_bb']);
    expect(raidDockSwitch(ca, 1, 'bb', ALLIES)!.off).toEqual([]);
    expect(JSON.stringify(s)).toBe(copy);
  });
  it('下げた後に次の改装を交換すると、新しい一番上が出撃する艦になる', () => {
    const s0 = S(['raid_destroyer_1', 'raid_dock_1_cl'], [], 999_999);
    const dd = raidDockSwitch(s0, 1, 'dd', ALLIES)!;
    expect(raidDocksOfStore(dd.owned, ALLIES, dd.off)[0]!.fit).toBe('dd');
    const r = purchaseAlly(dd, ALLIES.find((a) => a.id === 'raid_dock_1_ca'), ALLIES);
    expect(r.ok).toBe(true);
    const s1 = (r as { state: StoreState }).state;
    const d = raidDocksOfStore(s1.owned, ALLIES, s1.off)[0]!;
    expect([d.ship, d.fit]).toEqual(['ca', 'ca']);
    const cl = raidDockSwitch(s1, 1, 'cl', ALLIES)!; // 次に替えるとこのドックの組を書き直す（前に残った軽巡の印は消える）
    expect(cl.off).toEqual(['raid_dock_1_ca']);
  });
  it('替えても届いた艦級と強化の開き（raidTierReached・raidUpgradeTracks の open）は同じ＝閉じない', () => {
    const s = S(OWN);
    const dd = raidDockSwitch(s, 1, 'dd', ALLIES)!;
    for (const t of RAID_TIER_IDS) expect(raidTierReached(dd.owned, ALLIES, t), t).toBe(raidTierReached(s.owned, ALLIES, t));
    expect(raidUpgradeTracks(dd.owned, ALLIES).map((x) => [x.tier, x.open, x.level])).toEqual(raidUpgradeTracks(s.owned, ALLIES).map((x) => [x.tier, x.open, x.level]));
  });
  it('出撃の段（raidDockTiers）は出撃する艦・保存の読み書きで off の改装の id は残り、持っていない id は落ちる', () => {
    const s = raidDockSwitch(S(OWN), 1, 'cl', ALLIES)!;
    expect(raidDockTiers([1, 2, 3], s.owned, ALLIES, s.off)).toEqual([1, 1, 0]);
    expect(raidDockTiers([1, 2, 3], s.owned, ALLIES)).toEqual([3, 1, 0]); // off を渡さなければ前の版と同じ一番上
    const known = new Set([...IDS, ...GEAR]);
    const back = parseStoreState(serializeStoreState({ ...s, off: [...s.off, 'raid_dock_3_cl'] }), known);
    expect(back.off.sort()).toEqual(['raid_dock_1_bb', 'raid_dock_1_ca']);
    expect(raidDockFitOf(1, back.owned, back.off, ALLIES)).toBe('cl');
  });
  it('艇の装備を読む所は off の改装の id を読まない（装着中の品・任務と殴り込みで効く品が同じ）', () => {
    const owned = [...OWN, 'smoke_large', 'engine_tuned'];
    const plain = S(owned, ['smoke_large']);
    const sw = raidDockSwitch(plain, 1, 'dd', ALLIES)!;
    const gearOf = (s: StoreState): string[] => equippedItemIds(s).filter((x) => GEAR.includes(x));
    expect(gearOf(sw)).toEqual(gearOf(plain));
    expect(raidEffectiveGear(gameData, equippedItemIds(sw))).toEqual(raidEffectiveGear(gameData, equippedItemIds(plain)));
    for (const m of ['us_01', 'us_02', 'us_06']) expect(effectiveStoreItems(gameData, m, equippedItemIds(sw)), m).toEqual(effectiveStoreItems(gameData, m, equippedItemIds(plain)));
  });
  it('配線: 編成の画面のドックの段は保存の off も読む（systems/raid-entry）', () => {
    expect(src('scenes/raid-menu-scene.ts')).toContain('raidDockTiersStored(this.data0, dmax);');
    expect(src('systems/raid-entry.ts')).toContain('return raidDockTiers(Array.from({ length: n }, (_, k) => k + 1), s.owned, getRaidAllyCatalogue(data).allies, s.off);');
  });
});
