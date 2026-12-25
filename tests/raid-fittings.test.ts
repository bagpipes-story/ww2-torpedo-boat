// 殴り込みの友軍艦の追加装備（v0.13.9。core/raid-fittings・systems/raid-ally-setup。ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）の
// 1 夜の設定: 壊れた形は鍵を名指して止まる・その艦級の段だけに効く（ほかの 4 つの段は買っていない値）・買っていなければ前と同じ物（配列も砲も作り直さない）・買った段の砲の写し。
// 値と検査の表は tests/raid-fittings-store・raid-data、世界の動きは raid-sonar ほか 7 つ、夜の同一は raid-fittings-world。
import { describe, expect, it } from 'vitest';
import type { GunneryParams } from '../src/core/gunnery';
import { raidPowerKept, raidTierFittings, type RaidFittings, type RaidTierFittings } from '../src/core/raid-fittings';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { fitSetup } from './raid-fittings-kit';
import { RAID_RULES } from './raid-kit';
import { FIT_IDS } from './raid-class-kit';

const NEUTRAL: RaidTierFittings = { sonarHearM: 0, warheadFactor: 1, hitLength: 1, shellLength: 1, starFactor: 1, pumpHullPerS: 0, aaRangeM: 0, batteryMounts: 0, powerKeep: 0 };
/** 全部を買った値（段の写しの見分け用） */
const ALL: RaidFittings = {
  ...RAID_RULES.allies.fittings, sonarHearM: 1600, warheadFactor: 2, flashlessHitLength: 0.7, star: { ...RAID_RULES.allies.fittings.star, dispersionFactor: 0.75 },
  pumpHullPerS: 24 / 6000, aaRangeM: 4000, batteryMounts: 4, powerKeep: 0.5, flagCallS: 50,
};
const OWN: Record<RaidTierId, Partial<RaidTierFittings>> = {
  dd: { sonarHearM: 1600, warheadFactor: 2 },
  cl: { hitLength: 0.7, shellLength: 1 - 0.3 * 1.4, starFactor: 0.75 },
  ca: { pumpHullPerS: 0.004, aaRangeM: 4000 },
  bb: { batteryMounts: 4, powerKeep: 0.5 },
  av: {}, // 水上機母艦の 3 品はブラックキャットの値と艦隊の時計＝段の値には無い
};
const scatter = (p: GunneryParams): number[] => p.guns.map((g) => g.dispersionM);
const close = (a: readonly number[], b: readonly number[]): void => {
  expect(a.length).toBe(b.length);
  a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, 9));
};

describe('段ごとの装備の値（raidTierFittings）', () => {
  it('買っていない値はどの段も何もしない（0 か 1）', () => {
    for (const t of RAID_TIER_IDS) expect(raidTierFittings(RAID_RULES.allies.fittings, t), t).toEqual(NEUTRAL);
  });
  it('全部を買っても、その艦級の品だけが段に入り、ほかの艦級の品は買っていない値のまま', () => {
    for (const t of RAID_TIER_IDS) {
      const got = raidTierFittings(ALL, t);
      const want = { ...NEUTRAL, ...OWN[t] };
      expect({ ...got, shellLength: 0 }, t).toEqual({ ...want, shellLength: 0 });
      expect(got.shellLength, t).toBeCloseTo(want.shellLength, 12);
    }
  });
  it('応急電源の式: 失った分のうち keep を取り戻す（傷みなしの 1 は 1 のまま・keep 1 未満なら 1 には届かない）', () => {
    expect([raidPowerKept(1, 0.6), raidPowerKept(0.4, 0), raidPowerKept(0.65, 0)]).toEqual([1, 0.4, 0.65]);
    expect(raidPowerKept(0.4, 0.6)).toBeCloseTo(0.76, 12);
    expect(raidPowerKept(0.4, 0.999)).toBeLessThan(1);
  });
});

describe('1 夜の設定（systems/raid-ally-setup）', () => {
  it('買っていなければ元の物をそのまま使う: 傷みの表は damage.allies・星弾の砲は記録の砲と観測の写し・両用砲の別の組は無い', () => {
    for (const stage of [1, 14]) {
      const s = fitSetup(stage);
      expect(s.allyTiers.map((t) => t.fit)).toEqual(RAID_TIER_IDS.map(() => NEUTRAL));
      for (const t of s.allyTiers) {
        expect(t.damageSpeed).toBe(s.rules.damage.allies.speed);
        expect(t.damageGunRate).toBe(s.rules.damage.allies.gunRate);
        expect([t.battery, t.batteryLit]).toEqual([null, []]);
      }
      s.allyKits.forEach((k, i) => expect(s.allyStarred[i]).toBe(k.gunnery));
      expect(s.allyStarredSpotted).toBe(s.allySpotted);
      expect(s.allyKits[0]).toBe(s.ally);
    }
  });
  it('星弾を買うと、どの段の砲にも照らされた艦へ撃つ写しができる（記録の砲と観測の写しに同じ倍率・数と射程と被害は同じ）', () => {
    const s = fitSetup(1, ['raid_cl_star_3']);
    s.allyKits.forEach((k, i) => {
      close(scatter(s.allyStarred[i]!), scatter(k.gunnery).map((v) => v * 0.75));
      close(scatter(s.allyStarredSpotted[i]!), scatter(k.gunnery).map((v) => v * 0.75 * s.blackCat.spotDispersionFactor));
      expect(s.allyStarred[i]!.guns.map((g) => ({ ...g, dispersionM: 0 }))).toEqual(k.gunnery.guns.map((g) => ({ ...g, dispersionM: 0 })));
    });
    // 駆逐艦の段の ally（記録の砲）は書き換えない
    expect(scatter(s.ally.gunnery)).toEqual(scatter(fitSetup(1).ally.gunnery));
  });
  it('両用砲指揮装置は戦艦の段だけ: 記録の 5 インチ砲 1 種の写し（数と届く距離だけ替え、散布は距離の比）と、観測・星弾・どちらもの写し', () => {
    const s = fitSetup(1, ['raid_bb_battery_2', 'raid_cl_star_3']);
    expect(s.allyTiers.map((t) => t.battery !== null)).toEqual([false, false, false, true, false]);
    const bb = s.allyTiers[3]!;
    const rec = s.allyKits[3]!.gunnery.guns.find((g) => g.id === 'sec_127mm')!;
    expect(bb.battery!.guns).toEqual([{ ...rec, count: 3, effectiveM: 5000, dispersionM: 200 }]); // 160 m × 5,000/4,000
    expect(s.allyKits[3]!.gunnery.guns.map((g) => [g.id, g.count])).toEqual([['main_406mm', 9], ['sec_127mm', 5]]); // 今の砲の組はそのまま
    expect(bb.batteryLit[0]).toBe(bb.battery);
    close(bb.batteryLit.map((p) => p.guns[0]!.dispersionM), [200, 200 * 0.75, 200 * 0.75, 200 * 0.75 * 0.75]);
  });
  it('44 品をみな買った設定でも、敵の側（面・敵の艦・水上機）と艇は買っていない夜と同じ', () => {
    const a = fitSetup(14);
    const b = fitSetup(14, FIT_IDS);
    expect(b.stage).toEqual(a.stage);
    expect(b.air).toEqual(a.air);
    expect([b.boat, b.torpedo, b.reliability, b.enemyTorpedo, b.damage, b.smoke]).toEqual([a.boat, a.torpedo, a.reliability, a.enemyTorpedo, a.damage, a.smoke]);
  });
});
