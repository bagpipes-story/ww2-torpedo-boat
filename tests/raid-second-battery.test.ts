// 殴り込みの戦艦の追加装備「両用砲指揮装置」（v0.13.9。core/raid-second-battery）: 主砲とは別の 5 インチの組が、近い護衛の駆逐艦を撃つ（5,000 m まで）。
// 旗艦・巡洋艦・戦艦は撃たない（ユーザーの決め U-A19 の口径の段＝5 インチは駆逐艦まで）・今の砲の組の的と弾には触らない・開戦 6 秒は撃たない・乱数は seed+67 だけ。
import { describe, expect, it } from 'vitest';
import { RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_FLAGSHIP, RAID_SEED_ALLY_BATTERY, type RaidWorld } from '../src/core/raid-types';
import { stepRaidWorld } from '../src/core/raid-world';
import { fitWorld, holdFire, put, quiet, run, untouched } from './raid-fittings-kit';

const BAT = ['raid_bb_battery_3'];

/** 戦艦 1 隻が (6000, 6500)・旗艦が (6000, 3500)・護衛 1 が at にいる海（止めたまま） */
function sea(ids: readonly string[], at: readonly [number, number], seed = 9): { w: RaidWorld; pin: (v: RaidWorld) => void } {
  const w = fitWorld(1, ids, [RAID_TIER_BB], seed);
  quiet(w, [1]);
  holdFire(w);
  const pin = (v: RaidWorld): void => {
    put(v.ships[RAID_FLAGSHIP]!, 6000, 3500, 90, 0);
    put(v.ships[1]!, at[0], at[1], 90, 0);
    put(v.allies[0]!, 6000, 6500, 0, 0);
    for (const b of v.boats) Object.assign(b.state, { x: 11_900, y: 9900 });
  };
  pin(w);
  return { w, pin };
}

describe('両用砲指揮装置', () => {
  it('旗艦を主砲で撃ちながら、別の組は護衛の駆逐艦を撃つ。旗艦は番号 0 のまま一度も的にしない。5,000 m の外の駆逐艦も撃たない', () => {
    const { w, pin } = sea(BAT, [8500, 5000]);
    const a = w.allies[0]!;
    const seen = new Set<number>();
    run(w, 40, (v) => {
      pin(v);
      if (v.nowS > 7) seen.add(a.battery!.target);
      v.ships[RAID_FLAGSHIP]!.hitsTaken = 0;
      v.ships[1]!.hullHp = v.ships[1]!.kit.hullHp;
    });
    expect([[...seen], a.target]).toEqual([[1], RAID_FLAGSHIP]);
    expect(a.gunHits).toBeGreaterThan(0);
    const far = sea(BAT, [10_800, 4500]); // 5,200 m
    run(far.w, 20, far.pin);
    expect(far.w.allies[0]!.battery!.target).toBe(-1);
    expect(far.w.allies[0]!.battery!.state.shells.some((s) => s.active)).toBe(false);
  });
  it('巡洋艦・戦艦・水上機母艦しかいなければ何も撃たない（14 面の駆逐艦を沈めた海）。的は駆逐艦の段が撃てる艦だけ', () => {
    const w = fitWorld(14, BAT, [RAID_TIER_BB], 4);
    const mask = w.setup.stage.allyTargetMask;
    holdFire(w);
    for (const s of w.ships) if ((mask[s.index]! & 1) !== 0) s.sinking = true;
    expect(w.ships.filter((s) => !s.sinking).length).toBeGreaterThan(5);
    let fired = 0;
    run(w, 60, () => {
      if (w.allies[0]!.battery!.target >= 0) fired++;
    });
    expect(fired).toBe(0);
    expect(untouched(w.rng.allyBattery, 4, RAID_SEED_ALLY_BATTERY)).toBe(true);
    // 駆逐艦のいる夜: 的になった艦はみな駆逐艦のビットを持つ
    const v = fitWorld(14, BAT, [RAID_TIER_BB, RAID_TIER_BB], 4);
    const got = new Set<number>();
    run(v, 100, () => v.allies.forEach((a) => a.battery!.target >= 0 && got.add(a.battery!.target)));
    expect(got.size).toBeGreaterThan(0);
    for (const i of got) expect((mask[i]! & 1) !== 0 && i !== RAID_FLAGSHIP, String(i)).toBe(true);
  });
  it('開戦 6 秒は撃たない・戦艦が沈めば撃たない（どちらも乱数を引かない）', () => {
    const { w, pin } = sea(BAT, [7000, 5500]);
    const open = w.setup.rules.enemy.openFireS;
    const active = (): boolean => w.allies[0]!.battery!.state.shells.some((s) => s.active);
    while (w.nowS < open - 0.02) {
      stepRaidWorld(w);
      pin(w);
      expect(w.nowS < open ? active() : false).toBe(false);
    }
    run(w, 0.1, pin);
    expect(active()).toBe(true);
    const sunk = sea(BAT, [7000, 5500], 12);
    sunk.w.allies[0]!.afloat = false;
    run(sunk.w, 20, sunk.pin);
    expect(untouched(sunk.w.rng.allyBattery, 12, RAID_SEED_ALLY_BATTERY)).toBe(true);
  });
  it('今の砲の組は変わらない: 別の組が初めて当てるまで、主砲の的・弾・動き・ほかの全部の乱数が、買っていない夜と 1 ビットも同じ', () => {
    for (const [stage, tiers, seed] of [[14, [RAID_TIER_BB, RAID_TIER_BB, RAID_TIER_CL, RAID_TIER_CA], 3], [5, [RAID_TIER_BB], 6]] as const) {
      const on = fitWorld(stage, BAT, tiers, seed, 4);
      const off = fitWorld(stage, [], tiers, seed, 4);
      let hit = false;
      for (const a of on.allies) {
        if (a.battery === null) continue;
        const ev = a.battery.events;
        const inner = ev.onImpact.bind(ev);
        ev.onImpact = (g, x, y, h): void => {
          hit ||= h;
          inner(g, x, y, h);
        };
      }
      let steps = 0;
      while (!hit && steps < 20_000 && stepRaidWorld(on) === 0) {
        stepRaidWorld(off);
        steps++;
        if (hit) break;
        on.allies.forEach((a, i) => {
          const b = off.allies[i]!;
          expect([a.target, a.state.x, a.state.y, a.hp, a.gunHits, ...a.gunnery.gunCooldownS]).toEqual([b.target, b.state.x, b.state.y, b.hp, b.gunHits, ...b.gunnery.gunCooldownS]);
        });
      }
      expect(hit, `${stage} 面`).toBe(true);
      expect(steps).toBeGreaterThan(400); // 開戦の 6 秒より後まで比べた
      const next = (w: RaidWorld): number[] => Object.entries(w.rng).filter(([k]) => k !== 'allyBattery').map(([, r]) => r.next());
      expect(next(on)).toEqual(next(off));
    }
  }, 60_000);
  it('段の砲の数だけ速い（2・3・4 基＝毎分 20・30・40 発）', () => {
    const counts = ['raid_bb_battery', 'raid_bb_battery_2', 'raid_bb_battery_3'].map((id) => {
      const { w, pin } = sea([id], [7000, 5500]);
      const ev = w.allies[0]!.battery!.events;
      let fired = 0;
      const inner = ev.onFire.bind(ev);
      ev.onFire = (g, x, y): void => {
        fired++;
        inner(g, x, y);
      };
      run(w, 66, (v) => {
        pin(v);
        v.ships[RAID_FLAGSHIP]!.hitsTaken = 0;
        v.ships[1]!.hullHp = v.ships[1]!.kit.hullHp;
      });
      return fired;
    });
    counts.forEach((n, k) => expect(Math.abs(n - [20, 30, 40][k]!), String(counts)).toBeLessThanOrEqual(1));
  });
});
