// 殴り込みの重巡の追加装備「VT 信管」（v0.13.9。core/raid-ship-aa）: 重巡の両用砲が、届く距離の内の敵の水上機を実秒あたり 5 % の割合で撃ち落とす（1 機・1 隻ごと）＝照明弾と爆弾から艇を守る。
// 水上機のいない面では何もしない・開戦 6 秒は撃たない・乱数は seed+66 だけ（届く機がある時だけ引く）。
import { describe, expect, it } from 'vitest';
import { pushAaTarget, AA_SRC_SEAPLANE } from '../src/core/aa-fire';
import type { RaidAir, RaidAirFx } from '../src/core/raid-air';
import { RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL } from '../src/core/raid-refit';
import { stepRaidShipAa } from '../src/core/raid-ship-aa';
import { RAID_SEED_ALLY_AA, type RaidWorld } from '../src/core/raid-types';
import { stepRaidWorld } from '../src/core/raid-world';
import { SP_APPROACH, SP_DONE } from '../src/core/seaplane';
import { fitWorld, put, run, untouched } from './raid-fittings-kit';

const VT = ['raid_ca_vt', 'raid_ca_vt_2', 'raid_ca_vt_3'];

/** 10 面の世界の途中（開戦の後）に、機 1 つを重巡から dist m の所へ置く。重巡は (6000, 6000) */
function ready(ids: readonly string[], tiers: readonly number[], seed = 21): { w: RaidWorld; air: RaidAir } {
  const w = fitWorld(10, ids, tiers, seed);
  w.allies.forEach((a) => put(a, 6000, 6000, 0));
  w.nowS = w.setup.rules.enemy.openFireS;
  return { w, air: w.air! };
}
function plane(air: RaidAir, dist: number, sortie = 0): void {
  air.targets.n = 0;
  air.sorties[sortie]!.state.phase = SP_APPROACH;
  pushAaTarget(air.targets, 6000 + dist, 6000, AA_SRC_SEAPLANE, sortie);
}
/** n 回の 1 秒のステップで落とした機の数（落ちたらまた置く） */
function kills(w: RaidWorld, air: RaidAir, dist: number, n: number): number {
  const before = w.shipAaDowned;
  for (let i = 0; i < n; i++) {
    plane(air, dist);
    stepRaidShipAa(w, air, 1);
  }
  return w.shipAaDowned - before;
}

describe('VT 信管', () => {
  it('届く距離は 2,500・3,250・4,000 m: 内なら撃ち、外なら乱数も引かない', () => {
    VT.forEach((id, k) => {
      const r = [2500, 3250, 4000][k]!;
      const far = ready([id], [RAID_TIER_CA]);
      expect(kills(far.w, far.air, r + 1, 500)).toBe(0);
      expect(untouched(far.w.rng.allyAa, 21, RAID_SEED_ALLY_AA)).toBe(true);
      const near = ready([id], [RAID_TIER_CA]);
      expect(kills(near.w, near.air, r - 1, 500)).toBeGreaterThan(0);
    });
  });
  it('落とす割合は 1 隻の 1 秒あたり 1 − e^−0.05（2,000 秒で約 98 機 ± 4σ）・2 隻なら約 2 倍。数えと口は撃墜と同じ数', () => {
    const p = 1 - Math.exp(-0.05);
    const one = ready([VT[0]!], [RAID_TIER_CA]);
    let calls = 0;
    one.air.fx = { onAirDown: () => void calls++ } as unknown as RaidAirFx;
    const n1 = kills(one.w, one.air, 1000, 2000);
    expect(Math.abs(n1 - 2000 * p)).toBeLessThan(4 * Math.sqrt(2000 * p * (1 - p)));
    expect([one.air.downed, calls, one.air.sorties[0]!.state.phase === SP_DONE || one.air.targets.live[0]]).toEqual([n1, n1, true]);
    const two = ready([VT[0]!], [RAID_TIER_CA, RAID_TIER_CA]);
    const p2 = 1 - (1 - p) * (1 - p);
    expect(Math.abs(kills(two.w, two.air, 1000, 2000) - 2000 * p2)).toBeLessThan(4 * Math.sqrt(2000 * p2 * (1 - p2)));
  });
  it('開戦 6 秒の内・沈んだ重巡・軽巡と戦艦・買っていない重巡は撃たない（引かない）', () => {
    const early = ready([VT[2]!], [RAID_TIER_CA]);
    early.w.nowS = early.w.setup.rules.enemy.openFireS - 0.01;
    const sunk = ready([VT[2]!], [RAID_TIER_CA]);
    sunk.w.allies[0]!.afloat = false;
    const others = ready([VT[2]!], [RAID_TIER_CL, RAID_TIER_BB]);
    const plain = ready([], [RAID_TIER_CA]);
    for (const { w, air } of [early, sunk, others, plain]) {
      expect(kills(w, air, 500, 500)).toBe(0);
      expect(untouched(w.rng.allyAa, 21, RAID_SEED_ALLY_AA)).toBe(true);
    }
  });
  it('水上機のいない面（1〜9 面）では何もしない（夜の終わりまで +66 を引かない・夜は買っていない夜と同じ終わり）', () => {
    const [on, off] = [[VT[2]!], []].map((ids) => {
      const w = fitWorld(9, ids, [RAID_TIER_CA], 5, 2);
      while (stepRaidWorld(w) === 0);
      return w;
    });
    expect([on!.air, on!.shipAaDowned, on!.steps, on!.end]).toEqual([null, 0, off!.steps, off!.end]);
    expect(untouched(on!.rng.allyAa, 5, RAID_SEED_ALLY_AA)).toBe(true);
  }, 60_000);
  it('10 面の夜: 最初の撃墜まで買っていない夜と 1 ビットも同じ（ほかの系列は動かない）・人が乗っていない夜の撃墜はみな重巡の分・落ちた機はもう艇を襲わない', () => {
    let downs = 0;
    for (const seed of [1, 2, 3, 4]) {
      const on = fitWorld(10, [VT[2]!], [RAID_TIER_CA, RAID_TIER_CA], seed, 4);
      const off = fitWorld(10, [], [RAID_TIER_CA, RAID_TIER_CA], seed, 4);
      while (on.shipAaDowned === 0 && stepRaidWorld(on) === 0) {
        stepRaidWorld(off);
        if (on.shipAaDowned > 0) break;
        expect(on.boats.map((b) => [b.state.x, b.state.y])).toEqual(off.boats.map((b) => [b.state.x, b.state.y]));
      }
      for (const key of ['enemyGun', 'shipGun', 'allyGun', 'torpedo', 'enemyTorpedo', 'lookout'] as const) expect(on.rng[key].next(), key).toBe(off.rng[key].next());
      run(on, 400);
      expect(on.air!.downed).toBe(on.shipAaDowned);
      downs += on.shipAaDowned;
      expect(on.air!.sorties.filter((o) => o.launched && o.state.phase !== SP_DONE).length + on.shipAaDowned).toBeLessThanOrEqual(on.air!.launched);
    }
    expect(downs).toBeGreaterThan(3);
  }, 60_000);
});
