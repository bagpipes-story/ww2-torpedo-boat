// 殴り込みの駆逐艦の追加装備「大型弾頭」（v0.13.9。core/raid-torpedoes）: 駆逐艦の魚雷の命中 1 本を 1.5・1.75・2 本ぶんに沈む本数へ数える（端数は艦ごとに持ち越す）。
// 余計に数えた分は命中の数（torpedoHits）と弾薬庫の 3・4 本目（U-Q1）に数えず、旗艦の分だけストアの点に入り（U-A24 の「強化を買って点が下がることが無くなる」に合わせた設計の既定）、艇の魚雷と不発は 1 本のまま。
import { describe, expect, it } from 'vitest';
import { raidNightCountsOf } from '../src/core/raid-allies';
import { RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { fitWorld, holdFire, put, quiet, run, strike } from './raid-fittings-kit';

const LV = ['raid_dd_warhead', 'raid_dd_warhead_2', 'raid_dd_warhead_3'];

/** 駆逐艦 1 隻（遠くに置き、撃たせない）と、keep の護衛のいる 1 面。沈む本数 13 の扶桑型の旗艦は弾薬庫の規則を持つ */
function sea(ids: readonly string[], keep: readonly number[] = []): RaidWorld {
  const w = fitWorld(1, ids, [0], 5);
  quiet(w, keep);
  holdFire(w);
  const f = w.ships[RAID_FLAGSHIP]!;
  put(f, 6000, 3000, 90, 0);
  for (const k of keep) put(w.ships[k]!, 3000, 3000 + 800 * k, 90, 0);
  const a = w.allies[0]!;
  put(a, 11_000, 9000, 0, 0);
  a.torpedoesLeft = 0;
  for (const b of w.boats) {
    b.torpedoesLeft = 0;
    Object.assign(b.state, { x: 300, y: 9800 });
  }
  a.torpedoesLeft = 1; // 撃てる魚雷が残る夜（決着しない）。11 km 先なので撃たない
  return w;
}
const ddUnit = (w: RaidWorld): number => w.allies[0]!.unit;

describe('大型弾頭', () => {
  it('旗艦: 1.5 は 2 本で 3 本ぶん・1.75 は 4 本で 7 本ぶん・2 は 1 本で 2 本ぶん。知らせの hits はその 1 本で数えた分・power は倍率', () => {
    const want: [string, number[], number][] = [
      [LV[0]!, [1, 2, 1, 2], 1.5],
      [LV[1]!, [1, 2, 2, 2], 1.75],
      [LV[2]!, [2, 2, 2], 2],
    ];
    for (const [id, hits, power] of want) {
      const w = sea([id]);
      const f = w.ships[RAID_FLAGSHIP]!;
      const got = hits.map(() => strike(w, f, ddUnit(w)));
      expect(got, id).toEqual(hits.map((h) => ({ hits: h, power })));
      const sum = hits.reduce((a, b) => a + b, 0);
      expect([f.hitsTaken, w.flagWarheadExtra, f.sinking], id).toEqual([sum, sum - hits.length, false]);
      // 命中の数は本当に当たった本数・点の「魚雷 1 本ぶん」には余計に数えた分が入る
      expect([w.torpedoHits, w.flagshipHits, raidNightCountsOf(w).hits, raidNightCountsOf(w).gunHits], id).toEqual([hits.length, hits.length, hits.length, sum - hits.length]);
    }
  });
  it('最後の 1 本が余っても、数えるのは沈む本数まで（板と知らせの「13/13」が超えない）', () => {
    const w = sea([LV[2]!]);
    const f = w.ships[RAID_FLAGSHIP]!;
    f.hitsTaken = f.kit.hitsToSink - 1;
    expect(strike(w, f, ddUnit(w))).toEqual({ hits: 1, power: 2 });
    expect([f.hitsTaken, f.sinking, w.flagWarheadExtra]).toEqual([f.kit.hitsToSink, true, 0]);
  });
  it('護衛の駆逐艦（2 本で沈む）は 2 倍なら 1 本で沈み、1.75 倍なら 1 本では沈まない。端数は艦ごと', () => {
    const one = sea([LV[2]!], [1]);
    expect(strike(one, one.ships[1]!, ddUnit(one))).toEqual({ hits: 2, power: 2 });
    expect([one.ships[1]!.sinking, one.escortsSunk, one.flagWarheadExtra]).toEqual([true, 1, 0]);
    const w = sea([LV[1]!], [1, 2]);
    strike(w, w.ships[1]!, ddUnit(w));
    strike(w, w.ships[2]!, ddUnit(w));
    expect([w.ships[1]!, w.ships[2]!].map((s) => [s.hitsTaken, s.warheadAcc, s.sinking])).toEqual([[1, 0.75, false], [1, 0.75, false]]);
  });
  it('艇の魚雷は 1 本のまま・不発は何も数えない・買っていない駆逐艦も 1 本', () => {
    const w = sea([LV[2]!]);
    const f = w.ships[RAID_FLAGSHIP]!;
    expect(strike(w, f, w.boats[0]!.unit)).toEqual({ hits: 1, power: 1 });
    expect(strike(w, f, ddUnit(w), true)).toEqual({ hits: 1, power: 1 });
    expect([f.hitsTaken, f.warheadAcc, w.torpedoHits, w.flagWarheadExtra]).toEqual([1, 0, 1, 0]);
    const plain = sea([]);
    expect(strike(plain, plain.ships[RAID_FLAGSHIP]!, ddUnit(plain))).toEqual({ hits: 1, power: 1 });
  });
  it('弾薬庫の誘爆は本当の 3 本目・4 本目の命中だけで 1 回ずつ引く（2 倍で数えた 4 本ぶん・6 本ぶんでは引かない）', () => {
    const w = sea([LV[2]!]);
    const f = w.ships[RAID_FLAGSHIP]!;
    expect(f.kit.magazine!.onHits).toEqual([3, 4]);
    const draws = [1, 2, 3, 4, 5].map(() => {
      strike(w, f, ddUnit(w));
      return w.magazine.draws[0]!;
    });
    expect([draws, f.hitsTaken]).toEqual([[0, 0, 1, 2, 2], 10]);
  });
  it('数えた分は傷みの段にも入る（絵と速さと砲）: 13 本で沈む旗艦に 2 倍を 4 本＝8 本ぶんで中破', () => {
    const speed = (id: string[]): number => {
      const w = sea(id);
      const f = w.ships[RAID_FLAGSHIP]!;
      for (let k = 0; k < 4; k++) strike(w, f, ddUnit(w));
      run(w, 25);
      return f.state.speedMps / w.setup.stage.fleetSpeedMps;
    };
    expect(speed([])).toBeCloseTo(1, 6);
    expect(speed([LV[2]!])).toBeCloseTo(0.8, 6);
  });
});
