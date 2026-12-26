// 殴り込みモード（v0.13.13）の全体方針「自動」が波状攻撃を選ぶ条件（core/raid-plan の raidAutoPick・data の doctrines.auto の waves_*）: 6 隊から・速い艦隊・護衛が多すぎない（砲の友軍艦がいれば少し厳しい）・夜明けまで waves_min_left_s 以上。
// 編成の画面と夜の世界が同じ選び・選んだ夜は波状攻撃の夜と同じ・途中で包囲連携へ替えない・夜の途中で自動へ替えた時・5 隊までの自動は前と同じ・壊した data の検査。
import { describe, expect, it } from 'vitest';
import { validateRaid } from '../src/config/raid-data';
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH as DS, RAID_DOCTRINE_ENVELOP as EN, RAID_DOCTRINE_WAVES as WV, RAID_ROLE_WAVE } from '../src/core/raid-data';
import { raidActiveDoctrine, raidSetDoctrine } from '../src/core/raid-doctrine';
import { raidAutoPick, raidCruiserTier } from '../src/core/raid-plan';
import { runRaidNight } from '../src/core/raid-sim';
import { RAID_PH_APPROACH } from '../src/core/raid-types';
import { createRaidWorld } from '../src/core/raid-world';
import { ktToMps } from '../src/core/units';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_RULES, raidAutoNoWaves, raidDataWith, raidRun, raidSetup, raidWorld } from './raid-kit';

type Rec = Record<string, unknown>;
const au = RAID_RULES.doctrines.auto;
/** n 面で squads 隊の自動の最初の選び（編成の画面と同じ呼び方） */
const pickAt = (n: number, squads: number, cruisers = 0, battleships = 0): number => {
  const sg = raidSetup(n).stage;
  return raidAutoPick(sg.durationS, squads, sg.kits.length - 1, sg.fleetSpeedMps, cruisers, battleships, au);
};

describe('自動が波状攻撃を選ぶ面と隊の数', () => {
  it('速い艦隊（14 kt から）で護衛 8 隻までの面は 6 隊から・遅い面と夜明けの近い 4 面と護衛 10 隻の 10 面から先は選ばない・5 隊までは前の選び', () => {
    const want: Record<number, readonly number[]> = {
      1: [DS, DS, DS, DS], 2: [EN, EN, EN, EN], 3: [DS, WV, WV, WV], 4: [DS, DS, DS, DS], 5: [EN, WV, WV, WV],
      6: [EN, WV, WV, WV], 7: [EN, EN, EN, EN], 8: [EN, WV, WV, WV], 9: [EN, WV, WV, WV], 10: [EN, EN, EN, EN], 11: [EN, EN, EN, EN], 18: [EN, EN, EN, EN], 30: [EN, EN, EN, EN],
    };
    for (const n of Object.keys(want).map(Number)) expect([5, 6, 7, 8].map((q) => pickAt(n, q)), `${n} 面`).toEqual(want[n]);
    for (let n = 1; n <= 10; n++) for (let q = 1; q < au.wavesMinSquads; q++) expect(pickAt(n, q)).not.toBe(WV);
  });
  it('友軍の軽巡・重巡が 2 隻以上いて戦艦がいなければ、護衛 8 隻の 6・9 面は包囲連携（最初の 1 隻の改装や、戦艦のいる艦隊では波状攻撃のまま）', () => {
    expect([0, 1, 2, 3, 4].map(raidCruiserTier)).toEqual([false, true, true, false, false]);
    for (const n of [3, 5, 8]) expect(pickAt(n, 8, 4), `${n} 面`).toBe(WV);
    for (const n of [6, 9]) expect([pickAt(n, 8, 1), pickAt(n, 8, 2), pickAt(n, 8, 3, 1), pickAt(n, 8, 0, 4)], `${n} 面`).toEqual([WV, EN, WV, WV]);
    const night = (a: number, b: number): number => createRaidWorld(raidSetup(9), raidForceOf(8, 2, 'auto', [1, 2], [a, b]), 1).autoPick;
    expect([night(0, 0), night(0, 1), night(1, 2), night(2, 3), night(3, 4)]).toEqual([WV, WV, EN, WV, WV]);
  });
  it('条件の境: 隊の数・艦隊の速さ・護衛の数・残りの秒', () => {
    const v = ktToMps(au.wavesMinFleetKt);
    expect(raidAutoPick(au.wavesMinLeftS, au.wavesMinSquads, 8, v, 0, 0, au)).toBe(WV);
    expect(raidAutoPick(au.wavesMinLeftS - 0.1, au.wavesMinSquads, 8, v, 0, 0, au)).toBe(EN);
    expect(raidAutoPick(au.wavesMinLeftS, au.wavesMinSquads - 1, 8, v, 0, 0, au)).toBe(EN);
    expect(raidAutoPick(420, 8, 8, v - 0.01, 0, 0, au)).toBe(EN);
    expect(raidAutoPick(420, 8, au.wavesMaxEscorts, v, 0, 0, au)).toBe(WV);
    expect(raidAutoPick(420, 8, au.wavesMaxEscorts + 1, v, 0, 0, au)).toBe(EN);
    expect(raidAutoPick(au.assaultBelowS - 1, 8, 8, v, 0, 0, au)).toBe(RAID_DOCTRINE_ASSAULT);
  });
});

describe('自動が波状攻撃を選んだ夜', () => {
  it('方針を波状攻撃にした夜と同じ記録になる（3 面の 8 隊・5 面の 6 隊）', () => {
    for (const [n, q] of [[3, 8], [5, 6]] as const) {
      const a = runRaidNight(raidSetup(n), raidForceOf(q, 2, 'auto'), 11);
      const b = runRaidNight(raidSetup(n), raidForceOf(q, 2, 'waves'), 11);
      expect(a.autoPick).toBe(WV);
      expect(a).toEqual(b);
    }
  }, 60_000);

  it('待つ波が見つかり続けても、包囲連携へは替えない', () => {
    const w = raidWorld(8, 0, 'auto', 3, raidSetup(5));
    raidRun(w, 200, () => {
      for (const q of w.squads) if (q.phase === RAID_PH_APPROACH) q.detected = true;
      expect(w.autoPick).toBe(WV);
    });
    expect(w.squads.every((q) => q.role === RAID_ROLE_WAVE)).toBe(true);
  });

  it('夜の途中で自動へ替えた時は、残りの秒とまだ攻める隊の数で選ぶ（始まりの直後は波状攻撃・残りが足りなければ選ばない・隊が減っていれば選ばない）', () => {
    const d = raidSetup(5).stage.durationS;
    const early = raidWorld(8, 0, 'envelop', 2, raidSetup(5));
    raidRun(early, 5);
    raidSetDoctrine(early, RAID_DOCTRINE_AUTO);
    expect(raidActiveDoctrine(early)).toBe(WV);
    raidRun(early, 0.1);
    expect(early.squads.every((q) => q.role === RAID_ROLE_WAVE && q.wave >= 0)).toBe(true);
    raidRun(early, d);
    expect(early.end).not.toBe(0);
    const late = raidWorld(8, 0, 'envelop', 2, raidSetup(5));
    raidRun(late, 5);
    late.nowS = d - au.wavesMinLeftS + 1;
    raidSetDoctrine(late, RAID_DOCTRINE_AUTO);
    expect(raidActiveDoctrine(late)).toBe(EN);
    const few = raidWorld(8, 0, 'envelop', 2, raidSetup(5));
    raidRun(few, 5);
    for (let i = 0; i < 3; i++) few.squads[i]!.leader = -1;
    raidSetDoctrine(few, RAID_DOCTRINE_AUTO);
    expect(raidActiveDoctrine(few)).toBe(EN);
  });

  it('5 隊までの自動の夜は、波状攻撃を選ばない data の夜と同じ', () => {
    const off = raidDataWith(raidAutoNoWaves);
    for (const [n, q] of [[3, 5], [5, 4]] as const) {
      const a = runRaidNight(raidSetup(n), raidForceOf(q, 2, 'auto'), 5);
      expect(a.autoPick).not.toBe(WV);
      expect(a).toEqual(runRaidNight(buildRaidSetup(off, n), raidForceOf(q, 2, 'auto'), 5));
    }
  }, 60_000);
});

describe('壊した data は V-G4 で止まる', () => {
  const auto = (raid: Rec): Rec => (raid['doctrines'] as Rec)['auto'] as Rec;
  it.each([
    ['帯の編成（4 隊）で選ぶ', (r: Rec): void => void (auto(r)['waves_min_squads'] = 4), /V-G4.*waves_min_squads/],
    ['最後の手作りの面（11 面からの基）で選ぶ', (r: Rec): void => void (auto(r)['waves_max_escorts'] = 10), /V-G4.*waves_max_escorts/],
    ['巡洋艦がいる時の護衛の方が多い', (r: Rec): void => void (auto(r)['waves_cruiser_max_escorts'] = 9), /V-G4.*waves_cruiser_max_escorts/],
    ['残りの秒が強襲より短い', (r: Rec): void => void (auto(r)['waves_min_left_s'] = 60), /V-G4.*waves_min_left_s/],
    ['残りの秒が夜より長い', (r: Rec): void => void (auto(r)['waves_min_left_s'] = 420), /V-G4.*waves_min_left_s/],
  ] as const)('%s', (_name, f, re) => {
    expect(() => validateRaid(raidDataWith(f))).toThrow(re);
  });
});
