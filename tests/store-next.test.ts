// ストアの「次に何ができるか」（v0.13.7。core/store-next）: 次の目標・交換できる数・種類のボタンが選ぶ品・開いた時に選ぶ札。殴り込みの「交換できる」は ui/store-entries の規則と同じ。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { buyCounts, gearBuyable, nextGear, openingBranch, openingEntry, raidShortfall, railPick } from '../src/core/store-next';
import { SeededRng } from '../src/core/rng';
import { purchaseAlly } from '../src/core/raid-allies';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { storeEntriesOf, storeEntryAction, storeEntryBuyable } from '../src/ui/store-entries';
import { storeActionView } from '../src/ui/store-action-view';
import { storeWorkCells } from '../src/ui/store-gains';

const ITEMS = getStoreCatalogue(gameData).items;
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const st = (points: number, owned: string[] = [], off: string[] = []): StoreState => ({ ...emptyStoreState(), points, owned, off });
const P = { done: 6, total: 13 };

/** 乱数の持ち物（前の品の鎖を守って買い進める）と点 */
function randomRaidState(rng: SeededRng): StoreState {
  let s = st(9_999_999);
  const n = Math.floor(rng.next() * 60);
  for (let i = 0; i < n; i++) {
    const r = purchaseAlly(s, ALLIES[Math.floor(rng.next() * ALLIES.length)], 0, ALLIES);
    if (r.ok) s = r.state;
  }
  return { ...s, points: Math.floor(rng.next() * 60_000) };
}

describe('艇の装備', () => {
  it('次の目標は持っていない一番安い品（同じ値段は表の順・ご褒美は数えない）・みな持てば −1', () => {
    expect(ITEMS[nextGear(ITEMS, [])]!.id).toBe('fuel_tank'); // 3,000 が 2 つ＝表の順
    expect(ITEMS[nextGear(ITEMS, ['fuel_tank'])]!.id).toBe('gun_37mm');
    expect(nextGear(ITEMS, ITEMS.filter((i) => !i.reward).map((i) => i.id))).toBe(-1);
  });
  it('交換できる数は点と持ち物から（ご褒美は数えない）', () => {
    const s = st(5000, ['fuel_tank']);
    const want = ITEMS.filter((i) => !i.reward && i.price <= 5000 && i.id !== 'fuel_tank').length;
    expect(buyCounts(s, ITEMS, [], () => false)).toEqual({ gear: want, raid: 0 });
    expect(ITEMS.filter((i) => i.reward).every((i) => !gearBuyable(st(9_999_999), i))).toBe(true);
  });
  it('種類のボタン: 前に選んだ品 → その種類の次の目標 → 最初の品', () => {
    const guns = ITEMS.map((i, k) => [i, k] as const).filter(([i]) => i.effect.kind === 'boat_gun_heavy').map(([, k]) => k);
    const g40 = ITEMS.findIndex((i) => i.id === 'gun_40mm');
    expect(railPick(ITEMS, guns, g40, [])).toBe(g40);
    expect(railPick(ITEMS, guns, undefined, [])).toBe(guns[0]); // 37mm 3,000
    expect(railPick(ITEMS, guns, 0, ['gun_37mm'])).toBe(nextGear(ITEMS.map((i, k) => (guns.includes(k) ? i : { ...i, reward: true })), ['gun_37mm'])); // 0 はこの種類の品でない＝その種類の次の目標
    expect(railPick(ITEMS, guns, undefined, guns.map((k) => ITEMS[k]!.id))).toBe(guns[0]);
  });
  it('開いた時は 今交換できる品のうち一番多くの任務で効く物（同じなら安い方 → 表の順）→ 無ければ次の目標 → みな持っていれば最後の品', () => {
    const open = (s: StoreState): string => {
      const E = storeEntriesOf(gameData, 'gear', s.owned);
      return E[openingEntry(s, E, (i) => storeWorkCells(gameData, E[i]!.item!).filter((c) => c.works).length)]!.id;
    };
    expect(open(st(3000))).toBe('fuel_tank'); // 3,000 の 2 品: 燃料は 7 任務・37mm は us_01 だけ
    expect(open(st(3000, ['fuel_tank']))).toBe('gun_37mm');
    expect(open(st(21_400, ['fuel_tank']))).toBe('smoke_large'); // 7 任務で効く煙幕と 40mm のうち安い方
    expect(open(st(100, ['fuel_tank']))).toBe('gun_37mm'); // 交換できる品が無い＝次の目標（一番安い）
    // 任務の数を渡さなければ安い順
    expect(openingEntry(st(9_999_999), storeEntriesOf(gameData, 'gear'))).toBe(0);
    expect(openingEntry(st(0), storeEntriesOf(gameData, 'gear'))).toBe(0);
    const all = ITEMS.map((i) => i.id);
    expect(openingEntry(st(0, all), storeEntriesOf(gameData, 'gear', all))).toBe(ITEMS.length - 1);
  });
});

describe('殴り込み', () => {
  it('足りない点が 0 ＝ ui/store-entries の「交換できる」（乱数の持ち物 200 通り）', () => {
    const rng = new SeededRng(7);
    for (let i = 0; i < 200; i++) {
      const s = randomRaidState(rng);
      for (const e of storeEntriesOf(gameData, 'ally', s.owned, s.off)) expect(raidShortfall(s, e) === 0, `${e.id} ${s.points}`).toBe(storeEntryBuyable(s, e));
    }
  });
  it('開いた時は 進めるドックの若い番号 → 交換できる隊 → 足りない点の少ない札', () => {
    const open = (s: StoreState): string => {
      const E = storeEntriesOf(gameData, 'ally', s.owned, s.off);
      return E[openingEntry(s, E)]!.id;
    };
    expect(open(st(0))).toBe('raid_pt_smoke'); // 一番近い札（v0.14.0: 魚雷艇の大型煙幕 4,000。前は第 2 隊 7,500）
    expect(open(st(8000))).toBe('raid_squad_2');
    expect(open(st(13_000))).toBe('raid_destroyer_1'); // ドックが先
    expect(open(st(16_000, ['raid_destroyer_1']))).toBe('raid_dock_1_cl');
    expect(open(st(16_000, ['raid_destroyer_1', 'raid_dock_1_cl']))).toBe('raid_destroyer_2');
    const all = ALLIES.map((a) => a.id).filter((id) => !/_av$/.test(id));
    expect(open(st(0, all))).toBe('raid_dock_1_bb'); // みな済み＝第 1 ドック
  });
});

describe('重巡のドックの 2 択の初め（openingBranch）', () => {
  const CA = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca'];
  const of = (points: number, owned: string[], off: string[] = []): 0 | 1 => openingBranch(st(points), storeEntriesOf(gameData, 'ally', owned, off).find((e) => e.dock === 1)!);
  it('戦艦の点が足りず水上機母艦には足りる時だけ 1（29,999・30,000・41,999・42,000 点）。下げたドックも同じ・2 択の無いドックと強化と隊は 0', () => {
    expect([0, 29_999, 30_000, 41_999, 42_000, 9e6].map((p) => of(p, CA))).toEqual([0, 0, 1, 1, 0, 0]);
    expect(of(35_000, CA, ['raid_dock_1_ca'])).toBe(1);
    for (const own of [[], CA.slice(0, 1), CA.slice(0, 2), [...CA, 'raid_dock_1_bb'], [...CA, 'raid_dock_1_av']]) expect(of(35_000, own)).toBe(0);
    for (const e of storeEntriesOf(gameData, 'ally', CA)) if (e.dock !== 1) expect(openingBranch(st(35_000), e), e.id).toBe(0);
  });
  it('選んだドックの主ボタンが押せないのは、2 つとも足りない時だけ', () => {
    const e = storeEntriesOf(gameData, 'ally', CA).find((x) => x.dock === 1)!;
    for (let p = 0; p <= 60_000; p += 500) expect(p >= (openingBranch(st(p), e) === 1 ? e.alt!.price : e.price), `${p}`).toBe(raidShortfall(st(p, CA), e) === 0);
  });
});

describe('主ボタンの見た目（ui/store-action-view）', () => {
  const look = (s: StoreState, id: string, tab: 'gear' | 'ally' = 'gear', alt = false): string => {
    const e = storeEntriesOf(gameData, tab, s.owned, s.off).find((x) => x.id === id)!;
    const v = storeActionView(s, e, storeEntryAction(s, e, P), alt ? e.alt : null);
    return v.ratio === undefined ? v.look : `${v.look} ${v.ratio.toFixed(2)}`;
  };
  it('艇の装備: 交換できる・足りない・外す・装着する・ご褒美', () => {
    expect(look(st(6000), 'engine_tuned')).toBe('gold');
    expect(look(st(3000), 'engine_tuned')).toBe('short 0.50');
    expect(look(st(0, ['engine_tuned']), 'engine_tuned')).toBe('glass');
    expect(look(st(0, ['engine_tuned'], ['engine_tuned']), 'engine_tuned')).toBe('gold');
    expect(look(st(9e6), 'crew_veteran')).toBe('reward');
    expect(look(st(0, ['crew_veteran']), 'crew_veteran')).toBe('glass');
  });
  it('殴り込み: 前の品がまだ・足りない・ドックへ・済み（act は今の規則のまま）', () => {
    expect(look(st(9e6), 'raid_destroyer_2', 'ally')).toBe('done'); // 先に第 1 ドックを配備
    expect(look(st(6250), 'raid_destroyer_1', 'ally')).toBe('short 0.50');
    expect(look(st(0), 'raid_cl_rapid', 'ally')).toBe('glass'); // 第 N ドックへ
    expect(look(st(0, ['raid_destroyer_1']), 'raid_dd_far', 'ally')).toBe('short 0.00');
    const bb = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca'];
    expect(look(st(30_000, bb), 'raid_dock_1_bb', 'ally')).toBe('short 0.71');
    expect(look(st(0, [...bb, 'raid_dock_1_bb']), 'raid_dock_1_bb', 'ally')).toBe('done');
  });
});
