// 殴り込みモード（v0.10.0 S0）の方針（core/raid-policy・raid-squads）を小さな決まった夜で見る: 強襲は全速で寄って中距離で撃つ・奇襲は静音で正横へ回り近くで撃つ・
// 陽動は輪の上で閃光を出し続けて目を引き、ほかが終われば強襲に変わる・自動は状況で役を選ぶ。離脱は煙幕を張って海域を出る。
import { describe, expect, it } from 'vitest';
import { RAID_POLICY_ASSAULT, RAID_POLICY_DECOY, RAID_POLICY_STEALTH } from '../src/core/raid-data';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_LOST, RAID_PH_ORBIT, RAID_PH_RUN_IN, RAID_PH_WITHDRAW } from '../src/core/raid-types';
import { RAID_SETUP, dist, raidRun, raidWorld } from './raid-kit';

const rules = RAID_SETUP.rules;
const po = rules.policies;
const SEEDS = [1, 2, 3, 4, 5, 6];

describe('強襲', () => {
  it('全速で寄り、fire_range_m で 12 本を撃ち、煙幕を張って離れる', () => {
    for (const seed of SEEDS) {
      const w = raidWorld(1, 0, ['assault'], seed);
      const sq = w.squads[0]!;
      let fullBeforeFire = false;
      let smoked = false;
      raidRun(w, rules.sea.durationS, () => {
        if (sq.phase === RAID_PH_APPROACH && sq.boats[0]!.band === 'full') fullBeforeFire = true;
        if (sq.phase === RAID_PH_WITHDRAW && sq.smokeLive) smoked = true;
      });
      expect(fullBeforeFire, `seed ${seed}`).toBe(true);
      expect(sq.role).toBe(RAID_POLICY_ASSAULT);
      if (sq.fired > 0) {
        // 1 ステップに進む分（全速の艇と艦の向かい合い）だけ内側
        expect(sq.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(po.assault.fireRangeM);
        expect(sq.firstFireRangeM, `seed ${seed}`).toBeGreaterThan(po.assault.fireRangeM - 20);
        expect(sq.detectedBeforeFire, `seed ${seed}`).toBe(true);
        expect(smoked, `seed ${seed}`).toBe(true);
      }
    }
  });
});

describe('奇襲', () => {
  it('quiet_m の内は破れるまで静音の帯を超えず、正横の側から寄り、撃つのは fire_range_m か破れた時の距離の内', () => {
    for (const seed of SEEDS) {
      const w = raidWorld(1, 0, ['stealth'], seed);
      const sq = w.squads[0]!;
      const f = w.ships[RAID_FLAGSHIP]!.state;
      let loud = 0;
      let ranIn = false;
      raidRun(w, rules.sea.durationS, () => {
        if (sq.blown || sq.phase > RAID_PH_RUN_IN) return;
        if (sq.phase === RAID_PH_RUN_IN) ranIn = true;
        for (const b of sq.boats) {
          // quiet_m の境で減速する間（1 秒ほど）は数えない
          if (b.afloat && dist(b.state.x, b.state.y, f.x, f.y) < po.stealth.quietM - 300 && (b.band === 'cruise' || b.band === 'full')) loud++;
        }
      });
      expect(loud, `seed ${seed}`).toBe(0);
      expect(ranIn || sq.blown, `seed ${seed}`).toBe(true);
      expect(sq.fired, `seed ${seed}`).toBeGreaterThan(0);
      expect(sq.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(po.stealth.blownFireRangeM);
      if (!sq.blown) expect(sq.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(po.stealth.fireRangeM);
    }
  });

  it('奇襲の隊は wave_size 隊ずつそろって寄る（先の隊は後の隊が着くまで円の上で待つ）', () => {
    const w = raidWorld(2, 0, ['stealth'], 2);
    let firstRunIn = -1;
    let otherReadyThen = false;
    raidRun(w, rules.sea.durationS, () => {
      if (firstRunIn >= 0) return;
      const i = w.squads.findIndex((s) => s.phase === RAID_PH_RUN_IN);
      if (i < 0) return;
      firstRunIn = i;
      const o = w.squads[1 - i]!;
      otherReadyThen = o.phase === RAID_PH_RUN_IN || o.ready || o.blown || o.phase > RAID_PH_ATTACK;
    });
    expect(firstRunIn).toBeGreaterThanOrEqual(0);
    expect(otherReadyThen).toBe(true);
  });
});

describe('陽動', () => {
  it('輪（orbit_m ± orbit_band_m）を回り、閃光を出し続け、旗艦の目を引き、ほかの隊が終われば強襲に変わる', () => {
    let drewEyes = 0;
    let turnedAssault = 0;
    for (const seed of SEEDS) {
      const w = raidWorld(2, 0, ['decoy', 'stealth'], seed);
      const decoy = w.squads[0]!;
      const f = w.ships[RAID_FLAGSHIP]!;
      let orbitSteps = 0;
      let off = 0;
      let dark = 0;
      let eyed = 0;
      let settled = false;
      raidRun(w, rules.sea.durationS, () => {
        if (decoy.phase !== RAID_PH_ORBIT || decoy.leader < 0) return;
        const lead = decoy.boats[decoy.leader]!;
        const d = dist(lead.state.x, lead.state.y, f.state.x, f.state.y);
        if (Math.abs(d - po.decoy.orbitM) <= po.decoy.orbitBandM) settled = true;
        if (!settled) return;
        orbitSteps++;
        // 輪の幅の 2 倍の内（振りと旗艦の動きの分）
        if (Math.abs(d - po.decoy.orbitM) > po.decoy.orbitBandM * 2) off++;
        if (!(lead.flashLeftS > 0)) dark++;
        if (f.target >= 0 && f.target < w.boats.length && w.boats[f.target]!.squad === 0) eyed++;
      });
      expect(orbitSteps, `seed ${seed}`).toBeGreaterThan(600);
      expect(off / orbitSteps, `seed ${seed}`).toBeLessThan(0.1);
      expect(dark / orbitSteps, `seed ${seed}`).toBeLessThan(0.02);
      if (eyed / orbitSteps > 0.5) drewEyes++;
      if (decoy.role === RAID_POLICY_ASSAULT && decoy.decoyDone) turnedAssault++;
    }
    expect(drewEyes).toBeGreaterThanOrEqual(SEEDS.length - 1);
    expect(turnedAssault).toBeGreaterThanOrEqual(1);
  });

  it('引く相手のいない陽動（1 隊だけ）はすぐ強襲に変わる', () => {
    const w = raidWorld(1, 0, ['decoy'], 1);
    raidRun(w, 2);
    expect(w.squads[0]!.role).toBe(RAID_POLICY_ASSAULT);
    expect(w.squads[0]!.decoyDone).toBe(true);
  });
});

describe('自動', () => {
  it('1 隊なら見つかる前は奇襲・2 隊以上なら番号の小さい隊が陽動でほかは奇襲', () => {
    const one = raidWorld(1, 0, ['auto'], 1);
    raidRun(one, 2);
    expect(one.squads[0]!.role).toBe(RAID_POLICY_STEALTH);
    const three = raidWorld(3, 0, ['auto'], 1);
    raidRun(three, 2);
    expect(three.squads.map((s) => s.role)).toEqual([RAID_POLICY_DECOY, RAID_POLICY_STEALTH, RAID_POLICY_STEALTH]);
  });

  it('選んだ陽動の隊があれば、自動の隊は陽動にならない', () => {
    const w = raidWorld(3, 0, ['auto', 'decoy', 'auto'], 1);
    raidRun(w, 20);
    expect(w.squads.map((s) => s.role)).toEqual([RAID_POLICY_STEALTH, RAID_POLICY_DECOY, RAID_POLICY_STEALTH]);
  });
});

describe('隊の動き', () => {
  it('僚艇は隊長艇の後ろの縦列で続き、隊長艇が沈めば次の艇が隊長艇になる', () => {
    const w = raidWorld(1, 0, ['assault'], 1);
    const sq = w.squads[0]!;
    raidRun(w, 20);
    const [a, b, c] = sq.boats;
    const gap = rules.player.columnGapM;
    expect(dist(a!.state.x, a!.state.y, b!.state.x, b!.state.y)).toBeGreaterThan(gap * 0.5);
    expect(dist(a!.state.x, a!.state.y, b!.state.x, b!.state.y)).toBeLessThan(gap * 2);
    expect(dist(a!.state.x, a!.state.y, c!.state.x, c!.state.y)).toBeLessThan(gap * 4);
    a!.afloat = false;
    raidRun(w, 1);
    expect(sq.leader).toBe(1);
    expect(sq.phase).not.toBe(RAID_PH_LOST);
  });

  it('撃つ段は attack_window_s の内に終わり、撃った魚雷は隊の本数を超えない', () => {
    const w = raidWorld(1, 0, ['assault'], 2);
    const sq = w.squads[0]!;
    let attackS = 0;
    raidRun(w, rules.sea.durationS, () => {
      if (sq.phase === RAID_PH_ATTACK) attackS += RAID_SETUP.stepS;
    });
    expect(attackS).toBeLessThanOrEqual(po.attackWindowS + 0.1);
    expect(sq.fired).toBeLessThanOrEqual(rules.player.boatsPerSquad * RAID_SETUP.torpedoCount);
    expect(w.torpedoesFired).toBe(sq.fired);
  });
});
