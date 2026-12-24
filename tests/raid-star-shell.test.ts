// 殴り込みの軽巡の追加装備「星弾」（v0.13.9。core/raid-star-shell）: 軽巡 1 隻が 25 秒おきに敵の艦 1 隻を 15 秒照らし、照らされた艦へ撃つ友軍艦の砲はみな散布が締まる（主砲も両用砲の別の組も・
// ブラックキャットの観測に重ねて）。旗艦を撃てる友軍艦（ユーザーの決め U-A19）がいれば旗艦を先に、いなければ自分が撃てる一番近い艦を。開戦 6 秒は撃たない（ユーザーの決め U-A26）。
import { describe, expect, it } from 'vitest';
import type { GunneryState } from '../src/core/gunnery';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CL, RAID_TIER_DD } from '../src/core/raid-refit';
import { RAID_FLAGSHIP, type RaidFx, type RaidWorld } from '../src/core/raid-types';
import { MUTE_FX, fitWorld, holdFire, put, quiet, run } from './raid-fittings-kit';

const STAR3 = ['raid_cl_star_3'];
const F = RAID_FLAGSHIP;

/** 位置を毎ステップ置き直す海（艦は止まったまま）。旗艦は (6000, 2000)・護衛 1 は (6000, 3500)・護衛 2 は (3000, 4500)、味方の艦は places の順 */
function sea(ids: readonly string[], tiers: readonly number[], places: readonly (readonly [number, number])[]): { w: RaidWorld; pin: (v: RaidWorld) => void; log: { at: number; ally: number; ship: number }[] } {
  const w = fitWorld(1, ids, tiers, 7);
  quiet(w, [1, 2]);
  holdFire(w);
  const pin = (v: RaidWorld): void => {
    put(v.ships[F]!, 6000, 2000, 90, 0);
    put(v.ships[1]!, 6000, 3500, 90, 0);
    put(v.ships[2]!, 3000, 4500, 90, 0);
    v.allies.forEach((a, i) => put(a, places[i]![0], places[i]![1], 0, 0));
    for (const b of v.boats) Object.assign(b.state, { x: 11_900, y: 9900 });
    for (const k of [1, 2]) v.ships[k]!.hullHp = v.ships[k]!.kit.hullHp; // 軽巡の砲で沈めない
  };
  const log: { at: number; ally: number; ship: number }[] = [];
  (w as { fx: RaidFx }).fx = { ...MUTE_FX, onStarShell: (ally, ship) => void log.push({ at: w.nowS, ally, ship }) };
  pin(w);
  return { w, pin, log };
}
const openS = (w: RaidWorld): number => w.setup.rules.enemy.openFireS;

describe('星弾: いつ・どの艦を', () => {
  it('開戦 6 秒は撃たず、その後は 25 秒おき・1 発は 15 秒。撃てる艦が無い間は待つ', () => {
    const { w, pin, log } = sea(['raid_cl_star'], [RAID_TIER_CL], [[6000, 6500]]);
    let lit = 0;
    run(w, 100, (v) => {
      pin(v);
      if (v.ships[1]!.starUntilS > v.nowS) lit++;
    });
    expect(log[0]!.at).toBeGreaterThanOrEqual(openS(w));
    expect(log[0]!.at).toBeLessThan(openS(w) + 0.05);
    expect(w.starShells).toBe(log.length);
    expect(log.length).toBe(4);
    for (let i = 1; i < log.length; i++) expect(log[i]!.at - log[i - 1]!.at).toBeCloseTo(25, 1);
    expect(lit * w.setup.stepS).toBeCloseTo(4 * 15, 0);
    // 6.5 km の外に艦しかいなければ撃たない
    const far = sea(['raid_cl_star'], [RAID_TIER_CL], [[11_000, 9800]]);
    run(far.w, 20, far.pin);
    expect(far.w.starShells).toBe(0);
  });
  it('戦艦がいれば旗艦を先に（届く内なら近い護衛より）。駆逐艦・軽巡・後ろに残る水上機母艦だけなら自分が撃てる一番近い護衛（旗艦は照らさない）', () => {
    const first = (tiers: number[], at: [number, number][]): number => {
      const s = sea(STAR3, tiers, at);
      run(s.w, 8, s.pin);
      return s.log[0]!.ship;
    };
    expect(first([RAID_TIER_CL, RAID_TIER_BB], [[6000, 6500], [7000, 7000]])).toBe(F);
    expect(first([RAID_TIER_CL, RAID_TIER_DD, RAID_TIER_AV], [[6000, 6500], [7000, 7000], [11_000, 9500]])).toBe(1);
    expect(first([RAID_TIER_CL], [[3500, 7000]])).toBe(2);
    expect(first([RAID_TIER_CL, RAID_TIER_BB], [[6500, 8600], [7000, 7000]])).toBe(1); // 旗艦は 6,619 m＝届かない
  });
  it('もう照らされた艦は飛ばす（軽巡 2 隻なら旗艦と護衛）・沈み始めた艦は照らさない・戦艦が沈めば護衛へ', () => {
    const two = sea(STAR3, [RAID_TIER_CL, RAID_TIER_CL, RAID_TIER_BB], [[6000, 6500], [5500, 6500], [7000, 7000]]);
    run(two.w, 8, two.pin);
    expect(two.log.map((e) => [e.ally, e.ship])).toEqual([[0, F], [1, 1]]);
    const one = sea(STAR3, [RAID_TIER_CL, RAID_TIER_BB], [[6000, 6500], [7000, 7000]]);
    one.w.allies[1]!.afloat = false;
    one.w.ships[1]!.sinking = true;
    run(one.w, 8, one.pin);
    expect(one.log.map((e) => e.ship)).toEqual([2]);
  });
  it('買っていない軽巡と、軽巡のいない夜は 1 発も撃たない・乱数を引かない', () => {
    const plain = sea([], [RAID_TIER_CL], [[6000, 6500]]);
    run(plain.w, 60, plain.pin);
    expect([plain.w.starShells, plain.w.ships.every((s) => s.starUntilS === -Infinity)]).toEqual([0, true]);
    const dd = sea(STAR3, [RAID_TIER_DD], [[6000, 6500]]);
    run(dd.w, 60, dd.pin);
    expect(dd.w.starShells).toBe(0);
    const next = (ids: string[]): number[] => {
      const s = sea(ids, [RAID_TIER_CL], [[6000, 9600]]); // 護衛まで 6,100 m＝照らせるが砲は届かない
      run(s.w, 30, s.pin);
      expect(s.w.starShells).toBe(ids.length);
      return Object.values(s.w.rng).map((r) => r.next());
    };
    expect(next(STAR3)).toEqual(next([]));
  });
});

/** 味方の艦 0 の組の最初の 1 発の、的（止まった護衛 1）からの着弾のずれ m（同じ乱数の 1 発目＝散布の倍率だけの差） */
function firstMiss(tier: number, group: (w: RaidWorld) => GunneryState, star: boolean, cats: boolean): { x: number; y: number } {
  const { w, pin } = sea([...STAR3, 'raid_bb_battery'], [tier, RAID_TIER_AV], [[6000, 6000], [11_800, 9800]]);
  w.ships[F]!.starUntilS = -Infinity;
  run(w, 20, (v) => {
    pin(v);
    v.ships[1]!.starUntilS = star ? Infinity : -Infinity;
    for (const a of v.allies) a.starGapS = 1e9; // この試験は光を手で置く
    v.cats!.onStation = cats ? 1 : 0;
    for (const c of v.cats!.cats) c.phase = 0;
    group(v);
    if (group(v).shells.some((s) => s.active)) (v as { end: number }).end = 9;
  });
  const s = group(w).shells.find((x) => x.active)!;
  return { x: s.impactX - 6000, y: s.impactY - 3500 };
}

describe('星弾: 照らされた艦へ撃つ砲', () => {
  it('散布 × 0.75（駆逐艦・軽巡の主砲も戦艦の両用砲の別の組も）。ブラックキャットの観測にも重なる', () => {
    const cases: [string, number, (w: RaidWorld) => GunneryState][] = [
      ['駆逐艦', RAID_TIER_DD, (w) => w.allies[0]!.gunnery],
      ['軽巡', RAID_TIER_CL, (w) => w.allies[0]!.gunnery],
      ['戦艦の両用砲の別の組', RAID_TIER_BB, (w) => w.allies[0]!.battery!.state],
    ];
    for (const [name, tier, group] of cases) {
      const base = firstMiss(tier, group, false, false);
      expect(Math.hypot(base.x, base.y), name).toBeGreaterThan(5);
      const spot = 0.75;
      for (const [star, cats, k] of [[true, false, 0.75], [false, true, spot], [true, true, 0.75 * spot]] as const) {
        const got = firstMiss(tier, group, star, cats);
        expect(got.x, `${name} ${star} ${cats}`).toBeCloseTo(base.x * k, 6);
        expect(got.y, `${name} ${star} ${cats}`).toBeCloseTo(base.y * k, 6);
      }
    }
  });
  it('照らされた艦は砲の距離の内なら見える（駆逐艦の見る距離 2,000 m の外・砲の距離 3,600 m の内の黙った護衛）', () => {
    const target = (star: boolean, y: number): number => {
      const { w, pin } = sea([], [RAID_TIER_DD], [[6000, y]]);
      run(w, 8, (v) => {
        pin(v);
        v.ships[1]!.gunnery.light.on = false;
        v.ships[1]!.starUntilS = star ? Infinity : -Infinity;
      });
      return w.allies[0]!.target;
    };
    expect([target(false, 6500), target(true, 6500), target(true, 7200)]).toEqual([-1, 1, -1]); // 3,000 m・3,000 m・3,700 m
  });
});
